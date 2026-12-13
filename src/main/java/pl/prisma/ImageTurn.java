package pl.prisma;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.github.copilot.*;
import com.github.copilot.generated.*;
import com.github.copilot.rpc.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import java.util.function.*;
import java.util.regex.*;

// Each message has its own image aliases. Only shared project assets are available for inspection.
@AllowCopilotExperimental
final class ImageTurn {

    static final String GENERATE = "image_generation";
    private final String project;
    private final Images images;
    private final ObjectMapper json;
    private final BiConsumer<String, Object> emit;
    private final boolean allowGeneration, vision;
    private final Set<String> calls = ConcurrentHashMap.newKeySet();
    private final ConcurrentMap<String, String> aliases = new ConcurrentHashMap<>();
    private final Set<String> shared = ConcurrentHashMap.newKeySet();
    private final List<String> outputs = new CopyOnWriteArrayList<>();
    private final AtomicInteger started = new AtomicInteger();
    private final int existing;
    private int generated;
    private volatile String error;

    ImageTurn(
        String project,
        Images images,
        ObjectMapper json,
        BiConsumer<String, Object> emit,
        boolean allowGeneration,
        boolean vision
    ) {
        this.project = project;
        this.images = images;
        this.json = json;
        this.emit = emit;
        this.allowGeneration = allowGeneration;
        this.vision = vision;
        var pictures = images.list(project);
        existing = pictures.size();
        for (var item : pictures) if (item.shared()) shared.add(item.id());
    }

    List<Images.Picture> catalog() {
        return images
            .list(project)
            .stream()
            .filter(p -> shared.contains(p.id()))
            .toList();
    }

    List<String> outputs() {
        return List.copyOf(outputs);
    }

    boolean vision() {
        return vision;
    }

    // The local library can include photos the user never shared with Copilot.
    // Do not feed even their pixels to the review browser (including full-screen stills).
    record PreviewMedia(Map<String, String> sources, int masked) {}

    PreviewMedia previewMedia(Deck deck) {
        images.verify(project, deck);
        var sources = new LinkedHashMap<String, String>();
        int masked = 0;
        for (String id : deck.imageIds()) {
            if (shared.contains(id)) {
                var data = Base64.getEncoder().encodeToString(images.data(project, id, false));
                sources.put(id, "data:" + Images.mime(id) + ";base64," + data);
            } else {
                masked++;
                sources.put(
                    id,
                    "data:image/svg+xml;base64," +
                        Base64.getEncoder().encodeToString(
                            """
                            <svg xmlns="http://www.w3.org/2000/svg" width="640" height="360">
                              <rect width="100%" height="100%" fill="#465161"/>
                              <text x="50%" y="50%" text-anchor="middle" fill="white" font-size="24">Obraz lokalny</text>
                            </svg>
                            """.getBytes(java.nio.charset.StandardCharsets.UTF_8)
                        )
                );
            }
        }
        return new PreviewMedia(sources, masked);
    }

    String problem() {
        return error;
    }

    List<BlobAttachment> attach(List<String> ids) {
        if (!ids.isEmpty() && !vision) throw new IllegalArgumentException(
            "Ten model nie odczytuje obrazów. Wybierz inny model."
        );
        if (!ids.isEmpty()) emit.accept("status", "Przygotowuję obrazy do analizy…");
        var result = new ArrayList<BlobAttachment>();
        for (String id : ids) {
            String data = images.vision(project, id);
            result.add(
                new BlobAttachment()
                    .setMimeType("image/jpeg")
                    .setDisplayName(id + ".preview.jpg")
                    .setData(data)
            );
        }
        for (String id : ids) {
            images.share(project, id);
            shared.add(id);
        }
        return result;
    }

    String resolve(String id) {
        if (id == null) throw new IllegalArgumentException("Brak identyfikatora obrazu.");
        String key = aliases.getOrDefault(id, id);
        if (!shared.contains(key)) throw new IllegalArgumentException(
            "Wybierz udostępniony obraz z tej prezentacji."
        );
        return key;
    }

    Deck readDeck(Map<String, Object> raw) {
        JsonNode node = json.valueToTree(raw);
        if (node.path("assets") instanceof ObjectNode assets) {
            var names = new ArrayList<String>();
            assets.fieldNames().forEachRemaining(names::add);
            for (String key : names) {
                var id = assets.get(key).asText();
                if (aliases.containsKey(id)) assets.put(key, resolve(id));
            }
        }
        for (JsonNode chapter : node.path("chapters")) {
            String id = chapter.path("image").asText();
            if (aliases.containsKey(id)) ((ObjectNode) chapter).put("image", resolve(id));
        }
        Deck deck = json.convertValue(node, Deck.class);
        images.verify(project, deck);
        return deck;
    }

    private void publish(Images.Picture pic) {
        shared.add(pic.id());
        outputs.add(pic.id());
        aliases.put("latest", pic.id());
        emit.accept("image", pic);
    }

    private static Map<String, Object> range(String type, int min, int max, String help) {
        return Map.of("type", type, "minimum", min, "maximum", max, "description", help);
    }

    private ToolDefinition tool(
        String name,
        String description,
        Map<String, Object> properties,
        Function<Map<String, Object>, Object> f
    ) {
        var schema = Map.<String, Object>of(
            "type",
            "object",
            "properties",
            properties,
            "required",
            List.of("id"),
            "additionalProperties",
            false
        );
        return ToolDefinition.create(name, description, schema, inv -> {
            try {
                return CompletableFuture.completedFuture(f.apply(inv.getArguments()));
            } catch (IllegalArgumentException ex) {
                return CompletableFuture.completedFuture(
                    ToolResultObject.error("Sprawdź ID i zakres parametrów.", ex.getMessage())
                );
            }
        }).skipPermission(true);
    }

