package pl.prisma;

import com.drew.imaging.ImageMetadataReader;
import com.drew.metadata.exif.ExifIFD0Directory;
import java.awt.*;
import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import java.io.*;
import java.util.*;
import java.util.List;
import java.util.regex.Pattern;
import javax.imageio.*;
import javax.imageio.stream.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
class Images {

    private static final Pattern ID = Pattern.compile("img_[a-f0-9]{32}\\.(jpg|png|webp)");

    static boolean valid(String id) {
        return id != null && ID.matcher(id).matches();
    }

    static String mime(String id) {
        return id.endsWith(".jpg") ? "image/jpeg" : id.endsWith(".webp") ? "image/webp" : "image/png";
    }

    record Picture(String id, String name, String origin, int width, int height, boolean shared) {}

    record Edit(
        String format,
        Integer quality,
        Integer width,
        Double x,
        Double y,
        Double w,
        Double h,
        Integer brightness,
        Integer contrast,
        Integer saturation
    ) {}

    private record Decoded(BufferedImage image, String format) {}

    private final JdbcTemplate db;

    Images(JdbcTemplate db) {
        this.db = db;
    }

    List<Picture> list(String project) {
        return db.query(
            "select id,title,origin,w,h,shared from project_images where project=? order by created desc",
            (r, i) ->
                new Picture(
                    r.getString(1),
                    r.getString(2),
                    r.getString(3),
                    r.getInt(4),
                    r.getInt(5),
                    r.getBoolean(6)
                ),
            project
        );
    }

    void verify(String project, String id) {
        if (
            !valid(id) ||
            !Boolean.TRUE.equals(
                db.queryForObject(
                    "select exists(select 1 from project_images where project=? and id=?)",
                    Boolean.class,
                    project,
                    id
                )
            )
        ) throw new IllegalArgumentException("Obraz nie należy do tej prezentacji.");
    }

    void verify(String project, Deck deck) {
        for (var id : deck.imageIds()) verify(project, id);
    }

    byte[] data(String project, String id, boolean thumb) {
        verify(project, id);
        return db.queryForObject(
            "select " + (thumb ? "thumbnail" : "original") + " from project_images where project=? and id=?",
            byte[].class,
            project,
            id
        );
    }

    void share(String project, String id) {
        verify(project, id);
        db.update("update project_images set shared=true where project=? and id=?", project, id);
    }

    // Preserve the original file. Derivatives and vision previews use display orientation and drop EXIF.
    synchronized Picture add(String project, String name, String origin, byte[] data) {
        if (
            !Boolean.TRUE.equals(
                db.queryForObject("select exists(select 1 from projects where id=?)", Boolean.class, project)
            )
        ) throw new IllegalArgumentException("Nie znaleziono prezentacji.");
        if (origin.equals("upload") && data.length > 12 * 1024 * 1024) throw new IllegalArgumentException(
            "Wybierz obraz do 12 MB."
        );
        var decoded = decode(data);
        var img = decoded.image();
        String id = "img_" + UUID.randomUUID().toString().replace("-", "") + "." + decoded.format();
        String safe = Objects.toString(name, "Obraz")
            .replaceAll("[\\p{Cntrl}/\\\\]", " ")
            .strip()
            .replaceFirst("(?i)\\.(png|jpe?g|webp)$", "");
        String title = Deck.clip(safe.isBlank() ? "Obraz" : safe, 112) + "." + decoded.format();
        var thumb = encode(resize(img, 360), "jpg", 82);
        boolean shared = origin.equals("generated") || origin.equals("assistant");
        db.update(
            "insert into project_images(id,project,title,origin,created,w,h,shared,original,thumbnail) values(?,?,?,?,?,?,?,?,?,?)",
            id,
            project,
            title,
            origin,
            System.currentTimeMillis(),
            img.getWidth(),
            img.getHeight(),
            shared,
            data,
            thumb
        );
        return new Picture(id, title, origin, img.getWidth(), img.getHeight(), shared);
    }

