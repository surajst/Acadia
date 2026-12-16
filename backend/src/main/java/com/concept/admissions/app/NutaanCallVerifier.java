package com.concept.admissions.app;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Optional;

/**
 * {@link CallVerifier} against Nutaan's REST API: {@code GET /voice/calls/:id}
 * with the platform's API key.
 *
 * <p>One key, ACADIA's own, covers every school's agent: we resell the line, so
 * the agents live in our Nutaan workspace and no school's secret is stored here.
 * The base URL is a property so tests can point it at a local server.
 */
@Service
public class NutaanCallVerifier implements CallVerifier {

    static final Duration TIMEOUT = Duration.ofSeconds(8);

    private final HttpClient httpClient = HttpClient.newBuilder().connectTimeout(TIMEOUT).build();
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final String apiBase;
    private final String apiKey;

    public NutaanCallVerifier(@Value("${app.admissions.nutaan.api-base:https://nutaan.com/api}") String apiBase,
                              @Value("${app.admissions.nutaan.api-key:}") String apiKey) {
        this.apiBase = apiBase.endsWith("/") ? apiBase.substring(0, apiBase.length() - 1) : apiBase;
        this.apiKey = apiKey == null ? "" : apiKey.trim();
    }

    @Override
    public boolean isConfigured() {
        return !apiKey.isEmpty();
    }

    @Override
    public Optional<CallReport> lookUp(String callId) {
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(apiBase + "/voice/calls/" + URLEncoder.encode(callId, StandardCharsets.UTF_8)))
                .timeout(TIMEOUT)
                .header("X-API-Key", apiKey)
                .header("Accept", "application/json")
                .GET()
                .build();
        try {
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == 404) {
                return Optional.empty();
            }
            if (response.statusCode() != 200) {
                throw new CallVerifierUnavailable("Nutaan answered " + response.statusCode(), null);
            }
            return Optional.of(NutaanCallReports.parse(objectMapper.readTree(response.body())));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new CallVerifierUnavailable("Interrupted asking Nutaan", e);
        } catch (java.io.IOException e) {
            throw new CallVerifierUnavailable("Couldn't reach Nutaan", e);
        }
    }
}
