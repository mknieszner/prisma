package pl.prisma;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.github.copilot.rpc.*;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.BiConsumer;
import org.springframework.core.io.ClassPathResource;

// Lifetime is one Copilot turn. Only an explicit tool invocation starts a renderer.
final class VisualReview implements AutoCloseable {

    private static final org.slf4j.Logger LOG = org.slf4j.LoggerFactory.getLogger(VisualReview.class);
    private final Program program;
    private final ImageTurn media;
    private final Show show;
    private final ObjectMapper json;
    private final BiConsumer<String, Object> emit;
    private final int selected;
    private volatile Process active;
    private volatile boolean closed;

    VisualReview(
        Program program,
        ImageTurn media,
        Show show,
        ObjectMapper json,
        BiConsumer<String, Object> emit,
        int selected
    ) {
        this.program = program;
        this.media = media;
        this.show = show;
        this.json = json;
        this.emit = emit;
        this.selected = selected;
    }

    private static final Map<String, Object> INDEX = Map.of(
        "type",
        "integer",
        "minimum",
        0,
        "description",
        "Indeks sceny od zera. Domyślnie zaznaczona scena."
    );
    private static final Map<String, Object> PROGRESS = Map.of(
        "type",
        "number",
        "minimum",
        0,
        "maximum",
        1,
        "description",
        "Część czasu sceny od 0 do 1. Domyślnie 0.5."
    );
    private static final Map<String, Object> SECONDS = Map.of(
        "type",
        "number",
        "minimum",
        0,
        "description",
        "Sekundy od początku całego pokazu."
    );
    private static final Map<String, Object> BOUND = Map.of("type", "integer", "minimum", 0);

    List<ToolDefinition> tools() {
        List<ToolDefinition> tools = new ArrayList<>();
        tools.add(
            tool(
                "inspect_layout",
                "Zmierz układ sceny. Podaj index i progress lub seconds. Zwraca położenia tekstów i obrazów, obcięcia oraz możliwe kolizje tekstu. Wnętrza Canvas nie da się tak zmierzyć.",
                Map.of("index", INDEX, "progress", PROGRESS, "seconds", SECONDS),
                "Sprawdzam układ sceny…"
            )
        );
        if (!media.vision()) return tools;
        tools.add(
            tool(
                "preview_scene",
                "Obejrzyj kadr bieżącego projektu w wybranym momencie sceny.",
                Map.of("index", INDEX, "progress", PROGRESS),
                "Oglądam scenę…"
            )
        );
        tools.add(
            tool(
                "preview_at",
                "Obejrzyj kadr w konkretnej sekundzie pokazu.",
                Map.of("seconds", SECONDS),
                "Oglądam wybrany kadr…"
            )
        );
        tools.add(
            tool(
                "preview_storyboard",
                "Obejrzyj zestawienie scen z numerami i czasem. Domyślnie wszystkie. Opcjonalnie zawęź zakres indeksami od zera, oba końce włącznie.",
                Map.of("startIndex", BOUND, "endIndex", BOUND, "progress", PROGRESS),
                "Porównuję sceny…"
            )
        );
        tools.add(
            tool(
                "preview_animation",
                "Obejrzyj sekwencję klatek animacji. Wybierz index albo przedział fromSeconds–toSeconds od początku pokazu, np. po obu stronach przejścia. Domyślnie 6 klatek.",
                Map.of(
                    "index",
                    INDEX,
                    "fromSeconds",
                    SECONDS,
                    "toSeconds",
                    SECONDS,
                    "frames",
                    Map.of("type", "integer", "minimum", 2, "maximum", 12)
                ),
                "Sprawdzam przebieg animacji…"
            )
        );
        return tools;
    }

    private ToolDefinition tool(String name, String help, Map<String, Object> properties, String status) {
        var schema = Map.<String, Object>of(
            "type",
            "object",
            "properties",
            properties,
            "additionalProperties",
            false,
            "required",
            name.equals("preview_at") ? List.of("seconds") : List.of()
        );
        return ToolDefinition.create(name, help, schema, invocation -> {
            var args = Objects.requireNonNullElse(invocation.getArguments(), Map.<String, Object>of());
            if (
                !properties.keySet().containsAll(args.keySet()) ||
                args
                    .values()
                    .stream()
                    .anyMatch(v -> !(v instanceof Number n) || !Double.isFinite(n.doubleValue()))
            ) {
                return CompletableFuture.completedFuture(
                    failure("Podaj tylko parametry liczbowe tego narzędzia.")
                );
            }
            var result = review(name, args, status);
            LOG.debug(
                "{} returned {}, images={}",
                name,
                result.resultType(),
                result.binaryResultsForLlm() == null ? 0 : result.binaryResultsForLlm().size()
            );
            return CompletableFuture.completedFuture(result);
        }).skipPermission(true);
    }

    private static ToolResultObject failure(String message) {
        return ToolResultObject.error(message, "Podgląd niedostępny");
    }

