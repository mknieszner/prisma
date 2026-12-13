package pl.prisma;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.nio.file.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.config.annotation.*;

@Configuration
class LocalWeb extends OncePerRequestFilter implements WebMvcConfigurer {

    @Value("${studio.home}")
    String folder;

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/show/**").addResourceLocations("classpath:/show/");
        registry
            .addResourceHandler("/audio/**")
            .addResourceLocations(
                Path.of(folder, "audio").toAbsolutePath().normalize().toUri().toString().replaceAll("/*$", "/")
            );
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
        throws IOException, ServletException
    {
        String host = request.getHeader("Host");
        int port = request.getLocalPort();
        String url = request.getRequestURI();
        boolean write = !Set.of("GET", "HEAD").contains(request.getMethod());
        String origin = request.getHeader("Origin");
        if (
            !Set.of("127.0.0.1:" + port, "localhost:" + port).contains(host) ||
            (write &&
                (!"1".equals(request.getHeader("X-Prisma")) ||
                    (origin != null && !origin.equals("http://" + host)))) ||
            (url.startsWith("/audio/") && !url.matches("/audio/[a-f0-9]{64}\\.wav"))
        ) {
            response.sendError(403);
            return;
        }
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("Referrer-Policy", "no-referrer");
        String csp =
            "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; ";
        if (url.equals("/show/stage.html")) {
            csp =
                "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src 'none'; sandbox allow-scripts";
        } else if (url.startsWith("/show/")) {
            response.setHeader("Access-Control-Allow-Origin", "*");
            csp += "frame-ancestors 'self'; connect-src 'none';";
        } else csp += "frame-ancestors 'none';";
        response.setHeader("Content-Security-Policy", csp);
        response.setHeader("Cache-Control", "no-store");
        chain.doFilter(request, response);
    }
}
