package com.concept.admissions.data;

import com.concept.common.BaseTenantEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

/**
 * A school's admissions line: what the calling agent may tell parents, and the
 * keys that connect it. One per school; academic_year_id is the year it was set up.
 */
@Entity
@Table(name = "admission_settings")
public class AdmissionSettings extends BaseTenantEntity {

    @Id
    private UUID id;

    @Column(name = "public_key", nullable = false, length = 64)
    private String publicKey;

    @Column(name = "webhook_token", nullable = false, length = 64)
    private String webhookToken;

    @Column(name = "agent_id", length = 100)
    private String agentId;

    @Column(name = "admissions_open", nullable = false)
    private boolean admissionsOpen = true;

    @Column(length = 2000)
    private String eligibility;

    @Column(name = "important_dates", length = 2000)
    private String importantDates;

    @Column(name = "fee_notes", length = 2000)
    private String feeNotes;

    @Column(name = "contact_details", length = 1000)
    private String contactDetails;

    @Column(name = "extra_info", length = 4000)
    private String extraInfo;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getPublicKey() { return publicKey; }
    public void setPublicKey(String publicKey) { this.publicKey = publicKey; }
    public String getWebhookToken() { return webhookToken; }
    public void setWebhookToken(String webhookToken) { this.webhookToken = webhookToken; }
    public String getAgentId() { return agentId; }
    public void setAgentId(String agentId) { this.agentId = agentId; }
    public boolean isAdmissionsOpen() { return admissionsOpen; }
    public void setAdmissionsOpen(boolean admissionsOpen) { this.admissionsOpen = admissionsOpen; }
    public String getEligibility() { return eligibility; }
    public void setEligibility(String eligibility) { this.eligibility = eligibility; }
    public String getImportantDates() { return importantDates; }
    public void setImportantDates(String importantDates) { this.importantDates = importantDates; }
    public String getFeeNotes() { return feeNotes; }
    public void setFeeNotes(String feeNotes) { this.feeNotes = feeNotes; }
    public String getContactDetails() { return contactDetails; }
    public void setContactDetails(String contactDetails) { this.contactDetails = contactDetails; }
    public String getExtraInfo() { return extraInfo; }
    public void setExtraInfo(String extraInfo) { this.extraInfo = extraInfo; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