    private static void dimensions(int w, int h) {
        if (
            w <= 0 || h <= 0 || w > 12000 || h > 12000 || (long) w * h > 25_000_000L
        ) throw new IllegalArgumentException("Obraz może mieć do 25 megapikseli i 12 000 pikseli na bok.");
    }

    private static Decoded decode(byte[] bytes) {
        String error = "Wybierz poprawny obraz PNG, JPG lub WebP.";
        try (var in = new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
            var readers = ImageIO.getImageReaders(in);
            if (!readers.hasNext()) throw new IOException();
            var reader = readers.next();
            try {
                String format = reader.getFormatName().toLowerCase(Locale.ROOT);
                if (format.equals("jpeg")) format = "jpg";
                if (!Set.of("png", "jpg", "webp").contains(format)) throw new IOException();
                reader.setInput(in, true, true);
                dimensions(reader.getWidth(0), reader.getHeight(0));
                var image = reader.read(0);
                return new Decoded(oriented(image, bytes), format);
            } finally {
                reader.dispose();
            }
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException(error + " Limit to 25 megapikseli.");
        } catch (IOException | RuntimeException e) {
            throw new IllegalArgumentException(error);
        }
    }

    private static BufferedImage oriented(BufferedImage im, byte[] bytes) {
        int orientation = 1;
        try {
            var info = ImageMetadataReader.readMetadata(new ByteArrayInputStream(bytes)).getFirstDirectoryOfType(
                ExifIFD0Directory.class
            );
            if (info != null) orientation = info.getInt(ExifIFD0Directory.TAG_ORIENTATION);
        } catch (Exception ignored) {
            /* No orientation tag. */
        }
        int w = im.getWidth(),
            h = im.getHeight();
        var a = switch (orientation) {
            case 2 -> new AffineTransform(-1, 0, 0, 1, w, 0);
            case 3 -> new AffineTransform(-1, 0, 0, -1, w, h);
            case 4 -> new AffineTransform(1, 0, 0, -1, 0, h);
            case 5 -> new AffineTransform(0, 1, 1, 0, 0, 0);
            case 6 -> new AffineTransform(0, 1, -1, 0, h, 0);
            case 7 -> new AffineTransform(0, -1, -1, 0, h, w);
            case 8 -> new AffineTransform(0, -1, 1, 0, 0, w);
            default -> null;
        };
        if (a == null) return im;
        var target = new BufferedImage(
            orientation >= 5 ? h : w,
            orientation >= 5 ? w : h,
            BufferedImage.TYPE_INT_ARGB
        );
        var g = target.createGraphics();
        try {
            g.drawImage(im, a, null);
        } finally {
            g.dispose();
        }
        return target;
    }

    private static BufferedImage resize(BufferedImage image, int limit) {
        double scale = Math.min(1, limit / (double) Math.max(image.getWidth(), image.getHeight()));
        return draw(
            image,
            Math.max(1, (int) Math.round(scale * image.getWidth())),
            Math.max(1, (int) Math.round(scale * image.getHeight())),
            false
        );
    }

    private static BufferedImage draw(BufferedImage source, int w, int h, boolean transparent) {
        dimensions(w, h);
        var target = new BufferedImage(
            w,
            h,
            transparent ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB
        );
        var g = target.createGraphics();
        try {
            if (!transparent) {
                g.setColor(Color.WHITE);
                g.fillRect(0, 0, w, h);
            }
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            g.drawImage(source, 0, 0, w, h, null);
        } finally {
            g.dispose();
        }
        return target;
    }

    private static byte[] encode(BufferedImage image, String format, int quality) {
        var b = new ByteArrayOutputStream();
        var writer = ImageIO.getImageWritersByFormatName(format).next();
        try (var os = new MemoryCacheImageOutputStream(b)) {
            writer.setOutput(os);
            var p = writer.getDefaultWriteParam();
            if ("jpg".equals(format)) {
                p.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
                p.setCompressionQuality(quality / 100f);
            }
            writer.write(null, new IIOImage(image, null, null), p);
            os.flush();
            return b.toByteArray();
        } catch (IOException e) {
            throw new IllegalArgumentException("Nie można zapisać obrazu.");
        } finally {
            writer.dispose();
        }
    }

