package pl.prisma;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.BooleanSupplier;
import java.util.function.Consumer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

@Service
class Speech {

    private static final Logger LOG = LoggerFactory.getLogger(Speech.class);
    private final ReentrantLock synthesizer = new ReentrantLock();
    private final Path folder, voice, python;
    private final ObjectMapper json;
    private final Workspace workspace;

    Speech(
        @Value("${studio.home}") String home,
        @Value("${studio.voice}") String voiceDir,
        ObjectMapper json,
        Workspace workspace
    ) throws IOException {
        this.json = json;
        this.workspace = workspace;
        folder = Files.createDirectories(Path.of(home, "audio")).toAbsolutePath().normalize();
        voice = Path.of(voiceDir).toAbsolutePath().normalize();
        python = voice.resolve("python/python.exe");
        for (int i = 0; i < workspace.example().chapters().size(); i++) {
            Path wav = file(workspace.example().chapters().get(i).narration());
            if (!Files.exists(wav)) try (
                var in = new ClassPathResource("recordings/" + i + ".wav").getInputStream()
            ) {
                Files.copy(in, wav);
            }
        }
    }

    boolean available() {
        return Files.isRegularFile(python) && Files.isRegularFile(voice.resolve("pl_PL-darkman-medium.onnx"));
    }

    private Path file(String text) {
        try {
            var bytes = text.getBytes(StandardCharsets.UTF_8);
            return folder.resolve(
                HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes)) + ".wav"
            );
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    // Working sizes only. A scene can have any number of WAV files and each file
    // can contain many Piper utterances. No cuts are reflected in the user's text.
    private static final int WAV_BLOCK = 16_384;
    private static final int VOICE_BLOCK = 400;

    static List<String> split(String text, int size) {
        if (size < 2) throw new IllegalArgumentException("Invalid block size");
        var parts = new ArrayList<String>();
        for (int start = 0; start < text.length(); ) {
            int end = start + Math.min(size, text.length() - start);
            if (end < text.length()) {
                int space = -1;
                for (int i = end; i > start; i--) {
                    if (!Character.isWhitespace(text.charAt(i))) continue;
                    if (space < 0) space = i;
                    if (".!?\n…".indexOf(text.charAt(i - 1)) >= 0 || text.charAt(i) == '\n') {
                        space = i;
                        break;
                    }
                }
                if (space > start) end = space;
                else if (Character.isSurrogatePair(text.charAt(end - 1), text.charAt(end))) end--;
            }
            parts.add(text.substring(start, end));
            start = end;
        }
        return parts;
    }

    private List<String> passages(Deck.Chapter chapter) {
        return split(chapter.narration(), WAV_BLOCK)
            .stream()
            .map(String::strip)
            .filter(s -> !s.isEmpty())
            .toList();
    }

    private List<Path> files(Deck.Chapter chapter) {
        return passages(chapter).stream().map(this::file).toList();
    }

    List<Path> recordings(Deck.Chapter chapter) {
        var files = files(chapter);
        return files.stream().allMatch(Files::isRegularFile) ? files : List.of();
    }

    List<Path> files(Deck deck) {
        return deck.chapters().stream().flatMap(ch -> files(ch).stream()).toList();
    }

    void deleteUnused(Set<Path> candidates) {
        if (candidates.isEmpty()) return;
        // A WAV can be shared by older revisions, other projects and the built-in example.
        try {
            workspace.forEachDeck(deck -> candidates.removeAll(files(deck)));
        } catch (RuntimeException ex) {
            // The project deletion is already committed. Keep files until we can verify their use.
            LOG.warn("Could not verify recording references", ex);
            return;
        }
        for (var it = candidates.iterator(); it.hasNext(); ) {
            var path = it.next();
            try {
                Files.deleteIfExists(path);
                it.remove();
            } catch (IOException ex) {
                LOG.warn("Could not remove unused recording {}", path.getFileName(), ex);
            }
        }
    }

    private static final String SCRIPT = """
    import json,sys,wave,os
    from piper_tts import PiperVoice
    batch=json.load(sys.stdin)
    voice=PiperVoice.load('pl_PL-darkman-medium.onnx')
    for path,parts in batch:
        with wave.open(path+'.tmp','wb') as stream:
            stream.setparams((1,2,voice.config.sample_rate,0,'NONE','not compressed'))
            for part in parts:
                if part.strip():
                    voice.synthesize_wav(part,stream,set_wav_format=False)
                print('.',flush=True)
        os.replace(path+'.tmp',path)
    """;

    void prepare(Deck deck, Consumer<String> progress) throws Exception {
        prepare(deck, progress, () -> false);
    }

    void prepare(Deck deck, Consumer<String> progress, BooleanSupplier stopped) throws Exception {
        if (!available()) return;
        // A queued request must remain cancellable while another project uses the voice.
        while (!synthesizer.tryLock(1, TimeUnit.SECONDS)) {
            if (stopped.getAsBoolean()) throw new CancellationException();
            progress.accept("Czekam na lektora…");
        }
        try {
            var batch = new LinkedHashMap<Path, List<String>>();
            for (var chapter : deck.chapters()) {
                for (var text : passages(chapter)) {
                    var path = file(text);
                    if (!Files.isRegularFile(path)) batch.computeIfAbsent(path, key -> split(text, VOICE_BLOCK));
                }
            }
            if (!batch.isEmpty() && !stopped.getAsBoolean()) record(batch, progress, stopped);
        } finally {
            synthesizer.unlock();
        }
    }

    // One Piper process per batch. Only completed WAV files enter the cache.
    private void record(
        Map<Path, List<String>> batch,
        Consumer<String> progress,
        BooleanSupplier stopped
    ) throws Exception {
        progress.accept("Nagrywam polską narrację…");
        long count = batch.values().stream().mapToLong(List::size).sum();
        var completed = new AtomicInteger();
        Process process = new ProcessBuilder(python.toString(), "-I", "-X", "utf8", "-c", SCRIPT)
            .directory(voice.toFile())
            .redirectError(ProcessBuilder.Redirect.INHERIT)
            .start();
        try {
            // Keep both blocking pipes off the cancellable request thread.
            var pipes = new FutureTask<Void>(() -> {
                try (var out = process.getOutputStream()) {
                    json.writeValue(
                        out,
                        batch
                            .entrySet()
                            .stream()
                            .map(e -> List.of(e.getKey().toString(), e.getValue()))
                            .toList()
                    );
                }
                try (var reader = process.inputReader()) {
                    while (reader.readLine() != null) completed.incrementAndGet();
                }
                return null;
            });
            Thread.startVirtualThread(pipes);
            // Poll only for progress and cancellation. The recording has no deadline.
            while (!process.waitFor(1, TimeUnit.SECONDS)) {
                if (stopped.getAsBoolean()) throw new CancellationException();
                progress.accept("Nagrywam polską narrację… " + (completed.get() * 100L) / count + "%");
            }
            if (process.exitValue() != 0) throw new IllegalArgumentException(
                "Lektor nie dokończył nagrania. Sprawdź tekst i dostępne miejsce na dysku."
            );
            pipes.get();
        } finally {
            if (process.isAlive()) process.destroyForcibly().onExit().join();
            for (var path : batch.keySet()) Files.deleteIfExists(Path.of(path + ".tmp"));
        }
    }
}
