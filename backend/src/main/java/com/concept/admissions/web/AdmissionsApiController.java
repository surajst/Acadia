package com.concept.admissions.web;

import com.concept.admissions.app.AdmissionSettingsService;
import com.concept.admissions.app.AdmissionViews.ClassOption;
import com.concept.admissions.app.AdmissionViews.ConvertResult;
import com.concept.admissions.app.AdmissionViews.EnquiryDetailView;
import com.concept.admissions.app.AdmissionViews.EnquiryView;
import com.concept.admissions.app.AdmissionViews.NewEnquiry;
import com.concept.admissions.app.AdmissionViews.SettingsCommand;
import com.concept.admissions.app.AdmissionViews.SettingsView;
import com.concept.admissions.app.AdmissionsException;
import com.concept.admissions.app.AdmissionsService;
import com.concept.user.CurrentUserService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** The admissions desk's JSON: enquiries, their history, admitting a child, and the line's settings. ADMIN only. */
@RestController
@RequestMapping("/api/admin/admissions")
@PreAuthorize("hasRole('ADMIN')")
public class AdmissionsApiController {

    private final AdmissionsService admissionsService;
    private final AdmissionSettingsService settingsService;
    private final CurrentUserService currentUserService;

    public AdmissionsApiController(AdmissionsService admissionsService, AdmissionSettingsService settingsService,
                                   CurrentUserService currentUserService) {
        this.admissionsService = admissionsService;
        this.settingsService = settingsService;
        this.currentUserService = currentUserService;
    }

    public record StatusBody(String status) {}
    public record NoteBody(String body) {}
    public record FollowUpBody(String date) {}
    public record AdmitBody(UUID classSectionId, String rollNumber, String firstName, String lastName) {}

    @GetMapping("/enquiries")
    public List<EnquiryView> list(Authentication auth) {
        return admissionsService.list(tenant(auth));
    }

    @PostMapping("/enquiries")
    public EnquiryView create(@RequestBody NewEnquiry body, Authentication auth) {
        return admissionsService.create(tenant(auth), year(auth), body, auth);
    }

    @GetMapping("/enquiries/{id}")
    public EnquiryDetailView detail(@PathVariable UUID id, Authentication auth) {
        return admissionsService.detail(tenant(auth), id);
    }

    @PostMapping("/enquiries/{id}/status")
    public EnquiryDetailView status(@PathVariable UUID id, @RequestBody StatusBody body, Authentication auth) {
        return admissionsService.changeStatus(tenant(auth), id, body.status(), auth);
    }

    @PostMapping("/enquiries/{id}/notes")
    public EnquiryDetailView note(@PathVariable UUID id, @RequestBody NoteBody body, Authentication auth) {
        return admissionsService.addNote(tenant(auth), id, body.body(), auth);
    }

    @PostMapping("/enquiries/{id}/follow-up")
    public EnquiryDetailView followUp(@PathVariable UUID id, @RequestBody FollowUpBody body, Authentication auth) {
        LocalDate date;
        try {
            date = body.date() == null || body.date().isBlank() ? null : LocalDate.parse(body.date());
        } catch (java.time.format.DateTimeParseException e) {
            throw new AdmissionsException(AdmissionsException.Kind.INVALID, "That date doesn't look right");
        }
        return admissionsService.setFollowUp(tenant(auth), id, date, auth);
    }

    @PostMapping("/enquiries/{id}/admit")
    public ConvertResult admit(@PathVariable UUID id, @RequestBody AdmitBody body, Authentication auth) {
        return admissionsService.admit(tenant(auth), year(auth), id, body.classSectionId(), body.rollNumber(),
                body.firstName(), body.lastName(), auth);
    }

    @GetMapping("/classes")
    public List<ClassOption> classes(Authentication auth) {
        return admissionsService.classOptions(tenant(auth));
    }

    @GetMapping("/settings")
    public SettingsView settings(Authentication auth) {
        return settingsService.settings(tenant(auth), year(auth));
    }

    @PostMapping("/settings")
    public SettingsView saveSettings(@RequestBody SettingsCommand body, Authentication auth) {
        return settingsService.update(tenant(auth), year(auth), body, auth);
    }

    @PostMapping("/settings/new-webhook-address")
    public SettingsView newWebhookAddress(Authentication auth) {
        return settingsService.newWebhookAddress(tenant(auth), year(auth), auth);
    }

    @ExceptionHandler(AdmissionsException.class)
    public ResponseEntity<Map<String, String>> refused(AdmissionsException e) {
        HttpStatus status = e.kind() == AdmissionsException.Kind.NOT_FOUND ? HttpStatus.NOT_FOUND : HttpStatus.BAD_REQUEST;
        return ResponseEntity.status(status).body(Map.of("error", e.getMessage()));
    }

    private UUID tenant(Authentication auth) {
        return currentUserService.getCurrentTenantId(auth).orElse(null);
    }

    private UUID year(Authentication auth) {
        return currentUserService.getCurrentAcademicYearId(auth).orElse(null);
    }
}
