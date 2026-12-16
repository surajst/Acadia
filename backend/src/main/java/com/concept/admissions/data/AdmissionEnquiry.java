package com.concept.admissions.data;

import com.concept.common.BaseTenantEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** A parent asking about a place for their child. Statuses and sources are names from the app layer. */
@Entity
@Table(name = "admission_enquiries")
public class AdmissionEnquiry extends BaseTenantEntity {

    @Id
    private UUID id;

    @Column(nullable = false, length = 20)
    private String source;

    @Column(nullable = false, length = 20)
    private String status;

    @Column(name = "parent_name", length = 200)
    private String parentName;

    @Column(length = 40)
    private String phone;

    @Column(name = "child_name", length = 200)
    private String childName;

    @Column(name = "class_wanted", length = 100)
    private String classWanted;

    @Column(name = "current_school", length = 200)
    private String currentSchool;

    @Column(length = 2000)
    private String summary;

    @Column(name = "recording_url", length = 1000)
    private String recordingUrl;

    @Column(name = "external_call_id", length = 100)
    private String externalCallId;

    @Column(nullable = false)
    private boolean verified;

    @Column(name = "student_id")
    private UUID studentId;

    @Column(name = "next_follow_up")
    private LocalDate nextFollowUp;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getParentName() { return parentName; }
    public void setParentName(String parentName) { this.parentName = parentName; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getChildName() { return childName; }
    public void setChildName(String childName) { this.childName = childName; }
    public String getClassWanted() { return classWanted; }
    public void setClassWanted(String classWanted) { this.classWanted = classWanted; }
    public String getCurrentSchool() { return currentSchool; }
    public void setCurrentSchool(String currentSchool) { this.currentSchool = currentSchool; }
    public String getSummary() { return summary; }
    public void setSummary(String summary) { this.summary = summary; }
    public String getRecordingUrl() { return recordingUrl; }
    public void setRecordingUrl(String recordingUrl) { this.recordingUrl = recordingUrl; }
    public String getExternalCallId() { return externalCallId; }
    public void setExternalCallId(String externalCallId) { this.externalCallId = externalCallId; }
    public boolean isVerified() { return verified; }
    public void setVerified(boolean verified) { this.verified = verified; }
    public UUID getStudentId() { return studentId; }
    public void setStudentId(UUID studentId) { this.studentId = studentId; }
    public LocalDate getNextFollowUp() { return nextFollowUp; }
    public void setNextFollowUp(LocalDate nextFollowUp) { this.nextFollowUp = nextFollowUp; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