    List<ToolDefinition> tools() {
        List<ToolDefinition> tools = new ArrayList<>();
        var id = Map.of(
            "type",
            "string",
            "description",
            "ID udostępnionego obrazu, image_id (sha256:...), generated_1, generated_2 itd. lub latest"
        );
        if (vision) tools.add(
            tool("inspect_image", "Obejrzyj wskazany obraz z tej prezentacji.", Map.of("id", id), args -> {
                String ref = resolve((String) args.get("id"));
                emit.accept("status", "Oglądam obraz z biblioteki…");
                return new ToolResultObject(
                    "success",
                    ref,
                    List.of(new ToolBinaryResult(images.vision(project, ref), "image/jpeg", "image", ref)),
                    null,
                    null,
                    null
                );
            })
        );
        Map<String, Object> props = new LinkedHashMap<>();
        props.put("id", id);
        props.put("format", Map.of("type", "string", "enum", List.of("jpg", "png")));
        props.put(
            "quality",
            range("integer", 1, 100, "Jakość JPG, domyślnie 90. Aby zmienić jakość ustaw format jpg.")
        );
        props.put("width", range("integer", 1, 12000, "Docelowa szerokość w pikselach, proporcje zachowane."));
        for (String p : List.of("x", "y", "w", "h"))
            props.put(
                p,
                range(
                    "number",
                    0,
                    100,
                    "Procent oryginału, nie piksele. x,y od lewego górnego rogu, w,h rozmiar kadru."
                )
            );
        for (String p : List.of("brightness", "contrast", "saturation"))
            props.put(p, range("integer", -100, 100, "Zmiana w procentach. 0 bez zmian."));
        tools.add(
            tool(
                "format_image",
                "Lokalnie przytnij, skoryguj kolory, zmień rozmiar lub format. Zwraca nowy obraz, oryginał zachowany. Wpisz ID kopii w assets w show.json.",
                props,
                args -> {
                    var node = (ObjectNode) json.valueToTree(args);
                    var ref = resolve(node.remove("id").asText());
                    emit.accept("status", "Przygotowuję zmienioną kopię…");
                    var pic = images.edit(project, ref, json.convertValue(node, Images.Edit.class), true);
                    publish(pic);
                    return pic;
                }
            )
        );
        return tools;
    }

    CompletableFuture<PermissionRequestResult> authorize(PermissionRequest req, PermissionInvocation ctx) {
        var data = req.getExtensionData();
        boolean ok =
            allowGeneration &&
            "custom-tool".equals(req.getKind()) &&
            data != null &&
            GENERATE.equals(data.get("toolName")) &&
            !Boolean.TRUE.equals(req.getManagedApprovalRequired());
        if (ok) {
            // Some runtime versions pass serialized arguments. Reject paths in either form.
            try {
                Object raw = data.get("args");
                JsonNode args = raw instanceof String s ? json.readTree(s) : json.valueToTree(raw);
                ok = args != null && args.isObject() && args.findValues("path").isEmpty();
            } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
                ok = false;
            }
        }
        return CompletableFuture.completedFuture(
            ok ? PermissionRequestResult.approveOnce() : PermissionRequestResult.reject("Niedostępne")
        );
    }

    void listen(CopilotSession session) {
        if (!allowGeneration) return;
        session.on(ToolExecutionStartEvent.class, e -> {
            if (GENERATE.equals(e.getData().toolName()) && calls.add(e.getData().toolCallId())) {
                emit.accept("status", "Tworzę ilustrację nr " + started.incrementAndGet() + "…");
            }
        });
        session.on(ToolExecutionCompleteEvent.class, e -> {
            var data = e.getData();
            if (!calls.remove(data.toolCallId())) return;
            try {
                if (
                    !Boolean.TRUE.equals(data.success()) || data.result() == null
                ) throw new IllegalArgumentException();
                accept(data.result());
            } catch (RuntimeException ex) {
                error = "Generator nie dostarczył obrazu. Sprawdź dostęp i limit kredytów w Copilocie.";
            }
        });
    }

    synchronized void accept(ToolExecutionCompleteResult result) {
        JsonNode root = json.valueToTree(result);
        // The SDK can mirror the same payload in both collections.
        Set<String> payloads = new LinkedHashSet<>();
        for (String list : List.of("contents", "binaryResultsForLlm"))
            for (var item : root.path(list)) {
                if (!"image".equals(item.path("type").asText()) || !item.path("data").isTextual()) continue;
                if (!item.get("data").textValue().isBlank()) payloads.add(item.get("data").textValue());
            }
        if (payloads.isEmpty()) throw new IllegalArgumentException("Brak obrazu w wyniku generowania.");
        Matcher ids = Pattern.compile("sha256:[0-9a-f]{64}").matcher(root.path("content").asText());
        for (String payload : payloads) {
            String ref = ids.find() ? ids.group() : null;
            try {
                byte[] data = Base64.getDecoder().decode(payload);
                var pic = images.add(project, "Obraz AI " + (existing + generated + 1), "generated", data);
                aliases.put("generated_" + ++generated, pic.id());
                aliases.put("generated", pic.id());
                if (ref != null) aliases.put(ref, pic.id());
                publish(pic);
            } catch (IllegalArgumentException ex) {
                error = "Nie udało się odczytać obrazu z generatora.";
            }
        }
    }
}
