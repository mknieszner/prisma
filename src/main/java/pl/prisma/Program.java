package pl.prisma;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.github.copilot.rpc.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.*;
import org.springframework.core.io.ClassPathResource;

// Virtual source files. A write is validated as a complete program before it becomes the next draft.
final class Program {

    private static final Map<String, String> FILES = Map.of(
        "scene.html",
        "html",
        "scene.css",
        "css",
        "scene.js",
        "js"
    );
    private static final List<String> PATHS = List.of("show.json", "scene.html", "scene.css", "scene.js");
    private final ObjectMapper json;
    private final ImageTurn media;
    private final BiConsumer<String, Object> emit;
    private final Deck original;
    private volatile Deck current;

    Program(Deck initial, ObjectMapper json, ImageTurn media, BiConsumer<String, Object> emit) {
        current = original = initial;
        this.json = json;
        this.media = media;
        this.emit = emit;
    }

    // Review the last accepted draft, including edits made earlier in this same turn.
    synchronized Deck snapshot() {
        return current;
    }

    static Deck bundled(ObjectMapper json, String folder) throws IOException {
        var root = (ObjectNode) json.readTree(source(folder, "show.json"));
        for (var file : FILES.entrySet()) root.put(file.getValue(), source(folder, file.getKey()));
        return json.treeToValue(root, Deck.class);
    }

    private static String source(String folder, String name) throws IOException {
        return new ClassPathResource(folder + "/" + name).getContentAsString(StandardCharsets.UTF_8);
    }

    static Deck blank(ObjectMapper json, String title) {
        try {
            var template = bundled(json, "blank");
            return new Deck(
                title,
                List.of(new Deck.Chapter(title, "", 6, "")),
                template.html(),
                template.css(),
                template.js(),
                Map.of(),
                template.accent()
            );
        } catch (IOException ex) {
            throw new IllegalStateException(ex);
        }
    }

    Deck result() {
        return original.equals(current) ? null : current;
    }

    Map<String, Object> story() {
        return Map.of(
            "title",
            current.title(),
            "accent",
            current.accent(),
            "assets",
            current.assets(),
            "chapters",
            current.chapters()
        );
    }

    String read(String path) {
        if (!PATHS.contains(path)) throw new IllegalArgumentException("Plik spoza projektu.");
        if (path.equals("show.json")) try {
            return json.writerWithDefaultPrettyPrinter().writeValueAsString(story());
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
        return switch (path) {
            case "scene.html" -> current.html();
            case "scene.css" -> current.css();
            default -> current.js();
        };
    }

    synchronized Object replace(String path, String find, String replacement) {
        var old = read(path);
        if (
            find == null ||
            find.isEmpty() ||
            replacement == null ||
            old.indexOf(find) < 0 ||
            old.indexOf(find) != old.lastIndexOf(find)
        ) throw new IllegalArgumentException(
            "Podaj jeden unikalny fragment bieżącego pliku. Odczytaj plik ponownie."
        );
        return write(Map.of(path, old.replace(find, replacement)));
    }

    synchronized Object write(Map<String, Object> updates) {
        if (updates.isEmpty() || !PATHS.containsAll(updates.keySet())) throw new IllegalArgumentException(
            "Wybierz plik projektu."
        );
        var doc = new LinkedHashMap<String, Object>(story());
        if (updates.containsKey("show.json")) {
            try {
                Object value = updates.get("show.json");
                JsonNode meta = value instanceof String str ? json.readTree(str) : json.valueToTree(value);
                if (!meta.isObject()) throw new IllegalArgumentException("Sprawdź strukturę show.json.");
                for (var entry : meta.properties()) {
                    if (!doc.containsKey(entry.getKey())) throw new IllegalArgumentException(
                        "Nieznane pole w show.json: " + entry.getKey()
                    );
                    doc.put(entry.getKey(), entry.getValue());
                }
            } catch (IOException ex) {
                throw new IllegalArgumentException("Sprawdź składnię show.json.");
            }
        }
        for (var f : FILES.entrySet()) {
            var value = updates.getOrDefault(f.getKey(), read(f.getKey()));
            if (!(value instanceof String)) throw new IllegalArgumentException("Treść pliku musi być tekstem.");
            doc.put(f.getValue(), value);
        }
        Deck next = media.readDeck(doc);
        if (!next.equals(current)) {
            emit.accept("trial", next);
            current = next;
        }
        return Map.of(
            "zapisano",
            updates.keySet(),
            "assets",
            current.assets(),
            "sceny",
            current.chapters().size()
        );
    }

    private ToolDefinition tool(
        String name,
        String help,
        Map<String, Object> props,
        List<String> required,
        Function<Map<String, Object>, Object> op
    ) {
        var schema = Map.<String, Object>of(
            "type",
            "object",
            "properties",
            props,
            "required",
            required,
            "additionalProperties",
            false
        );
        return ToolDefinition.create(name, help, schema, inv -> {
            try {
                return CompletableFuture.completedFuture(op.apply(inv.getArguments()));
            } catch (IllegalArgumentException ex) {
                String why =
                    ex.getCause() instanceof IllegalArgumentException cause ? cause.getMessage() : ex.getMessage();
                return CompletableFuture.completedFuture(
                    ToolResultObject.error(
                        "Zmiany nie zostały zapisane. Popraw pliki i ponów zapis. " +
                            Deck.clip(Objects.toString(why, "Sprawdź treść."), 500),
                        "Błąd projektu"
                    )
                );
            }
        }).skipPermission(true);
    }

    List<ToolDefinition> tools() {
        var path = Map.of("type", "string", "enum", PATHS);
        var text = Map.of("type", "string");
        var chapter = Map.of(
            "type",
            "object",
            "properties",
            Map.of("title", text, "narration", text, "seconds", Map.of("type", "number"), "image", text),
            "required",
            List.of("title", "narration"),
            "additionalProperties",
            false
        );
        var story = Map.of(
            "type",
            "object",
            "properties",
            Map.of(
                "title",
                text,
                "accent",
                text,
                "assets",
                Map.of("type", "object", "additionalProperties", text),
                "chapters",
                Map.of("type", "array", "items", chapter)
            ),
            "additionalProperties",
            false
        );
        return List.of(
            tool("read_file", "Odczytaj aktualny plik projektu.", Map.of("path", path), List.of("path"), a ->
                read((String) a.get("path"))
            ),
            tool(
                "write_files",
                "Zapisz razem wskazane pliki. Pominięte pliki i pola show.json pozostają bez zmian. Błąd podglądu oznacza odrzucenie zapisu.",
                Map.of("show.json", story, "scene.html", text, "scene.css", text, "scene.js", text),
                List.of(),
                this::write
            ),
            tool(
                "edit_file",
                "Zastąp dokładnie jeden fragment pliku. Zachowaj pozostałą treść.",
                Map.of("path", path, "find", text, "replacement", text),
                List.of("path", "find", "replacement"),
                a -> replace((String) a.get("path"), (String) a.get("find"), (String) a.get("replacement"))
            )
        );
    }
}
