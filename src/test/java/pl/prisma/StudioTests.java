package pl.prisma;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.copilot.generated.ToolExecutionCompleteResult;
import com.github.copilot.rpc.PermissionRequest;
import com.github.copilot.rpc.ToolDefinition;
import com.github.copilot.rpc.ToolInvocation;
import com.github.copilot.rpc.ToolResultObject;
import java.awt.image.BufferedImage;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.zip.*;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(
    properties = {
        "spring.datasource.url=jdbc:h2:mem:tests",
        "studio.home=target/tests",
        "studio.open=false",
        "studio.voice=target/absent",
    }
)
@AutoConfigureMockMvc
class StudioTests {

    @Autowired
    Workspace db;

    @Autowired
    Show show;

    @Autowired
    Assistant assistant;

    @Autowired
    MockMvc api;

    @Autowired
    Images images;

    @Autowired
    Speech speech;

    @Autowired
    ObjectMapper json;

    private ToolResultObject review(VisualReview review, String name, Map<String, Object> args) throws Exception {
        var tool = review
            .tools()
            .stream()
            .filter(t -> t.name().equals(name))
            .findFirst()
            .orElseThrow();
        var result = tool
            .handler()
            .invoke(new ToolInvocation().setArguments(json.valueToTree(args)))
            .get();
        return (ToolResultObject) result;
    }

    private BufferedImage screen(ToolResultObject result) throws Exception {
        assertThat(result.resultType()).as(result.textResultForLlm()).isEqualTo("success");
        var image = result.binaryResultsForLlm().getFirst();
        assertThat(image.mimeType()).isEqualTo("image/jpeg");
        return ImageIO.read(new ByteArrayInputStream(Base64.getDecoder().decode(image.data())));
    }

    @Test
    void reviewAccessFollowsVisionAndSharing() throws Exception {
        var project = db.create("Prywatność podglądu", false);
        var photo = images.add(project.id(), "lokalne.png", "upload", sample());
        var deck = new Deck(
            "Test",
            List.of(new Deck.Chapter("A", "", 4, photo.id())),
            "<img data-image='x'>",
            "",
            "",
            Map.of("x", photo.id()),
            "#ffaaaa"
        );
        var media = new ImageTurn(project.id(), images, json, (a, b) -> {}, false, true);
        var draft = new Program(deck, json, media, (a, b) -> {});
        assertThat(draft.snapshot()).isEqualTo(deck);
        assertThat(draft.result()).isNull();
        var hidden = media.previewMedia(deck);
        assertThat(hidden.masked()).isEqualTo(1);
        assertThat(hidden.sources().get(photo.id()))
            .startsWith("data:image/svg+xml;")
            .doesNotContain(Base64.getEncoder().encodeToString(sample()));
        var other = new ImageTurn(db.create("Inny", false).id(), images, json, (a, b) -> {}, false, true);
        assertThatThrownBy(() -> other.previewMedia(deck)).isInstanceOf(IllegalArgumentException.class);
        media.attach(List.of(photo.id()));
        assertThat(media.previewMedia(deck).sources().get(photo.id())).isEqualTo(
            "data:image/png;base64," + Base64.getEncoder().encodeToString(sample())
        );
        var noVision = new ImageTurn(project.id(), images, json, (a, b) -> {}, false, false);
        try (
            var visual = new VisualReview(draft, media, show, json, (a, b) -> {}, 0);
            var text = new VisualReview(draft, noVision, show, json, (a, b) -> {}, 0)
        ) {
            assertThat(text.tools()).extracting(ToolDefinition::name).containsExactly("inspect_layout");
            assertThat(visual.tools())
                .extracting(ToolDefinition::name)
                .containsExactlyInAnyOrder(
                    "inspect_layout",
                    "preview_scene",
                    "preview_at",
                    "preview_storyboard",
                    "preview_animation"
                );
            assertThat(review(visual, "preview_scene", Map.of("url", "file:///")).resultType()).isEqualTo("error");
            assertThat(review(visual, "preview_at", Map.of("seconds", "x")).resultType()).isEqualTo("error");
        }
    }

