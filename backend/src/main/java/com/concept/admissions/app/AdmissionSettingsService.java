package com.concept.admissions.app;

import com.concept.admissions.app.AdmissionViews.SettingsCommand;
import com.concept.admissions.app.AdmissionViews.SettingsView;
import com.concept.admissions.data.AdmissionClassSectionRepository;
import com.concept.admissions.data.AdmissionFeePlanRepository;
import com.concept.admissions.data.AdmissionSettings;
import com.concept.admissions.data.AdmissionSettingsRepository;
import com.concept.common.AuditLogService;
import com.concept.shared.data.ClassSection;
import com.concept.tenant.Tenant;
import com.concept.tenant.TenantRepository;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Base64;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * A school's admissions line: what the calling agent may say, and the two
 * addresses that connect the agent to ACADIA. The row is made the first time an
 * admin opens the page, so there is never a school without keys to show.
 */
@Service
public class AdmissionSettingsService {

    static final String INFO_PATH = "/api/public/admissions/%s/info";
    static final String WEBHOOK_PATH = "/api/public/admissions/calls/%s";

    private static final SecureRandom RANDOM = new SecureRandom();

    private final AdmissionSettingsRepository settingsRepository;
    private final AdmissionFeePlanRepository feePlanRepository;
    private final AdmissionClassSectionRepository classSectionRepository;
    private final TenantRepository tenantRepository;
    private final CallVerifier callVerifier;
    private final AuditLogService auditLogService;
    private final Clock clock;

    public AdmissionSettingsService(AdmissionSettingsRepository settingsRepository,
                                    AdmissionFeePlanRepository feePlanRepository,
                                    AdmissionClassSectionRepository classSectionRepository,
                                    TenantRepository tenantRepository,
                                    CallVerifier callVerifier,
                                    AuditLogService auditLogService,
                                    java.util.Optional<Clock> clock) {
        this.settingsRepository = settingsRepository;
        this.feePlanRepository = feePlanRepository;
        this.classSectionRepository = classSectionRepository;
        this.tenantRepository = tenantRepository;
        this.callVerifier = callVerifier;
        this.auditLogService = auditLogService;
        this.clock = clock.orElse(Clock.systemUTC());
    }

    @Transactional
    public SettingsView settings(UUID tenantId, UUID academicYearId) {
        return view(settingsFor(tenantId, academicYearId));
    }

    @Transactional
    public SettingsView update(UUID tenantId, UUID academicYearId, SettingsCommand cmd, Authentication auth) {
        AdmissionSettings s = settingsFor(tenantId, academicYearId);
        s.setAdmissionsOpen(cmd.admissionsOpen());
        s.setEligibility(EnquiryFields.clip(cmd.eligibility(), 2000));
        s.setImportantDates(EnquiryFields.clip(cmd.importantDates(), 2000));
        s.setFeeNotes(EnquiryFields.clip(cmd.feeNotes(), 2000));
        s.setContactDetails(EnquiryFields.clip(cmd.contactDetails(), 1000));
        s.setExtraInfo(EnquiryFields.clip(cmd.extraInfo(), 4000));
        s.setAgentId(EnquiryFields.clip(cmd.agentId(), 100));
        // Fee lines are read from this year's plans; saving follows the admin into a new year.
        if (academicYearId != null) s.setAcademicYearId(academicYearId);
        s.setUpdatedAt(Instant.now(clock));
        settingsRepository.save(s);
        auditLogService.log(auth, "ADMISSIONS_SETTINGS_UPDATED", "AdmissionSettings", s.getId(),
                "Updated what the admissions line tells parents");
        return view(s);
    }

    /** A new secret address for call reports. The old one stops working at once. */
    @Transactional
    public SettingsView newWebhookAddress(UUID tenantId, UUID academicYearId, Authentication auth) {
        AdmissionSettings s = settingsFor(tenantId, academicYearId);
        s.setWebhookToken(token());
        s.setUpdatedAt(Instant.now(clock));
        settingsRepository.save(s);
        auditLogService.log(auth, "ADMISSIONS_WEBHOOK_ROTATED", "AdmissionSettings", s.getId(),
                "Replaced the address calls are reported to");
        return view(s);
    }

    /** The page the calling agent reads, for the school whose public key this is. */
    @Transactional(readOnly = true)
    public String infoText(String publicKey) {
        AdmissionSettings s = settingsRepository.findByPublicKey(publicKey)
                .orElseThrow(() -> AdmissionsException.notFound("Admissions page"));
        UUID tenantId = s.getTenantId();
        String schoolName = tenantRepository.findById(tenantId).map(Tenant::getName).orElse(null);
        List<String> grades = classSectionRepository.findByTenantId(tenantId).stream()
                .map(ClassSection::getGradeName)
                .filter(Objects::nonNull)
                .map(String::trim)
                .filter(g -> !g.isEmpty())
                .distinct()
                .sorted(Comparator.comparing(AdmissionSettingsService::gradeOrder).thenComparing(Comparator.naturalOrder()))
                .toList();
        List<AdmissionInfoText.FeeLine> fees = feePlanRepository
                .findByTenantIdAndAcademicYearIdOrderByGradeLevelAsc(tenantId, s.getAcademicYearId()).stream()
                .filter(f -> f.getAnnualAmount() != null && f.getAnnualAmount().signum() > 0)
                .sorted(Comparator.comparing((com.concept.fees.data.FeePlan f) -> gradeOrder(f.getGradeLevel()))
                        .thenComparing(com.concept.fees.data.FeePlan::getGradeLevel))
                .map(f -> new AdmissionInfoText.FeeLine(f.getGradeLevel(), f.getAnnualAmount()))
                .toList();
        return AdmissionInfoText.build(new AdmissionInfoText.Input(schoolName, s.isAdmissionsOpen(), grades, fees,
                s.getEligibility(), s.getImportantDates(), s.getFeeNotes(), s.getContactDetails(), s.getExtraInfo(),
                LocalDate.now(clock)));
    }

    /** Numbered grades in number order, named ones (Nursery, LKG) first. */
    static int gradeOrder(String grade) {
        if (grade == null) return Integer.MAX_VALUE;
        String digits = grade.replaceAll("\\D", "");
        if (digits.isEmpty() || digits.length() > 3) return -1;
        return Integer.parseInt(digits);
    }

    AdmissionSettings settingsFor(UUID tenantId, UUID academicYearId) {
        if (tenantId == null) throw AdmissionsException.invalid("No school for this account");
        return settingsRepository.findByTenantId(tenantId).orElseGet(() -> {
            if (academicYearId == null) throw AdmissionsException.invalid("No academic year for this account");
            AdmissionSettings s = new AdmissionSettings();
            s.setId(UUID.randomUUID());
            s.setTenantId(tenantId);
            s.setAcademicYearId(academicYearId);
            s.setPublicKey(token());
            s.setWebhookToken(token());
            s.setAdmissionsOpen(true);
            s.setUpdatedAt(Instant.now(clock));
            return settingsRepository.save(s);
        });
    }

    private SettingsView view(AdmissionSettings s) {
        return new SettingsView(s.isAdmissionsOpen(), s.getEligibility(), s.getImportantDates(), s.getFeeNotes(),
                s.getContactDetails(), s.getExtraInfo(), s.getAgentId(),
                String.format(INFO_PATH, s.getPublicKey()), String.format(WEBHOOK_PATH, s.getWebhookToken()),
                callVerifier.isConfigured());
    }

    /** 24 random bytes, URL-safe: 32 characters nobody will guess. */
    static String token() {
        byte[] bytes = new byte[24];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
