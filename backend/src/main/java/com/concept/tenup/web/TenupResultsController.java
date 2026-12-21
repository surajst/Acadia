package com.concept.tenup.web;

import com.concept.tenup.app.TenupException;
import com.concept.tenup.app.TenupPracticeService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * Where TenUp sends chapter-check results (docs/integrations/acadia-tenup.md). No sign-in: the
 * X-TenUp-Signature header, made with the shared results secret, is the proof it came from TenUp.
 */
@RestController
@RequestMapping("/api/integrations/tenup")
public class TenupResultsController {

    private final TenupPracticeService service;

    public TenupResultsController(TenupPracticeService service) {
        this.service = service;
    }

    @PostMapping(value = "/results", consumes = "application/json")
    public ResponseEntity<Map<String, Object>> results(@RequestBody String body,
                                                       @RequestHeader(value = "X-TenUp-Signature", required = false) String signature) {
        TenupPracticeService.Received r = service.receiveResult(body, signature);
        return ResponseEntity.ok(Map.of("ok", true, "duplicate", r == TenupPracticeService.Received.ALREADY_SEEN));
    }

    @ExceptionHandler(TenupException.class)
    public ResponseEntity<Map<String, Object>> refused(TenupException e) {
        return ResponseEntity.status(e.status()).body(Map.of("ok", false, "error", e.getMessage()));
    }
}
