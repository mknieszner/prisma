package pl.prisma;

import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.boot.web.servlet.context.ServletWebServerApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.event.EventListener;

@SpringBootApplication
public class StudioApplication {

    private boolean newWorkspace;

    public static void main(String[] args) {
        SpringApplication.run(StudioApplication.class, args);
    }

    @Bean
    FlywayMigrationStrategy migrate() {
        // An empty project list can be intentional. Seed only when V1 creates the schema.
        return flyway -> newWorkspace = flyway.migrate().migrations.stream().anyMatch(m -> "1".equals(m.version));
    }

    @Bean
    ApplicationRunner seed(Workspace workspace) {
        return args -> {
            if (newWorkspace && workspace.list().isEmpty()) workspace.create("", true);
        };
    }

    @EventListener
    void started(ApplicationReadyEvent e) {
        if (!(e.getApplicationContext() instanceof ServletWebServerApplicationContext ctx)) return;
        String url = "http://127.0.0.1:" + ctx.getWebServer().getPort() + "/";
        System.out.println("Prisma Studio   " + url);
        if (!e.getApplicationContext().getEnvironment().getProperty("studio.open", Boolean.class, false)) return;
        try {
            if (System.getProperty("os.name").startsWith("Windows")) new ProcessBuilder(
                "rundll32.exe",
                "url.dll,FileProtocolHandler",
                url
            ).start();
        } catch (Exception ignored) {
            System.out.println("Otwórz adres w przeglądarce: " + url);
        }
    }
}
