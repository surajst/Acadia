package com.concept.admissions.app;

import com.concept.admissions.app.AdmissionViews.CaptureOutcome;
import com.concept.admissions.app.AdmissionViews.CaptureResult;
import com.concept.admissions.data.AdmissionEnquiry;
import com.concept.admissions.data.AdmissionEnquiryRepository;
import com.concept.admissions.data.AdmissionSettings;
import com.concept.admissions.data.AdmissionSettingsRepository;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/**
 * Files an enquiry from a finished call the school's agent took.
 *
 * <p>The secret address says which school. When ACADIA has a Nutaan API key the
 * call is then looked up with Nutaan itself, and the enquiry is built from that
 * record -- the posted body only fills gaps -- so a forged report cannot file
 * anything. It must also be the school's own agent. Without a key the body is
 * taken as sent and the enquiry is marked unverified on screen.
 *
 * <p>Every call becomes an enquiry, including one where the caller hung up
 * before giving a name: the number is enough to ring back, and a missed family
 * is the failure this feature exists to prevent. A report delivered twice files
 * once.
 */
@Service
public class AdmissionCaptureService {

    private static final Logger log = LoggerFactory.getLogger(AdmissionCaptureService.class);

    private final AdmissionSettingsRepository settingsRepository;
    private final AdmissionEnquiryRepository enquiryRepository;
    private final CallVerifier callVerifier;
    private final Clock clock;

    public AdmissionCaptureService(AdmissionSettingsRepository settingsRepository,
                                   AdmissionEnquiryRepository enquiryRepository,
                                   CallVerifier callVerifier,
                                   Optional<Clock> clock) {
        this.settingsRepository = settingsRepository;
        this.enquiryRepository = enquiryRepository;
        this.callVerifier = callVerifier;
        this.clock = clock.orElse(Clock.systemUTC());
    }

    @Transactional
    public CaptureResult captureCall(String webhookToken, JsonNode body) {
        AdmissionSettings settings = settingsRepository.findByWebhookToken(webhookToken)
                .orElseThrow(() -> AdmissionsException.notFound("Admissions line"));
        if (NutaanCallReports.isSms(body)) {
            return new CaptureResult(CaptureOutcome.IGNORED, null);
        }
        CallReport posted = NutaanCallReports.parse(body);
        if (posted.callId() == null) {
            throw AdmissionsException.invalid("The report has no call id");
        }

        CallReport report;
        boolean verified;
        if (callVerifier.isConfigured()) {
            CallReport known;
            try {
                known = callVerifier.lookUp(posted.callId()).orElseThrow(() -> new AdmissionsException(
                        AdmissionsException.Kind.REJECTED, "No such call"));
            } catch (CallVerifier.CallVerifierUnavailable e) {
                log.warn("Admissions: couldn't check call {} with Nutaan: {}", posted.callId(), e.getMessage());
                throw new AdmissionsException(AdmissionsException.Kind.UNAVAILABLE, "Couldn't check the call, try again");
            }
            report = known.orElse(posted);
            verified = true;
        } else {
            report = posted;
            verified = false;
        }
        String agent = settings.getAgentId();
        if (agent != null && !agent.isBlank() && report.agentId() != null && !agent.equals(report.agentId())) {
            throw new AdmissionsException(AdmissionsException.Kind.REJECTED, "That call was not taken by this school's agent");
        }

        UUID tenantId = settings.getTenantId();
        Optional<AdmissionEnquiry> existing = enquiryRepository.findByTenantIdAndExternalCallId(tenantId, report.callId());
        if (existing.isPresent()) {
            return new CaptureResult(CaptureOutcome.ALREADY_FILED, existing.get().getId());
        }

        EnquiryFields fields = EnquiryFields.from(report);
        Instant now = Instant.now(clock);
        AdmissionEnquiry e = new AdmissionEnquiry();
        e.setId(UUID.randomUUID());
        e.setTenantId(tenantId);
        e.setAcademicYearId(settings.getAcademicYearId());
        e.setSource(EnquirySource.PHONE_AGENT.name());
        e.setStatus(EnquiryStatus.NEW.name());
        e.setParentName(fields.parentName());
        e.setPhone(fields.phone());
        e.setChildName(fields.childName());
        e.setClassWanted(fields.classWanted());
        e.setCurrentSchool(fields.currentSchool());
        e.setSummary(EnquiryFields.clip(report.summary(), 2000));
        e.setRecordingUrl(httpsOnly(report.recordingUrl()));
        e.setExternalCallId(EnquiryFields.clip(report.callId(), 100));
        e.setVerified(verified);
        e.setCreatedAt(now);
        e.setUpdatedAt(now);
        enquiryRepository.save(e);
        return new CaptureResult(CaptureOutcome.CREATED, e.getId());
    }

    /** The recording is shown as a link; only a plain https address is kept, never a javascript: one. */
    static String httpsOnly(String url) {
        String u = EnquiryFields.clip(url, 1000);
        return u != null && u.toLowerCase(java.util.Locale.ROOT).startsWith("https://") ? u : null;
    }
}
