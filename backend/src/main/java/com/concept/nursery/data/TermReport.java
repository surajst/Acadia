package com.concept.nursery.data;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** A nursery child's termly progress report. Parents see it once {@code publishedAt} is set. */
@Entity
@Table(name = "nursery_term_report")
public class TermReport {

    @Id
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    @Column(name = "student_id", nullable = false)
    private UUID studentId;

    @Column(name = "title", nullable = false, length = 60)
    private String title;

    @Column(name = "period_from", nullable = false)
    private LocalDate periodFrom;

    @Column(name = "period_to", nullable = false)
    private LocalDate periodTo;

    @Column(name = "overall_comment", length = 1500)
    private String overallComment;

    @Column(name = "published_at")
    private Instant publishedAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "updated_by")
    private UUID updatedBy;

    protected TermReport() {
    }

    public TermReport(UUID tenantId, UUID studentId, String title, LocalDate periodFrom, LocalDate periodTo,
                      Instant now, UUID by) {
        this.id = UUID.randomUUID();
        this.tenantId = tenantId;
        this.studentId = studentId;
        this.title = title;
        this.periodFrom = periodFrom;
        this.periodTo = periodTo;
        this.updatedAt = now;
        this.updatedBy = by;
    }

    public void write(String overallComment, Instant now, UUID by) {
        this.overallComment = overallComment;
        this.updatedAt = now;
        this.updatedBy = by;
    }

    public void publish(Instant now) {
        this.publishedAt = now;
    }

    public UUID getId() { return id; }
    public UUID getTenantId() { return tenantId; }
    public UUID getStudentId() { return studentId; }
    public String getTitle() { return title; }
    public LocalDate getPeriodFrom() { return periodFrom; }
    public LocalDate getPeriodTo() { return periodTo; }
    public String getOverallComment() { return overallComment; }
    public Instant getPublishedAt() { return publishedAt; }
}
