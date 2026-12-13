package pl.prisma;

import java.io.*;
import java.util.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.*;

@RestController
@RequestMapping("/api/projects/{project}/images")
class ImageApi {

    private final Images images;

    ImageApi(Images images) {
        this.images = images;
    }

    @GetMapping
    List<Images.Picture> list(@PathVariable String project) {
        return images.list(project);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    Images.Picture upload(
        @PathVariable String project,
        @RequestParam("file") MultipartFile file
    ) throws IOException {
        return images.add(project, file.getOriginalFilename(), "upload", file.getBytes());
    }

    @GetMapping("/{id}")
    ResponseEntity<byte[]> get(
        @PathVariable String project,
        @PathVariable String id,
        @RequestParam(defaultValue = "false") boolean thumb
    ) {
        var bytes = images.data(project, id, thumb);
        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(thumb ? "image/jpeg" : Images.mime(id)))
            .body(bytes);
    }

    @PostMapping("/{id}/edit")
    Images.Picture edit(@PathVariable String project, @PathVariable String id, @RequestBody Images.Edit options) {
        return images.edit(project, id, options, false);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    Map<String, String> invalid(IllegalArgumentException e) {
        return Map.of("message", e.getMessage());
    }
}
