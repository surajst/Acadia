package com.concept.demoschool.app;

import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Startup: builds the demo only when a password is set, and never stops the server. */
class DemoSchoolBootstrapTest {

    @Test
    void noPasswordMeansNoDemoSchool() {
        DemoSchoolService service = mock(DemoSchoolService.class);
        new DemoSchoolBootstrap(service, "", true).run(null);
        verify(service, never()).ensure(anyString());
    }

    @Test
    void withAPasswordItIsBuiltIfMissing() {
        DemoSchoolService service = mock(DemoSchoolService.class);
        when(service.ensure("a-demo-pass")).thenReturn(Optional.empty());
        new DemoSchoolBootstrap(service, "a-demo-pass", true).run(null);
        verify(service).ensure("a-demo-pass");
    }

    @Test
    void aFailedBuildIsLoggedNotThrown() {
        DemoSchoolService service = mock(DemoSchoolService.class);
        when(service.ensure(anyString())).thenThrow(new IllegalStateException("boom"));
        new DemoSchoolBootstrap(service, "a-demo-pass", true).run(null);
    }
}
