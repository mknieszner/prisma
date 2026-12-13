package pl.prisma;

import jakarta.servlet.http.HttpServletResponse;
import java.io.*;
import java.nio.file.Path;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.BiConsumer;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api")
class Api {

    private final Workspace db;
    private final Assistant assistant;
    private final Show show;
    private final Speech speech;
    private final Images images;

    private enum Phase { EDITING, CANCELLED, SAVING }

    private static class Job {
        final String project;
        Thread worker;
        volatile Phase phase = Phase.EDITING;

        Job(String project) {
            this.project = project;
        }
    }

    private final Map<UUID, Job> running = new HashMap<>();
    private final Set<Path> discarded = new HashSet<>();

    private final Map<UUID, CompletableFuture<String>> checks = new ConcurrentHashMap<>();

    record Check(String error) {}

    @PostMapping("/preview/{key}")
    void checked(@PathVariable UUID key, @RequestBody Check check) {
        var review = checks.get(key);
        if (review != null) review.complete(Deck.clip(Objects.toString(check.error(), ""), 400));
    }

    private void verifyPreview(Deck deck, BiConsumer<String, Object> emit) {
        var key = UUID.randomUUID();
        var check = new CompletableFuture<String>();
        checks.put(key, check);
        try {
            emit.accept("trial", Map.of("deck", deck, "key", key));
            String error = check.get(18, TimeUnit.SECONDS);
            if (!error.isBlank()) throw new IllegalArgumentException(
                "Błąd podglądu (dane diagnostyczne): " + error
            );
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new CancellationException();
        } catch (ExecutionException | TimeoutException ex) {
            throw new IllegalArgumentException("Podgląd nie odpowiedział. Sprawdź render i czas inicjalizacji.");
        } finally {
            checks.remove(key);
        }
    }

    Api(Workspace db, Assistant assistant, Show show, Speech speech, Images images) {
        this.images = images;
        this.db = db;
        this.assistant = assistant;
        this.show = show;
        this.speech = speech;
    }

    record New(String title, boolean demo) {}

    record Login(String token) {}

    record Request(
        int base,
        Deck deck,
        String label,
        Assistant.Turn turn,
        Integer restore,
        boolean checkPreview
    ) {}

    @GetMapping("/projects")
    List<Workspace.Summary> projects() {
        return db.list();
    }

    @GetMapping("/settings")
    Map<String, Object> settings() {
        return Map.of(
            "voice",
            speech.available(),
            "models",
            assistant.models(),
            "generator",
            assistant.generator()
        );
    }

    @PostMapping("/connect")
    Object connect(@RequestBody Login auth) throws Exception {
        return assistant.connect(auth.token());
    }

    @PostMapping("/disconnect")
    void disconnect() {
        assistant.disconnect();
    }

    @PostMapping("/projects")
    Workspace.Project create(@RequestBody New input) {
        return db.create(input.demo() ? "" : Deck.required(input.title(), 100), input.demo());
    }

    @DeleteMapping("/projects/{id}")
    synchronized List<Workspace.Summary> delete(@PathVariable String id, @RequestParam int rev) {
        if (running.values().stream().anyMatch(job -> job.project.equals(id))) throw new IllegalArgumentException(
            "Trwa praca nad tą prezentacją. Poczekaj na jej zakończenie lub zatrzymaj zadanie."
        );
        var candidates = new HashSet<Path>();
        db.delete(id, rev, deck -> candidates.addAll(speech.files(deck)));
        // Only committed deletions can release audio. A pending turn may still reference the same WAV.
        discarded.addAll(candidates);
        if (running.isEmpty()) speech.deleteUnused(discarded);
        return db.list();
    }

    private Map<String, Object> view(Workspace.Project p) throws IOException {
        return Map.of("project", p, "timeline", show.timeline(p.deck(), "/audio/"), "images", images.list(p.id()));
    }

    @GetMapping("/projects/{id}")
    Object load(@PathVariable String id) throws IOException {
        return view(db.get(id));
    }

    @GetMapping("/projects/{id}/{rev}")
    Show.Timeline version(@PathVariable String id, @PathVariable int rev) throws IOException {
        return show.timeline(db.load(id, rev), "/audio/");
    }

