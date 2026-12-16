package com.concept.admissions.app;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** What the admissions use cases hand to the web layer. No entities cross. */
public final class AdmissionViews {

    private AdmissionViews() {}

    public record EnquiryView(UUID id, String source, String sourceLabel, String status, String statusLabel,
                              boolean open, String parentName, String phone, String childName, String classWanted,
                              String currentSchool, String summary, String recordingUrl, boolean verified,
                              UUID studentId, LocalDate nextFollowUp, Instant createdAt, Instant updatedAt) {}

    public record NoteView(UUID id, String body, String author, Instant createdAt) {}

    public record EnquiryDetailView(EnquiryView enquiry, List<NoteView> notes) {}

    public record ClassOption(UUID id, String label) {}

    public record ConvertResult(UUID studentId, String credentials) {}

    /**
     * The school's admissions line as the admin sees it. The two paths are
     * relative; the page prefixes its own origin.
     */
    public record SettingsView(boolean admissionsOpen, String eligibility, String importantDates, String feeNotes,
                               String contactDetails, String extraInfo, String agentId,
                               String infoPath, String webhookPath, boolean callChecking) {}

    public record SettingsCommand(boolean admissionsOpen, String eligibility, String importantDates, String feeNotes,
                                  String contactDetails, String extraInfo, String agentId) {}

    public record NewEnquiry(String source, String parentName, String phone, String childName,
                             String classWanted, String currentSchool, String note) {}

    public enum CaptureOutcome { CREATED, ALREADY_FILED, IGNORED }

    public record CaptureResult(CaptureOutcome outcome, UUID enquiryId) {}
}
