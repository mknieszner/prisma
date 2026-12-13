package pl.prisma;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.*;
import java.util.*;
import java.util.function.Consumer;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class Workspace {

    record Summary(String id, String title, int rev, long time) {}

    record Version(int rev, String label, long time) {}

    record Message(String author, String body, int rev, List<String> pictures) {}

    record Project(String id, int rev, Deck deck, List<Version> versions, List<Message> messages) {}

    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final Images images;
    private final Deck example;

    Deck example() {
        return example;
    }

    Workspace(JdbcTemplate db, ObjectMapper json, Images images) throws IOException {
        this.images = images;
        this.db = db;
        this.json = json;
        example = Program.bundled(json, "demo");
    }

    private Deck parse(String value) {
        try {
            return json.readValue(value, Deck.class);
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    List<Summary> list() {
        return db.query("select * from projects order by changed desc", (r, i) ->
            new Summary(r.getString("id"), r.getString("title"), r.getInt("current_rev"), r.getLong("changed"))
        );
    }

    @Transactional
    public void delete(String id, int rev, Consumer<Deck> removed) {
        var current = db.queryForList("select current_rev from projects where id=? for update", Integer.class, id);
        if (current.isEmpty()) return;
        if (current.getFirst() != rev) throw new IllegalArgumentException(
            "W innej karcie zapisano zmiany. Otwórz ponownie listę prezentacji."
        );
        db.query("select payload from versions where project=?", r -> {
            removed.accept(parse(r.getString(1)));
        }, id);
        db.update("delete from messages where project=?", id);
        db.update("delete from project_images where project=?", id);
        db.update("delete from versions where project=?", id);
        db.update("delete from projects where id=?", id);
    }

    void forEachDeck(Consumer<Deck> visit) {
        visit.accept(example);
        db.query("select payload from versions", r -> {
            visit.accept(parse(r.getString(1)));
        });
    }

    @Transactional
    public Project create(String title, boolean demo) {
        String id = UUID.randomUUID().toString();
        Deck initial = demo ? example : Program.blank(json, title);
        db.update(
            "insert into projects(id,title,changed) values (?,?,?)",
            id,
            initial.title(),
            System.currentTimeMillis()
        );
        return record(
            id,
            0,
            initial,
            demo ? "Przykładowa prezentacja" : "Nowa prezentacja",
            demo
                ? "Pokaż, jak asystent sprawdza, gdzie jest paczka. Chcę widzieć drogę od pytania klienta do odpowiedzi kuriera."
                : null,
            demo
                ? "Prześledź losy jednej paczki od pierwszej wiadomości po godzinę dostawy. Włącz pokaz, żeby zobaczyć, jak asystent znajduje odpowiedź."
                : "Od czego zaczniemy? Opowiedz, co chcesz pokazać i komu. Możesz dołączyć zdjęcia lub opisać ruch, kolory i styl."
        );
    }

    Project get(String id) {
        var history = db.query(
            "select rev,description,created from versions where project=? order by rev desc",
            (r, i) -> new Version(r.getInt(1), r.getString(2), r.getLong(3)),
            id
        );
        if (history.isEmpty()) throw new IllegalArgumentException("Nie znaleziono prezentacji.");
        int rev = history.getFirst().rev();
        var messages = db.query(
            "select author,body,rev,pictures from messages where project=? order by seq",
            (r, i) ->
                new Message(
                    r.getString(1),
                    r.getString(2),
                    r.getInt(3),
                    r.getString(4).isBlank() ? List.of() : List.of(r.getString(4).split(","))
                ),
            id
        );
        return new Project(id, rev, load(id, rev), history, messages);
    }

    Deck load(String id, int rev) {
        return db
            .query(
                "select payload from versions where project=? and rev=?",
                (r, i) -> parse(r.getString(1)),
                id,
                rev
            )
            .stream()
            .findFirst()
            .orElseThrow(() -> new IllegalArgumentException("Nie znaleziono wersji."));
    }

    private void message(String id, int rev, String author, String body, List<String> pictures) {
        if (body != null && !body.isBlank()) db.update(
            "insert into messages(project,rev,author,body,pictures) values(?,?,?,?,?)",
            id,
            rev,
            author,
            body,
            String.join(",", pictures)
        );
    }

    @Transactional
    public Project record(String id, int base, Deck deck, String label, String prompt, String answer) {
        return record(id, base, deck, label, prompt, answer, List.of(), List.of());
    }

    @Transactional
    public Project record(
        String id,
        int base,
        Deck deck,
        String label,
        String prompt,
        String answer,
        List<String> attached,
        List<String> created
    ) {
        images.verify(id, deck);
        int rev = base + 1;
        long time = System.currentTimeMillis();
        int updated = db.update(
            "update projects set title=?,current_rev=?,changed=? where id=? and current_rev=?",
            deck.title(),
            rev,
            time,
            id,
            base
        );
        if (updated != 1) throw new IllegalArgumentException(
            "W innej karcie zapisano zmiany. Otwórz projekt ponownie."
        );
        try {
            db.update(
                "insert into versions values (?,?,?,?,?)",
                id,
                rev,
                time,
                Deck.clip(label, 280),
                json.writeValueAsString(deck)
            );
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
        message(id, rev, "user", prompt, attached);
        message(id, rev, "assistant", answer, created);
        return get(id);
    }

    @Transactional
    public Project discuss(
        String id,
        int rev,
        String prompt,
        String answer,
        List<String> attached,
        List<String> created
    ) {
        if (get(id).rev() != rev) throw new IllegalArgumentException("Odśwież projekt.");
        message(id, rev, "user", prompt, attached);
        message(id, rev, "assistant", answer, created);
        return get(id);
    }
}