    // Serialize concurrent requests from the same model, without limiting the number of reviews.
    private synchronized ToolResultObject review(String name, Map<String, Object> args, String status) {
        if (closed) return failure("Przerwano podgląd.");
        try {
            var deck = program.snapshot();
            emit.accept("status", status);
            var pictures = media.previewMedia(deck);
            var clips = show.previewClips(deck, msg -> emit.accept("status", msg), () -> closed);
            Map<String, byte[]> files = new HashMap<>();
            for (String file : List.of(
                "index.html",
                "player.js",
                "player.css",
                "stage.html",
                "inter.woff2",
                "inter-ext.woff2"
            )) {
                // SDK callbacks can run on a worker whose context loader cannot see the app inside a boot JAR.
                files.put(
                    file,
                    new ClassPathResource(
                        "show/" + file,
                        VisualReview.class.getClassLoader()
                    ).getContentAsByteArray()
                );
            }
            var input = Map.of(
                "mode",
                name,
                "args",
                args,
                "selected",
                selected,
                "files",
                files,
                "data",
                Map.of("deck", deck, "clips", clips, "media", pictures.sources())
            );
            if (closed) return failure("Przerwano podgląd.");
            ObjectNode reply = render(input, name.equals("preview_storyboard") ? clips.size() : 1);
            if (reply.has("error")) return failure(Deck.clip(reply.path("error").asText(), 500));
            var images = reply.remove("images");
            var results = new ArrayList<ToolBinaryResult>();
            for (var jpeg : images) {
                results.add(
                    new ToolBinaryResult(
                        jpeg.textValue(),
                        "image/jpeg",
                        "image",
                        "Podgląd prezentacji " + (results.size() + 1)
                    )
                );
            }
            if (name.equals("inspect_layout") ? !reply.has("layout") : results.isEmpty()) return failure(
                "Brak wyniku podglądu."
            );
            if (pictures.masked() > 0) reply.put(
                "uwaga",
                "Nieudostępnione obrazy zastąpiono szarym polem. Nie oceniaj ich zawartości ani kadrowania."
            );
            return new ToolResultObject("success", json.writeValueAsString(reply), results, null, null, null);
        } catch (InterruptedException stopped) {
            Thread.currentThread().interrupt();
            return failure("Przerwano podgląd.");
        } catch (Exception ex) {
            LOG.warn("Review failed in {} ({})", name, ex.getClass().getSimpleName());
            return failure("Nie udało się odczytać podglądu. Możesz nadal pracować nad plikami projektu.");
        }
    }

    private ObjectNode render(Object input, int scenes) throws Exception {
        Path runtime = Path.of(".runtime", "preview").toAbsolutePath().normalize();
        boolean portable = Files.isRegularFile(runtime.resolve("node.exe"));
        Path script = (portable ? runtime : Path.of("frontend")).resolve("preview.cjs").toAbsolutePath();
        var builder = new ProcessBuilder(
            portable ? runtime.resolve("node.exe").toString() : "node",
            script.toString()
        );
        builder.directory(script.getParent().toFile()).redirectError(ProcessBuilder.Redirect.DISCARD);
        // Do not pass tokens or Node startup hooks to the rendering process.
        var allowed = Set.of(
            "PATH",
            "SYSTEMROOT",
            "WINDIR",
            "TEMP",
            "TMP",
            "PROGRAMFILES",
            "PROGRAMFILES(X86)",
            "PROGRAMW6432",
            "LOCALAPPDATA",
            "USERPROFILE",
            "APPDATA",
            "HOMEDRIVE",
            "HOMEPATH",
            "HOME",
            "COMSPEC",
            "PATHEXT",
            "PROCESSOR_ARCHITECTURE"
        );
        builder
            .environment()
            .keySet()
            .removeIf(k -> !allowed.contains(k.toUpperCase(Locale.ROOT)));
        Process process = builder.start();
        active = process;
        try {
            if (closed) throw new CancellationException();
            // The watchdog also covers a stalled stdin, scene script or browser.
            var response = new FutureTask<>(() -> {
                try (var out = process.getOutputStream()) {
                    json.writeValue(out, input);
                }
                try (var in = process.getInputStream()) {
                    return json.readValue(in, ObjectNode.class);
                }
            });
            Thread.startVirtualThread(response);
            var output = response.get(40L + 2L * scenes, TimeUnit.SECONDS);
            if (!process.waitFor(3, TimeUnit.SECONDS) || process.exitValue() != 0) throw new IOException();
            return output;
        } finally {
            terminate(process);
            active = null;
        }
    }

    private static void terminate(Process process) {
        if (process == null || !process.isAlive()) return;
        var children = process.descendants().toList();
        process.destroyForcibly();
        children.forEach(ProcessHandle::destroyForcibly);
    }

    @Override
    public void close() {
        closed = true;
        terminate(active);
    }
}
