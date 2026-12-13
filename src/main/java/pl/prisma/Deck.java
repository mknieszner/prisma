package pl.prisma;

import java.util.*;

// A revision captures the complete editable program plus a timeline, independent of the player.
record Deck(
    String title,
    List<Chapter> chapters,
    String html,
    String css,
    String js,
    Map<String, String> assets,
    String accent
) {
    Deck {
        title = required(title, 120);
        if (
            chapters == null || chapters.isEmpty() || chapters.stream().anyMatch(Objects::isNull)
        ) throw new IllegalArgumentException("Dodaj co najmniej jedną scenę.");
        chapters = List.copyOf(chapters);
        html = limited(html, 1_000_000);
        css = limited(css, 1_000_000);
        js = limited(js, 1_000_000);
        if (html.isBlank() && js.isBlank()) throw new IllegalArgumentException("Brak zawartości prezentacji.");
        if (accent == null || accent.isBlank()) accent = "#65f3ca";
        if (!accent.matches("#[a-fA-F0-9]{6}")) throw new IllegalArgumentException("Wybierz prawidłowy kolor.");
        if (assets == null) assets = Map.of();
        for (var item : assets.entrySet()) {
            if (
                !item.getKey().matches("[a-zA-Z][a-zA-Z0-9_-]*") || !Images.valid(item.getValue())
            ) throw new IllegalArgumentException("Sprawdź nazwy i identyfikatory obrazów.");
        }
        assets = Map.copyOf(assets);
    }

    record Chapter(String title, String narration, double seconds, String image) {
        Chapter {
            title = required(title, 160);
            narration = Objects.toString(narration, "").strip();
            if (!Double.isFinite(seconds) || seconds < 0) throw new IllegalArgumentException(
                "Sprawdź czas sceny."
            );
            if (image == null) image = "";
            if (!image.isBlank() && !Images.valid(image)) throw new IllegalArgumentException(
                "Wybierz obraz z tego projektu."
            );
        }
    }

    Set<String> imageIds() {
        var ids = new LinkedHashSet<>(assets.values());
        for (var ch : chapters) if (Images.valid(ch.image())) ids.add(ch.image());
        return ids;
    }

    Deck withChapters(List<Chapter> next) {
        return new Deck(title, next, html, css, js, assets, accent);
    }

    static String required(String value) {
        if (value == null || value.isBlank()) throw new IllegalArgumentException("Uzupełnij wymagane pola.");
        return value.strip();
    }

    static String required(String value, int max) {
        return limited(required(value), max);
    }

    static String limited(String value, int max) {
        if (value == null) return "";
        if (value.length() > max) throw new IllegalArgumentException("Skróć tekst do " + max + " znaków.");
        return value;
    }

    static String clip(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max - 1).stripTrailing() + "…";
    }
}
