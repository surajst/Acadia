package com.concept.admissions.app;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The call lookup against a stand-in for Nutaan's API, not the real one. */
class NutaanCallVerifierTest {

    private HttpServer server;
    private final AtomicReference<String> seenKey = new AtomicReference<>();

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/voice/calls/", ex -> {
            seenKey.set(ex.getRequestHeaders().getFirst("X-API-Key"));
            String id = ex.getRequestURI().getPath().substring("/api/voice/calls/".length());
            int status;
            String body;
            switch (id) {
                case "real" -> { status = 200; body = "{\"call_id\":\"real\",\"agent_id\":\"ag-1\",\"from_number\":\"+919800000001\","
                        + "\"analysis\":{\"summary\":\"Grade 2 enquiry\"}}"; }
                case "broken" -> { status = 500; body = "{}"; }
                default -> { status = 404; body = "{\"error\":\"not found\"}"; }
            }
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(status, bytes.length);
            try (OutputStream out = ex.getResponseBody()) { out.write(bytes); }
        });
        server.start();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private NutaanCallVerifier verifier(String key) {
        return new NutaanCallVerifier("http://127.0.0.1:" + server.getAddress().getPort() + "/api/", key);
    }

    @Test
    void aRealCallComesBackAsTheServiceRecordedIt() {
        CallReport r = verifier("nut-test").lookUp("real").orElseThrow();
        assertEquals("ag-1", r.agentId());
        assertEquals("Grade 2 enquiry", r.summary());
        assertEquals("nut-test", seenKey.get(), "the key goes in the header Nutaan documents");
    }

    @Test
    void anUnknownCallIsEmptyAndAnOutageIsSaidToBeOne() {
        assertTrue(verifier("nut-test").lookUp("made-up").isEmpty());
        assertThrows(CallVerifier.CallVerifierUnavailable.class, () -> verifier("nut-test").lookUp("broken"));
    }

    @Test
    void withNoKeyCheckingIsOff() {
        assertFalse(verifier("  ").isConfigured());
        assertTrue(verifier("nut-x").isConfigured());
    }
}