    @Test
    @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named = "prisma.visual.test", matches = "true")
    void modelCanReviewEditAndReviewAgainBeforeSaving() throws Exception {
        var p = db.create("Test wizualny", false);
        var photo = images.add(p.id(), "Prywatne.png", "upload", sample());
        var deck = new Deck(
            "Dwie sceny",
            List.of(new Deck.Chapter("A", "", 10, ""), new Deck.Chapter("B", "", 10, photo.id())),
            "<div id='a'>Tytuł</div><div id='b'>Kolizja</div><div id='c'>Poza kadrem</div>",
            "#root{background:#ff0000} #root.end{background:#00ff00} div div{position:absolute;left:40px;top:50px} #c{left:1260px;white-space:nowrap}",
            "function render(f) {document.getElementById('root').classList.toggle('end',f.time>=7)}",
            Map.of(),
            "#ffaaaa"
        );
        var media = new ImageTurn(p.id(), images, json, (a, b) -> {}, false, true);
        var program = new Program(deck, json, media, (a, b) -> {});
        try (var visual = new VisualReview(program, media, show, json, (a, b) -> {}, 0)) {
            var first = screen(review(visual, "preview_scene", Map.of()));
            assertThat(first.getWidth()).isEqualTo(1280);
            assertThat(first.getHeight()).isEqualTo(720);
            assertThat(new java.awt.Color(first.getRGB(640, 360)).getRed()).isGreaterThan(240);
            program.replace("scene.css", "#ff0000", "#0000ff");
            var changed = screen(review(visual, "preview_scene", Map.of("index", 0)));
            assertThat(new java.awt.Color(changed.getRGB(640, 360)).getBlue()).isGreaterThan(240);
            var later = screen(review(visual, "preview_at", Map.of("seconds", 7.5)));
            assertThat(new java.awt.Color(later.getRGB(640, 360)).getGreen()).isGreaterThan(240);
            var layout = review(visual, "inspect_layout", Map.of("seconds", 1));
            assertThat(layout.resultType()).as(layout.textResultForLlm()).isEqualTo("success");
            var measurement = json.readTree(layout.textResultForLlm()).path("layout");
            assertThat(measurement.path("possibleTextOverlaps").size()).isPositive();
            assertThat(measurement.path("elements").findValuesAsText("outside")).contains("true");
            var animation = review(
                visual,
                "preview_animation",
                Map.of("fromSeconds", 5, "toSeconds", 9, "frames", 4)
            );
            var strip = screen(animation);
            assertThat(json.readTree(animation.textResultForLlm()).path("frames").size()).isEqualTo(4);
            assertThat(new java.awt.Color(strip.getRGB(320, 220)).getBlue()).isGreaterThan(240);
            assertThat(new java.awt.Color(strip.getRGB(960, 620)).getGreen()).isGreaterThan(240);
            var masked = review(visual, "preview_storyboard", Map.of());
            assertThat(masked.textResultForLlm()).contains("Nieudostępnione");
            assertThat(new java.awt.Color(screen(masked).getRGB(1100, 220)).getRed()).isLessThan(130);
            media.attach(List.of(photo.id()));
            var shared = screen(review(visual, "preview_at", Map.of("seconds", 10)));
            assertThat(new java.awt.Color(shared.getRGB(960, 360)).getRed()).isGreaterThan(240);
            assertThat(review(visual, "preview_scene", Map.of("index", 2)).resultType()).isEqualTo("error");
            assertThat(db.get(p.id()).deck()).isEqualTo(p.deck());
            assertThat(images.list(p.id())).hasSize(1);
        }
    }

    @Test
    @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named = "prisma.visual.test", matches = "true")
    void canReviewTheActualCanvasDemoWithNarration() throws Exception {
        var p = db.create("Podgląd demonstracji", true);
        var media = new ImageTurn(p.id(), images, json, (a, b) -> {}, false, true);
        var program = new Program(p.deck(), json, media, (a, b) -> {});
        try (var visual = new VisualReview(program, media, show, json, (a, b) -> {}, 0)) {
            // Like a Copilot callback with no access to the application class path via the context loader.
            var callback = new java.util.concurrent.FutureTask<>(() ->
                review(visual, "preview_storyboard", Map.of())
            );
            var worker = Thread.ofPlatform().unstarted(callback);
            worker.setContextClassLoader(ClassLoader.getPlatformClassLoader());
            worker.start();
            var result = callback.get();
            assertThat(screen(result).getHeight()).isGreaterThan(720);
            var data = json.readTree(result.textResultForLlm());
            assertThat(data.path("frames").size()).isEqualTo(4);
            assertThat(data.path("total").asDouble()).isCloseTo(
                show.timeline(p.deck(), "").clips().stream().mapToDouble(Show.Clip::duration).sum(),
                within(.001)
            );
            Files.write(
                Path.of("target", "review-demo.jpg"),
                Base64.getDecoder().decode(result.binaryResultsForLlm().getFirst().data())
            );
        }
    }

    private byte[] sample() throws Exception {
        var bitmap = new BufferedImage(100, 50, BufferedImage.TYPE_INT_ARGB);
        for (int x = 50; x < 100; x++) for (int y = 0; y < 50; y++) bitmap.setRGB(x, y, 0xffff0000);
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(bitmap, "png", bytes);
        return bytes.toByteArray();
    }

    @Test
    void imageUploadsValidateContentsAndBelongToOneProject() throws Exception {
        var p = db.create("Obrazy", false);
        var other = db.create("Inny", false);
        String base = "/api/projects/" + p.id() + "/images";
        var upload = new MockMultipartFile("file", "kadr.jpg", "image/jpeg", sample());
        var res = api
            .perform(multipart(base).file(upload).header("Host", "localhost:80").header("X-Prisma", "1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.width").value(100))
            .andExpect(jsonPath("$.shared").value(false))
            .andReturn();
        var pic = json.readValue(res.getResponse().getContentAsByteArray(), Images.Picture.class);
        assertThat(pic.id()).endsWith(".png");
        api.perform(get(base + "/" + pic.id()).header("Host", "localhost:80"))
            .andExpect(content().contentType("image/png"))
            .andExpect(content().bytes(sample()));
        api.perform(get(base + "/" + pic.id() + "?thumb=true").header("Host", "localhost:80")).andExpect(
            content().contentType("image/jpeg")
        );
        api.perform(
            get("/api/projects/" + other.id() + "/images/" + pic.id()).header("Host", "localhost:80")
        ).andExpect(status().isBadRequest());
        var fake = new MockMultipartFile("file", "fake.png", "image/png", "<svg onload='x'/>".getBytes());
        api.perform(multipart(base).file(fake).header("Host", "localhost:80").header("X-Prisma", "1")).andExpect(
            status().isBadRequest()
        );
        try (var in = getClass().getResourceAsStream("/sample.webp")) {
            assertThat(images.add(p.id(), "sun.webp", "upload", in.readAllBytes()).id()).endsWith(".webp");
        }
    }

    @Test
    void editsAreNonDestructiveAndOfflineExportIncludesOnlyUsedImages() throws Exception {
        var p = db.create("Zdjęcia", false);
        var original = images.add(p.id(), "Oryginał", "upload", sample());
        var copy = images.edit(
            p.id(),
            original.id(),
            new Images.Edit("jpg", 80, 30, 50., 0., 50., 100., -20, 0, -100),
            false
        );
        assertThat(copy.width()).isEqualTo(30);
        assertThat(copy.height()).isEqualTo(30);
        var bytes = images.data(p.id(), copy.id(), false);
        var color = ImageIO.read(new ByteArrayInputStream(bytes)).getRGB(10, 10);
        assertThat(color & 255)
            .isBetween(40, 47)
            .isEqualTo((color >> 16) & 255);
        assertThat(images.data(p.id(), original.id(), false)).isEqualTo(sample());
        assertThatIllegalArgumentException().isThrownBy(() ->
            images.edit(p.id(), original.id(), new Images.Edit("jpg", 80, 30, 70., 0., 50., 100., 0, 0, 0), true)
        );
        var chapter = new Deck.Chapter("Scena", "", 6, copy.id());
        var deck = new Deck(
            "Kopie",
            List.of(chapter, chapter),
            "<canvas></canvas>",
            "",
            "",
            Map.of("hero", copy.id()),
            null
        );
        var updated = db.record(
            p.id(),
            1,
            deck,
            "Zmiana",
            "Wstaw",
            "Gotowe",
            List.of(original.id()),
            List.of(copy.id())
        );
        assertThat(updated.messages().getLast().pictures()).containsExactly(copy.id());
        assertThat(
            updated
                .messages()
                .get(updated.messages().size() - 2)
                .pictures()
        ).containsExactly(original.id());
        assertThat(db.load(p.id(), 2)).isEqualTo(deck);
        var out = new ByteArrayOutputStream();
        show.export(p.id(), deck, out);
        String media = "";
        try (var zip = new ZipInputStream(new ByteArrayInputStream(out.toByteArray()))) {
            for (var e = zip.getNextEntry(); e != null; e = zip.getNextEntry()) if (
                e.getName().equals("media.js")
            ) media = new String(zip.readAllBytes(), StandardCharsets.UTF_8);
        }
        assertThat(media)
            .containsOnlyOnce(copy.id())
            .contains(Base64.getEncoder().encodeToString(bytes))
            .doesNotContain(original.id());
        assertThatIllegalArgumentException().isThrownBy(() ->
            show.export(db.create("Inny", false).id(), deck, out)
        );
    }

    @Test
    void onlySharedImagesAreAvailableToCopilot() throws Exception {
        var p = db.create("Wizja", false);
        var one = images.add(p.id(), "Pierwszy", "upload", sample());
        var two = images.add(p.id(), "Drugi", "upload", sample());
        var turn = new ImageTurn(p.id(), images, json, (a, b) -> {}, false, true);
        assertThat(turn.catalog()).isEmpty();
        var blob = turn.attach(List.of(one.id())).getFirst();
        assertThat(blob.getMimeType()).isEqualTo("image/jpeg");
        assertThat(
            ImageIO.read(new ByteArrayInputStream(Base64.getDecoder().decode(blob.getData()))).getWidth()
        ).isEqualTo(100);
        var next = new ImageTurn(p.id(), images, json, (a, b) -> {}, false, false);
        assertThat(next.catalog()).extracting(Images.Picture::id).containsExactly(one.id());
        assertThatIllegalArgumentException().isThrownBy(() -> next.resolve(two.id()));
        assertThatIllegalArgumentException().isThrownBy(() -> next.attach(List.of(two.id())));
        assertThatIllegalArgumentException().isThrownBy(() ->
            new Assistant.Turn("x", 0, "", "", Collections.nCopies(7, one.id()))
        );
    }

    @Test
    void generationAllowsRepeatedRequestsAndKeepsToolRestrictions() {
        var p = db.create("Generowanie", false);
        var req = new PermissionRequest();
        req.setKind("custom-tool");
        req.setExtensionData(Map.of("toolName", "image_generation", "args", "{}"));
        var disabled = new ImageTurn(p.id(), images, json, (a, b) -> {}, false, true);
        assertThat(disabled.authorize(req, null).join().getKind()).isEqualTo("reject");
        var turn = new ImageTurn(p.id(), images, json, (a, b) -> {}, true, true);
        req.setExtensionData(
            Map.of("toolName", "image_generation", "args", Map.of("images", List.of(Map.of("path", "local-file"))))
        );
        assertThat(turn.authorize(req, null).join().getKind()).isEqualTo("reject");
        req.setExtensionData(Map.of("toolName", "image_generation", "args", "{}"));
        for (int i = 0; i < 60; i++) {
            req.setToolCallId("image-" + i);
            assertThat(turn.authorize(req, null).join().getKind()).isEqualTo("approve-once");
        }
        req.setManagedApprovalRequired(true);
        assertThat(turn.authorize(req, null).join().getKind()).isEqualTo("reject");
        req.setManagedApprovalRequired(false);
        req.setExtensionData(Map.of("toolName", "other", "args", "{}"));
        assertThat(turn.authorize(req, null).join().getKind()).isEqualTo("reject");
    }

    @Test
    void oneMessageCanPlaceDistinctGeneratedPicturesAcrossSlides() throws Exception {
        var p = db.create("Różne ilustracje", false);
        var emitted = new ArrayList<String>();
        var turn = new ImageTurn(
            p.id(),
            images,
            json,
            (type, pic) -> {
                if (type.equals("image")) emitted.add(((Images.Picture) pic).id());
            },
            true,
            true
        );
        String mountain = "sha256:" + "a".repeat(64),
            lake = "sha256:" + "b".repeat(64);
        var png = Map.of("type", "image", "data", Base64.getEncoder().encodeToString(sample()));
        try (var in = getClass().getResourceAsStream("/sample.webp")) {
            var webp = Map.of("type", "image", "data", Base64.getEncoder().encodeToString(in.readAllBytes()));
            var result = Map.of(
                "content",
                "image_id: " + mountain + "\nimage_id: " + lake,
                "contents",
                List.of(png, webp),
                "binaryResultsForLlm",
                List.of(png, webp)
            );
            turn.accept(json.convertValue(result, ToolExecutionCompleteResult.class));
        }
        turn.accept(json.convertValue(Map.of("contents", List.of(png)), ToolExecutionCompleteResult.class));
        var ids = turn.outputs();
        assertThat(ids).hasSize(3).doesNotHaveDuplicates();
        assertThat(emitted).containsExactlyElementsOf(ids);
        assertThat(turn.resolve(mountain)).isEqualTo(ids.get(0));
        assertThat(turn.resolve(lake)).isEqualTo(ids.get(1));
        assertThat(turn.resolve("generated_1")).isEqualTo(ids.get(0));
        assertThat(turn.resolve("generated_2")).isEqualTo(ids.get(1));
        var deck = turn.readDeck(
            Map.of(
                "title",
                "Widoki",
                "html",
                "<img data-image='lake'>",
                "chapters",
                List.of(
                    Map.of("title", "Góry", "image", mountain),
                    Map.of("title", "Las", "image", "generated_3")
                ),
                "assets",
                Map.of("lake", lake)
            )
        );
        assertThat(deck.chapters()).extracting(Deck.Chapter::image).containsExactly(ids.get(0), ids.get(2));
        assertThat(deck.assets().get("lake")).isEqualTo(ids.get(1));
        db.record(p.id(), 1, deck, "Widoki", "Zilustruj każdy slajd", "Gotowe", List.of(), ids);
        assertThat(db.get(p.id()).messages().getLast().pictures()).containsExactlyElementsOf(ids);
        var followup = new ImageTurn(p.id(), images, json, (a, b) -> {}, true, true);
        assertThat(followup.catalog()).extracting(Images.Picture::id).containsExactlyInAnyOrderElementsOf(ids);
    }

    @Test
    void longImageBatchesSurviveHistoryReload() throws Exception {
        var p = db.create("Warianty", false);
        var turn = new ImageTurn(p.id(), images, json, (a, b) -> {}, true, true);
        var png = Map.of("type", "image", "data", Base64.getEncoder().encodeToString(sample()));
        var response = json.convertValue(Map.of("contents", List.of(png)), ToolExecutionCompleteResult.class);
        for (int i = 0; i < 55; i++) turn.accept(response);
        var outputs = turn.outputs();
        assertThat(outputs).hasSize(55);
        db.discuss(p.id(), 1, "Przygotuj serię ilustracji", "Gotowe", List.of(), outputs);
        assertThat(db.get(p.id()).messages().getLast().pictures()).containsExactlyElementsOf(outputs);
    }

    @Test
    void generatedImageCanBeSavedInSlides() throws Exception {
        var p = db.create("Obraz AI", false);
        var turn = new ImageTurn(p.id(), images, json, (a, b) -> {}, true, true);
        var result = Map.of(
            "content",
            "image_id: sha256:" + "a".repeat(64),
            "contents",
            List.of(Map.of("type", "image", "data", Base64.getEncoder().encodeToString(sample())))
        );
        turn.accept(json.convertValue(result, ToolExecutionCompleteResult.class));
        String id = turn.resolve("generated");
        assertThat(turn.outputs()).containsExactly(id);
        assertThat(turn.resolve("sha256:" + "a".repeat(64))).isEqualTo(id);
        var deck = turn.readDeck(
            Map.of(
                "title",
                "Scena",
                "html",
                "<div></div>",
                "chapters",
                List.of(Map.of("title", "Obraz", "image", "generated"))
            )
        );
        assertThat(deck.chapters().getFirst().image()).isEqualTo(id);
        assertThat(images.data(p.id(), id, false)).isEqualTo(sample());
    }

    @Test
    @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named = "prisma.image.fixture", matches = ".+")
    void replaySavedSdkResponseWithoutCallingCopilot() throws Exception {
        var p = db.create("Próbka", false);
        var turn = new ImageTurn(p.id(), images, json, (a, b) -> {}, true, true);
        turn.accept(
            json.readValue(
                Path.of(System.getProperty("prisma.image.fixture")).toFile(),
                ToolExecutionCompleteResult.class
            )
        );
        var pic = turn.catalog().getFirst();
        assertThat(pic.id()).isEqualTo(turn.resolve("generated"));
        assertThat(pic.width()).isPositive();
        assertThat(pic.height()).isPositive();
    }

    @Test
    void deletingAProjectOnlyRemovesItsOwnHistoryMessagesAndImages() throws Exception {
        var target = db.create("Spotkanie", false);
        var other = db.create("Spotkanie", false);
        var attachment = images.add(target.id(), "Obraz", "upload", sample());
        var kept = images.add(other.id(), "Obraz", "upload", sample());
        db.record(
            target.id(), 1, target.deck(), "Zmiana", "Pytanie", "Odpowiedź", List.of(attachment.id()), List.of()
        );
        String path = "/api/projects/" + target.id();

        api.perform(delete(path + "?rev=2").header("Host", "localhost:80")).andExpect(status().isForbidden());
        api.perform(delete(path + "?rev=1").header("Host", "localhost:80").header("X-Prisma", "1"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").isNotEmpty());
        assertThat(db.get(target.id()).versions()).hasSize(2);
        assertThat(db.get(target.id()).messages()).hasSize(3);
        assertThat(images.list(target.id())).containsExactly(attachment);

        for (int attempt = 0; attempt < 2; attempt++) {
            api.perform(delete(path + "?rev=2").header("Host", "localhost:80").header("X-Prisma", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == '" + target.id() + "')]").isEmpty())
                .andExpect(jsonPath("$[?(@.id == '" + other.id() + "')]").isNotEmpty());
        }
        assertThatIllegalArgumentException().isThrownBy(() -> db.get(target.id()));
        assertThatIllegalArgumentException().isThrownBy(() -> db.load(target.id(), 1));
        assertThat(images.list(target.id())).isEmpty();
        assertThat(db.get(other.id())).isEqualTo(other);
        assertThat(images.data(other.id(), kept.id(), false)).isEqualTo(sample());
    }

    @Test
    void deletingAProjectReclaimsOnlyRecordingsUnusedByAllSurvivingVersions() throws Exception {
        var target = db.create("", true);
        var other = db.create("Inny", false);
        var unique = new Deck.Chapter("A", "A " + UUID.randomUUID(), 1, "");
        var shared = new Deck.Chapter("B", "B " + UUID.randomUUID(), 1, "");
        var version = target.deck().withChapters(List.of(unique, shared));
        var paths = speech.files(version);
        for (var path : paths) Files.copy(Path.of("src/main/resources/recordings/0.wav"), path);
        db.record(target.id(), 1, version, "Lektor", null, null);
        db.record(target.id(), 2, target.deck(), "Przywrócenie", null, null);
        db.record(other.id(), 1, other.deck().withChapters(List.of(shared)), "Lektor", null, null);
        db.record(other.id(), 2, other.deck(), "Przywrócenie", null, null);

        api.perform(
            delete("/api/projects/" + target.id() + "?rev=3").header("Host", "localhost:80").header("X-Prisma", "1")
        ).andExpect(status().isOk());
        assertThat(paths.getFirst()).doesNotExist();
        assertThat(paths.getLast()).exists();
        assertThat(speech.files(db.example())).allSatisfy(path -> assertThat(path).exists());
        api.perform(
            delete("/api/projects/" + other.id() + "?rev=3").header("Host", "localhost:80").header("X-Prisma", "1")
        ).andExpect(status().isOk());
        assertThat(paths.getLast()).doesNotExist();
    }

    @Test
    void deletingAnotherProjectWaitsToReclaimAudioUntilThePendingSaveFinishes() throws Exception {
        var active = db.create("Trwa nagranie", false);
        var old = db.create("Do usunięcia", false);
        var chapter = new Deck.Chapter("Lektor", UUID.randomUUID().toString(), 1, "");
        var draft = active.deck().withChapters(List.of(chapter));
        var wav = speech.files(draft).getFirst();
        Files.copy(Path.of("src/main/resources/recordings/0.wav"), wav);
        db.record(old.id(), 1, old.deck().withChapters(List.of(chapter)), "Lektor", null, null);
        var started = new CountDownLatch(1);
        var resume = new CountDownLatch(1);
        var voice = Mockito.spy(speech);
        Mockito.doAnswer(call -> {
            started.countDown();
            resume.await();
            return null;
        }).when(voice).prepare(Mockito.eq(draft), Mockito.any());
        var controller = new Api(db, assistant, show, voice, images);
        var request = new Api.Request(1, draft, "Zapis", null, null, false);
        controller.change(active.id(), UUID.randomUUID(), request);
        try {
            assertThat(started.await(5, TimeUnit.SECONDS)).isTrue();
            assertThatIllegalArgumentException().isThrownBy(() -> controller.delete(active.id(), 1));
            controller.delete(old.id(), 2);
            assertThat(wav).exists();
        } finally {
            resume.countDown();
        }
        Mockito.verify(voice, Mockito.timeout(5000)).deleteUnused(Mockito.anySet());
        assertThat(db.get(active.id()).rev()).isEqualTo(2);
        assertThat(wav).exists();
        controller.delete(active.id(), 2);
        assertThat(wav).doesNotExist();
    }

    @Test
    void restoringIsNonDestructiveAndStaleWritesAreRejected() {
        var p = db.create("Prezentacja", false);
        var newer = Program.blank(json, "Korekta");
        db.record(p.id(), 1, newer, "Zmiana", "Zmień", "Zmieniono");
        assertThatIllegalArgumentException().isThrownBy(() ->
            db.record(p.id(), 1, p.deck(), "Nadpisanie", null, null)
        );
        db.record(p.id(), 2, db.load(p.id(), 1), "Powrót", null, null);
        var current = db.get(p.id());
        assertThat(current.rev()).isEqualTo(3);
        assertThat(current.deck()).isEqualTo(p.deck());
        assertThat(current.messages()).hasSize(3);
        assertThat(db.load(p.id(), 2)).isEqualTo(newer);
    }

    @Test
    void exportIsOfflineDeduplicatedAndEscapesUserInput() throws Exception {
        var ch = db.example().chapters().getFirst();
        var deck = new Deck(
            "T",
            List.of(ch, ch),
            "</script><script>alert(1)</script>",
            "body{}",
            "function render(f){}",
            Map.of(),
            null
        );
        var out = new ByteArrayOutputStream();
        show.export("test", deck, out);
        var files = new HashMap<String, byte[]>();
        try (var in = new ZipInputStream(new ByteArrayInputStream(out.toByteArray()))) {
            for (var e = in.getNextEntry(); e != null; e = in.getNextEntry()) files.put(
                e.getName(),
                in.readAllBytes()
            );
        }
        assertThat(files.keySet()).contains(
            "START.html",
            "stage.html",
            "media.js",
            "inter.woff2",
            "player.js",
            "player.css"
        );
        assertThat(
            files
                .keySet()
                .stream()
                .filter(n -> n.endsWith(".wav"))
                .count()
        ).isEqualTo(1);
        String html = new String(files.get("START.html"), StandardCharsets.UTF_8);
        assertThat(html)
            .contains("audio/", "alert(1)")
            .doesNotContain("</script><script>alert", "127.0.0.1", "/api/", "github_pat_");
    }

    @Test
    void editingFilesValidatesTheEntireSnapshotAndKeepsHistory() {
        var p = db.create("Test", false);
        var media = new ImageTurn(p.id(), images, json, (a, b) -> {}, true, true);
        var previews = new ArrayList<Deck>();
        var draft = new Program(p.deck(), json, media, (a, b) -> {
            if (a.equals("trial")) previews.add((Deck) b);
        });
        draft.write(
            Map.of(
                "show.json",
                Map.of("chapters", List.of(Map.of("title", "Licznik", "seconds", 9))),
                "scene.html",
                "<strong>0</strong>",
                "scene.css",
                "strong{color:lime}",
                "scene.js",
                "function render(f){document.querySelector('strong').textContent=f.time}"
            )
        );
        draft.replace("scene.css", "lime", "white");
        assertThat(previews).hasSize(2);
        assertThat(draft.read("scene.css")).isEqualTo("strong{color:white}");
        assertThat(draft.read("show.json")).contains("Licznik").doesNotContain("function render");
        assertThat(draft.result().chapters().getFirst().seconds()).isEqualTo(9);
        assertThatIllegalArgumentException().isThrownBy(() -> draft.write(Map.of("../secret", "x")));
        assertThatIllegalArgumentException().isThrownBy(() -> draft.replace("scene.css", "lime", "green"));
        assertThatIllegalArgumentException().isThrownBy(() ->
            draft.write(Map.of("scene.js", "bad", "show.json", Map.of("chapters", List.of())))
        );
        assertThat(draft.read("scene.js")).contains("function render");
        db.record(p.id(), 1, draft.result(), "Zapis", null, null);
        assertThat(db.load(p.id(), 2)).isEqualTo(draft.result());
        assertThat(db.load(p.id(), 1)).isEqualTo(p.deck());
        assertThat(draft.tools()).hasSize(3);
    }

    @Test
    void rejectedPreviewDoesNotOverwriteGoodProgram() {
        var p = db.create("Widok", false);
        var draft = new Program(
            p.deck(),
            json,
            new ImageTurn(p.id(), images, json, (a, b) -> {}, false, true),
            (a, b) -> {
                throw new IllegalArgumentException("Błąd renderowania");
            }
        );
        assertThatIllegalArgumentException().isThrownBy(() -> draft.write(Map.of("scene.js", "throw Error()")));
        assertThat(draft.result()).isNull();
        assertThat(draft.read("scene.js")).isEqualTo(p.deck().js());
    }

    @Test
    void longNarrationAndDurationSurviveAnAssistantEditAndHistory() throws Exception {
        var p = db.create("Audiobook", false);
        var media = new ImageTurn(p.id(), images, json, (a, b) -> {}, false, true);
        var program = new Program(p.deck(), json, media, (a, b) -> {});
        String text = "Zażółć gęślą jaźń. ".repeat(4000) + "Ostatnie zdanie.";
        var ch = new Deck.Chapter("Całość", text, 90001.75, "");
        program.write(Map.of("show.json", Map.of("chapters", List.of(ch))));
        db.record(p.id(), 1, program.result(), text, text, null);
        var saved = db.get(p.id());
        assertThat(saved.deck().chapters()).containsExactly(ch);
        assertThat(saved.messages().getLast().body()).isEqualTo(text);
        assertThat(show.timeline(saved.deck(), "/audio/").clips().getFirst().duration()).isEqualTo(ch.seconds());
        assertThatIllegalArgumentException().isThrownBy(() -> new Deck.Chapter("Scena", "", -1, ""));
        assertThatIllegalArgumentException().isThrownBy(() ->
            new Deck.Chapter("Scena", "", Double.POSITIVE_INFINITY, "")
        );
        assertThatIllegalArgumentException().isThrownBy(() -> new Deck.Chapter("Scena", "", Double.NaN, ""));
    }

    @Test
    void voiceBlocksKeepEveryCharacterIncludingPolishWordsAndLongUnbrokenText() {
        var text =
            "Co słychać? Zaczynamy. " + "Bardzo długie zdanie ".repeat(4000) + "🧭".repeat(900) + " Koniec.";
        var parts = Speech.split(text, 399);
        assertThat(String.join("", parts)).isEqualTo(text);
        assertThat(parts.getFirst()).endsWith("Zaczynamy.");
        assertThat(parts).allSatisfy(part -> {
            assertThat(part).isNotEmpty();
            assertThat(Character.isLowSurrogate(part.charAt(0))).isFalse();
            assertThat(Character.isHighSurrogate(part.charAt(part.length() - 1))).isFalse();
        });
        assertThat(Speech.split("", 400)).isEmpty();
    }

    @Test
    void manualAndChatChangesPreservePastedScriptsAndHaveNoStreamDeadline() throws Exception {
        var project = db.create("Tekst", false);
        var text = "Czytamy uważnie. ".repeat(5000) + "KONIEC";
        var deck = project.deck().withChapters(List.of(new Deck.Chapter("Tekst", text, 91000, "")));
        var manual = Map.of("base", 1, "deck", deck, "label", "Długa narracja");
        var chat = Map.of("base", 2, "turn", Map.of("prompt", "Zmień kolor " + text, "index", 0, "model", ""));
        for (var body : List.of(manual, chat)) {
            var res = api
                .perform(
                    post("/api/projects/" + project.id() + "/changes/" + UUID.randomUUID())
                        .header("Host", "localhost:80")
                        .header("X-Prisma", "1")
                        .contentType("application/json")
                        .content(json.writeValueAsBytes(body))
                )
                .andExpect(request().asyncStarted())
                .andReturn();
            assertThat(res.getRequest().getAsyncContext().getTimeout()).isZero();
            // MockMvc interprets a zero servlet timeout as an immediate poll.
            res.getAsyncResult(10_000);
            api.perform(asyncDispatch(res))
                .andExpect(status().isOk())
                .andExpect(content().string(org.hamcrest.Matchers.containsString("\"type\":\"done\"")));
        }
        var result = db.get(project.id());
        assertThat(result.rev()).isEqualTo(3);
        assertThat(result.deck().chapters()).isEqualTo(deck.chapters());
        assertThat(result.messages())
            .extracting(Workspace.Message::body)
            .contains("Zmień kolor " + text);
    }

    @Test
    void longRecordingExtendsOneSceneAndExportsEachAudioPartOnce() throws Exception {
        var voice = Mockito.mock(Speech.class);
        var presenter = new Show(json, voice, images);
        var ch = new Deck.Chapter("Całość", "A i B", 0, "");
        var deck = db.example().withChapters(List.of(ch));
        var one = Path.of("src/main/resources/recordings/0.wav");
        var two = Path.of("src/main/resources/recordings/1.wav");
        Mockito.when(voice.recordings(ch)).thenReturn(List.of(one, two, one));
        var clip = presenter.timeline(deck, "audio/").clips().getFirst();
        double t1 = (Files.size(one) - 44) / 44100.0,
            t2 = (Files.size(two) - 44) / 44100.0;
        assertThat(clip.continuations()).containsExactly(
            new Show.Continuation("audio/1.wav", t1),
            new Show.Continuation("audio/0.wav", t1 + t2)
        );
        assertThat(clip.duration()).isCloseTo(t1 + t2 + t1 + .38, within(.0001));
        var out = new ByteArrayOutputStream();
        presenter.export("test", deck, out);
        try (var in = new ZipInputStream(new ByteArrayInputStream(out.toByteArray()))) {
            var files = new ArrayList<String>();
            for (var e = in.getNextEntry(); e != null; e = in.getNextEntry()) {
                if (e.getName().endsWith(".wav")) files.add(e.getName());
            }
            assertThat(files).containsExactly("audio/0.wav", "audio/1.wav");
        }
    }

    @Test
    void changesToNarrationAndTimesAreScoped() throws Exception {
        var original = db.example();
        var edit = assistant.local(original, new Assistant.Turn("Zmień tytuł na Słońce", 2, "", ""));
        assertThat(edit.deck().chapters().get(2).title()).isEqualTo("Słońce");
        assertThat(edit.deck().chapters().get(2).narration()).isEqualTo(original.chapters().get(2).narration());
        assertThat(edit.deck().html()).isEqualTo(original.html());
        assertThat(show.timeline(edit.deck(), "/audio/").clips().get(2).duration()).isGreaterThanOrEqualTo(8);
    }

    @Test
    void rejectsCrossOriginWritesAndUnexpectedHosts() throws Exception {
        api.perform(get("/api/projects").header("Host", "other.local:80")).andExpect(status().isForbidden());
        api.perform(post("/api/disconnect").header("Host", "localhost:80")).andExpect(status().isForbidden());
        api.perform(
            post("/api/disconnect")
                .header("Host", "localhost:80")
                .header("Origin", "https://other.invalid")
                .header("X-Prisma", "1")
        ).andExpect(status().isForbidden());
        api.perform(get("/api/projects").header("Host", "localhost:80")).andExpect(status().isOk());
    }
}
