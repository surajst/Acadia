package com.concept.demoschool.app;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/**
 * Builds the demo school when the server starts, if it is not there yet.
 *
 * <p>Switched on by setting {@code DEMO_SCHOOL_PASSWORD}: that is the password
 * every demo login gets, and it lives only in the deployment's environment, never
 * in the code. Without it there is no demo school. A failure here is logged and
 * the server starts anyway -- a broken demo must never take real schools down.
 */
@Component
@Order(100)
public class DemoSchoolBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoSchoolBootstrap.class);

    private final DemoSchoolService demoSchool;
    private final String password;
    private final boolean buildOnStartup;

    public DemoSchoolBootstrap(DemoSchoolService demoSchool,
                               @Value("${app.demo-school.password:}") String password,
                               @Value("${app.demo-school.build-on-startup:true}") boolean buildOnStartup) {
        this.demoSchool = demoSchool;
        this.password = password == null ? "" : password;
        this.buildOnStartup = buildOnStartup;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (password.isBlank()) {
            log.info("Demo school is off: DEMO_SCHOOL_PASSWORD is not set");
            return;
        }
        if (!buildOnStartup) {
            return; // tests build it themselves, inside a transaction they roll back
        }
        try {
            demoSchool.ensure(password).ifPresentOrElse(
                    built -> log.info("Demo school created"),
                    () -> log.info("Demo school already exists"));
        } catch (RuntimeException e) {
            log.error("Couldn't build the demo school; the server carries on without it", e);
        }
    }

    public String password() {
        return password;
    }
}