    @GetMapping("/projects/{id}/{rev}/zip")
    void zip(@PathVariable String id, @PathVariable int rev, HttpServletResponse response) throws IOException {
        var deck = db.load(id, rev);
        response.setContentType("application/zip");
        response.setHeader(
            HttpHeaders.CONTENT_DISPOSITION,
            ContentDisposition.attachment()
                .filename("Prisma-v" + rev + ".zip")
                .build()
                .toString()
        );
        show.export(id, deck, response.getOutputStream());
    }

    @PostMapping("/cancel/{job}")
    synchronized void cancel(@PathVariable UUID job) {
        var task = running.get(job);
        if (task != null && task.phase == Phase.EDITING) {
            task.phase = Phase.CANCELLED;
            task.worker.interrupt();
        }
    }

    private synchronized void finished(UUID job) {
        running.remove(job);
        if (running.isEmpty()) speech.deleteUnused(discarded);
    }

    @PostMapping(value = "/projects/{id}/changes/{job}", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    synchronized SseEmitter change(@PathVariable String id, @PathVariable UUID job, @RequestBody Request req) {
        var stream = new SseEmitter(0L);
        BiConsumer<String, Object> emit = (kind, value) -> {
            try {
                stream.send(
                    SseEmitter.event().data(Map.of("type", kind, "value", value), MediaType.APPLICATION_JSON)
                );
            } catch (Exception e) {
                cancel(job);
            }
        };
        var task = new Job(id);
        task.worker = Thread.ofVirtual().unstarted(() -> {
            try {
                var old = db.get(id);
                if (req.base() != old.rev()) throw new IllegalArgumentException(
                    "Projekt zmienił się w innej karcie. Otwórz go ponownie."
                );
                Deck deck = req.deck();
                List<String> attached = List.of(),
                    created = List.of();
                String label = req.label(),
                    prompt = null,
                    answer = null;
                if (req.restore() != null) {
                    deck = db.load(id, req.restore());
                    answer = label = "Przywrócono wersję " + req.restore();
                } else if (req.turn() != null) {
                    var turn = req.turn();
                    prompt = Deck.required(turn.prompt());
                    if (
                        turn.index() < 0 || turn.index() >= old.deck().chapters().size()
                    ) throw new IllegalArgumentException("Wybierz scenę.");
                    emit.accept("status", "Przygotowuję odpowiedź…");
                    var result = assistant.edit(old, turn, (type, value) -> {
                        if (type.equals("trial")) {
                            if (req.checkPreview()) verifyPreview((Deck) value, emit);
                            else emit.accept("preview", value);
                        } else emit.accept(type, value);
                    });
                    attached = turn.attachments();
                    created = result.created();
                    deck = result.deck();
                    answer = result.text();
                    label = prompt;
                }
                if (deck == null && prompt == null) throw new IllegalArgumentException("Brak zmian do zapisania.");
                if (deck != null) {
                    images.verify(id, deck);
                    emit.accept("preview", deck);
                    speech.prepare(deck, msg -> emit.accept("status", msg));
                }
                synchronized (this) {
                    if (Thread.currentThread().isInterrupted() || task.phase == Phase.CANCELLED) return;
                    task.phase = Phase.SAVING;
                }
                var updated =
                    deck == null || (deck.equals(old.deck()) && req.restore() == null)
                        ? db.discuss(id, req.base(), prompt, answer, attached, created)
                        : db.record(id, req.base(), deck, Deck.required(label), prompt, answer, attached, created);
                emit.accept("done", view(updated));
            } catch (IllegalArgumentException ex) {
                emit.accept("problem", ex.getMessage());
            } catch (Exception ex) {
                if (task.phase != Phase.CANCELLED) emit.accept(
                    "problem",
                    "Nie udało się dokończyć zmian. Sprawdź połączenie z Copilotem lub wybierz inny model."
                );
            } finally {
                finished(job);
                stream.complete();
            }
        });
        if (running.putIfAbsent(job, task) != null) throw new IllegalArgumentException("Zadanie już trwa.");
        stream.onTimeout(() -> cancel(job));
        stream.onError(e -> cancel(job));
        task.worker.start();
        return stream;
    }

    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    Map<String, String> invalid(IllegalArgumentException ex) {
        return Map.of("message", ex.getMessage());
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    Map<String, String> bad(HttpMessageNotReadableException ex) {
        return Map.of(
            "message",
            ex.getMostSpecificCause() instanceof IllegalArgumentException e
                ? e.getMessage()
                : "Sprawdź dane prezentacji."
        );
    }
}