    private static double check(Number n, double fallback, double min, double max) {
        double v = n == null ? fallback : n.doubleValue();
        if (!Double.isFinite(v) || v < min || v > max) throw new IllegalArgumentException(
            "Sprawdź zakres kadru, rozmiar i ustawienia obrazu."
        );
        return v;
    }

    synchronized String vision(String project, String id) {
        var image = decode(data(project, id, false)).image();
        return Base64.getEncoder().encodeToString(encode(resize(image, 1440), "jpg", 90));
    }

    synchronized Picture edit(String project, String id, Edit e, boolean agent) {
        var source = decode(data(project, id, false)).image();
        var format = Objects.toString(
            e.format(),
            id.endsWith(".jpg") || e.quality() != null ? "jpg" : "png"
        ).toLowerCase(Locale.ROOT);
        if ("jpeg".equals(format)) format = "jpg";
        if (!Set.of("jpg", "png").contains(format)) throw new IllegalArgumentException("Wybierz PNG lub JPG.");
        int quality = (int) check(e.quality(), 90, 1, 100);
        int iw = source.getWidth(),
            ih = source.getHeight();
        double x = check(e.x(), 0, 0, 99.99),
            y = check(e.y(), 0, 0, 99.99);
        double w = check(e.w(), 100 - x, .01, 100),
            h = check(e.h(), 100 - y, .01, 100);
        if (x + w > 100.001 || y + h > 100.001) throw new IllegalArgumentException("Kadr wychodzi poza obraz.");
        int left = Math.min(iw - 1, (int) Math.round((iw * x) / 100)),
            top = Math.min(ih - 1, (int) Math.round((ih * y) / 100));
        var crop = source.getSubimage(
            left,
            top,
            Math.clamp(Math.round((iw * w) / 100), 1, iw - left),
            Math.clamp(Math.round((ih * h) / 100), 1, ih - top)
        );
        int width = (int) check(e.width(), crop.getWidth(), 1, 12000);
        int height = Math.max(1, (int) Math.round(((double) width * crop.getHeight()) / crop.getWidth()));
        var out = draw(crop, width, height, "png".equals(format));
        double brightness = 1 + check(e.brightness(), 0, -100, 100) / 100;
        double contrast = 1 + check(e.contrast(), 0, -100, 100) / 100;
        double saturation = 1 + check(e.saturation(), 0, -100, 100) / 100;
        if (brightness != 1 || contrast != 1 || saturation != 1) {
            int[] row = new int[width];
            for (int j = 0; j < height; j++) {
                out.getRGB(0, j, width, 1, row, 0, width);
                for (int i = 0; i < width; i++) {
                    int p = row[i],
                        r = (p >> 16) & 255,
                        g = (p >> 8) & 255,
                        b = p & 255;
                    double lum = .213 * r + .715 * g + .072 * b;
                    double k = saturation * brightness * contrast,
                        base = (1 - saturation) * lum * brightness * contrast + (1 - contrast) * 127.5;
                    row[i] =
                        (p & 0xff000000) |
                        (channel(base + k * r) << 16) |
                        (channel(base + k * g) << 8) |
                        channel(base + k * b);
                }
                out.setRGB(0, j, width, 1, row, 0, width);
            }
        }
        var original = db.queryForObject(
            "select title from project_images where project=? and id=?",
            String.class,
            project,
            id
        );
        return add(
            project,
            original.replaceFirst("\\.[^.]+$", "") + " · kopia",
            agent ? "assistant" : "edited",
            encode(out, format, quality)
        );
    }

    private static int channel(double n) {
        return Math.clamp(Math.round(n), 0, 255);
    }
}
