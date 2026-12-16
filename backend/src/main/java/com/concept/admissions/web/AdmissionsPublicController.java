package com.concept.admissions.web;

import com.concept.admissions.app.AdmissionCaptureService;
import com.concept.admissions.app.AdmissionSettingsService;
import com.concept.admissions.app.AdmissionViews.CaptureResult;
import com.concept.admissions.app.AdmissionsException;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * The two addresses the calling service uses. Nobody is signed in: the key in
 * the path is what names the school.
 * <ul>
 *   <li>{@code GET .../{publicKey}/info} -- the page the agent answers from.
 *       Public information, so the key in it need not be secret.</li>
 *   <li>{@code POST .../calls/{webhookToken}} -- a finished call. The token is
 *       secret, and the call is checked with the service before it is filed.</li>
 * </ul>
 */
@RestController
public class AdmissionsPublicController {

    private final AdmissionSettingsService settingsService;
    private final AdmissionCaptureService captureService;

    public AdmissionsPublicController(AdmissionSettingsService settingsService, AdmissionCaptureService captureService) {
        this.settingsService = settingsService;
        this.captureService = captureService;
    }

    @GetMapping(value = "/api/public/admissions/{publicKey}/info", produces = "text/plain;charset=UTF-8")
    public ResponseEntity<String> info(@PathVariable String publicKey) {
        return ResponseEntity.ok()
                .contentType(new MediaType("text", "plain", java.nio.charset.StandardCharsets.UTF_8))
                .cacheControl(CacheControl.noStore())
                .body(settingsService.infoText(publicKey));
    }

    @PostMapping("/api/public/admissions/calls/{webhookToken}")
    public ResponseEntity<Map<String, Object>> callEnded(@PathVariable String webhookToken,
                                                         @RequestBody(required = false) JsonNode body) {
        CaptureResult result = captureService.captureCall(webhookToken, body);
        Map<String, Object> out = new java.util.LinkedHashMap<>();
        out.put("result", result.outcome().name().toLowerCase());
        if (result.enquiryId() != null) out.put("enquiryId", result.enquiryId());
        return ResponseEntity.ok(out);
    }

    /**
     * 404 for an unknown key, 400 for a report we refuse (retrying will not
     * help), 503 when the call could not be checked (retrying may).
     */
    @ExceptionHandler(AdmissionsException.class)
    public ResponseEntity<Map<String, String>> refused(AdmissionsException e) {
        HttpStatus status = switch (e.kind()) {
            case NOT_FOUND -> HttpStatus.NOT_FOUND;
            case UNAVAILABLE -> HttpStatus.SERVICE_UNAVAILABLE;
            default -> HttpStatus.BAD_REQUEST;
        };
        return ResponseEntity.status(status).body(Map.of("error", e.getMessage()));
    }
}
