package com.concept.nursery.web;

import com.concept.nursery.app.ObservationService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** A nursery parent's learning journey: shared observations and published term reports. */
@RestController
public class MobileObservationController {

    private final ObservationService observations;

    public MobileObservationController(ObservationService observations) {
        this.observations = observations;
    }

    @GetMapping("/api/mobile/parent/journey")
    public ObservationService.ParentJourney journey(Authentication authentication,
                                                    @RequestParam(value = "studentId", required = false) UUID studentId) {
        return observations.journeyForParent(authentication, studentId);
    }

    @GetMapping("/api/mobile/parent/progress-report/{id}")
    public ObservationService.ReportSheet report(Authentication authentication, @PathVariable("id") UUID id) {
        return observations.reportForParent(authentication, id);
    }
}
