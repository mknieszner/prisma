package pl.prisma;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.zip.*;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

@Service
class Show {

    private final ObjectMapper json;
    private final Speech speech;

    private final Images images;

    Show(ObjectMapper json, Speech speech, Images images) {
        this.images = images;
        this.json = json;
        this.speech = speech;
    }

    record Continuation(String url, double start) {}

    record Clip(String url, double duration, List<Continuation> continuations) {}

    record Timeline(Deck deck, List<Clip> clips) {}

    // Keep the player's clock in sync with exported audio, without giving the browser audio files.
    List<Clip> previewClips(
        Deck deck,
        java.util.function.Consumer<String> progress,
        java.util.function.BooleanSupplier stopped
    ) throws Exception {
        speech.prepare(deck, progress, stopped);
        return timeline(deck, "")
            .clips()
            .stream()
            .map(c -> new Clip("", c.duration(), List.of()))
            .toList();
    }

    Timeline timeline(Deck deck, String path) throws IOException {
        List<Clip> clips = new ArrayList<>();
        for (var ch : deck.chapters()) {
            var files = speech.recordings(ch);
            if (files.isEmpty()) {
                double estimate = ch.narration().isBlank()
                    ? ch.seconds() > 0
                        ? 0
                        : 6
                    : Math.max(3, ch.narration().length() / 13.0);
                clips.add(new Clip("", Math.max(ch.seconds(), estimate), List.of()));
                continue;
            }
            // The player sees one scene, even when the audio spans multiple WAV files.
            var rest = new ArrayList<Continuation>();
            double spoken = 0;
            for (int i = 0; i < files.size(); i++) {
                var file = files.get(i);
                if (i > 0) rest.add(new Continuation(path + file.getFileName(), spoken));
                spoken += (Files.size(file) - 44) / 44100.0;
            }
            clips.add(
                new Clip(path + files.getFirst().getFileName(), Math.max(ch.seconds(), spoken + 0.38), rest)
            );
        }
        return new Timeline(deck, clips);
    }

    void export(String id, Deck deck, OutputStream out) throws IOException {
        images.verify(id, deck);
        try (var zip = new ZipOutputStream(out, StandardCharsets.UTF_8)) {
            var payload = json.writeValueAsString(timeline(deck, "audio/")).replace("<", "\\u003c");
            put(
                zip,
                "START.html",
                new ClassPathResource("show/index.html")
                    .getContentAsString(StandardCharsets.UTF_8)
                    .replace(
                        "<!--DATA-->",
                        "<script src=\"media.js\"></script><script type=\"application/json\" id=\"data\">" +
                            payload +
                            "</script>"
                    )
                    .getBytes(StandardCharsets.UTF_8)
            );
            for (String asset : List.of(
                "stage.html",
                "player.css",
                "player.js",
                "inter.woff2",
                "inter-ext.woff2",
                "Inter-LICENSE.txt"
            ))
                put(zip, asset, new ClassPathResource("show/" + asset).getContentAsByteArray());
            Set<Path> seen = new HashSet<>();
            // Data URLs work for a sandboxed show opened with file://, without CORS or a local server.
            zip.putNextEntry(new ZipEntry("media.js"));
            zip.write("window.PRISMA_MEDIA={};\n".getBytes(StandardCharsets.UTF_8));
            for (var ref : deck.imageIds()) {
                byte[] bytes = images.data(id, ref, false);
                zip.write(
                    ("window.PRISMA_MEDIA['" + ref + "']='data:" + Images.mime(ref) + ";base64,").getBytes(
                        StandardCharsets.UTF_8
                    )
                );
                zip.write(Base64.getEncoder().encode(bytes));
                zip.write("';\n".getBytes(StandardCharsets.UTF_8));
            }
            zip.closeEntry();
            for (var ch : deck.chapters()) {
                for (var file : speech.recordings(ch)) {
                    if (!seen.add(file)) continue;
                    zip.putNextEntry(new ZipEntry("audio/" + file.getFileName()));
                    Files.copy(file, zip);
                    zip.closeEntry();
                }
            }
        }
    }

    private void put(ZipOutputStream zip, String name, byte[] content) throws IOException {
        zip.putNextEntry(new ZipEntry(name));
        zip.write(content);
        zip.closeEntry();
    }
}
