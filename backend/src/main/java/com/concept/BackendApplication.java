package com.concept;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BackendApplication {
    public static void main(String[] args) {
        useSchoolClock();
        SpringApplication.run(BackendApplication.class, args);
    }

    /**
     * Sets the JVM's default zone to the school's before anything else starts.
     *
     * <p>{@link com.concept.config.SchoolTimeZoneConfig} also sets it, but only
     * once Spring is half-way up -- after the connection pool, Flyway and the
     * JDBC driver have already read the old default (UTC on Render). Dates
     * written after the switch were then read back a day early: a child who
     * opened the app this evening showed as active yesterday, and a daily
     * quest ticked today came back as yesterday's. Setting the zone first
     * means every part of the stack agrees from the start.
     */
    static void useSchoolClock() {
        String zone = System.getProperty("app.school-timezone");
        if (zone == null || zone.isBlank()) zone = System.getenv("APP_SCHOOL_TIMEZONE");
        if (zone == null || zone.isBlank()) zone = "Asia/Kolkata";
        try {
            java.util.TimeZone.setDefault(java.util.TimeZone.getTimeZone(java.time.ZoneId.of(zone)));
        } catch (java.time.DateTimeException e) {
            System.err.println("app.school-timezone is not a valid zone id: '" + zone + "'; leaving the JVM default in place.");
        }
    }

    /**
     * Closes the local H2 file cleanly on shutdown.
     *
     * <p>Guarded on the database actually being H2. It used to issue SHUTDOWN
     * against whatever DataSource was configured, so every production deploy
     * logged "Failed to cleanly shutdown H2: syntax error at or near SHUTDOWN"
     * as an ERROR -- Postgres has no such statement. Harmless in itself, but a
     * recurring error nobody needs to read is how real errors get skimmed past.
     */
    @org.springframework.context.annotation.Bean
    public org.springframework.context.ApplicationListener<org.springframework.context.event.ContextClosedEvent> closeH2Database(javax.sql.DataSource dataSource) {
        return event -> {
            try (java.sql.Connection conn = dataSource.getConnection()) {
                String product = conn.getMetaData().getDatabaseProductName();
                if (!"H2".equalsIgnoreCase(product)) {
                    return;
                }
                try (java.sql.Statement stat = conn.createStatement()) {
                    stat.execute("SHUTDOWN");
                }
                System.out.println("Gracefully shut down H2 database.");
            } catch (Exception e) {
                System.err.println("Failed to cleanly shutdown H2: " + e.getMessage());
            }
        };
    }
}
