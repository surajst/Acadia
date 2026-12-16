package com.concept.tenup.data;

import com.concept.common.BaseTenantEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;
import java.util.UUID;

/** A TenUp chapter-check result for an ACADIA student (docs/integrations/acadia-tenup.md). */
@Entity
@Table(name = "tenup_results")
public class TenupResult extends BaseTenantEntity {

    @Id
    private UUID id;

    @Column(name = "student_id", nullable = false)
    private UUID studentId;

    @Column(name = "chapter_code", nullable = false, length = 16)
    private String chapterCode;

    @Column(name = "score", nullable = false)
    private int score;

    @Column(name = "max_score", nullable = false)
    private int maxScore;

    @Column(name = "event_id", nullable = false, unique = true, length = 64)
    private String eventId;

    @Column(name = "completed_at", nullable = false)
    private LocalDateTime completedAt;

    @Column(name = "received_at", nullable = false)
    private LocalDateTime receivedAt;

    public TenupResult() {}

    public TenupResult(UUID tenantId, UUID academicYearId, UUID studentId, String chapterCode, int score, int maxScore,
                       String eventId, LocalDateTime completedAt, LocalDateTime receivedAt) {
        this.id = UUID.randomUUID();
        setTenantId(tenantId);
        setAcademicYearId(academicYearId);
        this.studentId = studentId;
        this.chapterCode = chapterCode;
        this.score = score;
        this.maxScore = maxScore;
        this.eventId = eventId;
        this.completedAt = completedAt;
        this.receivedAt = receivedAt;
    }

    public UUID getId() { return id; }
    public UUID getStudentId() { return studentId; }
    public String getChapterCode() { return chapterCode; }
    public int getScore() { return score; }
    public int getMaxScore() { return maxScore; }
    public String getEventId() { return eventId; }
    public LocalDateTime getCompletedAt() { return completedAt; }
    public LocalDateTime getReceivedAt() { return receivedAt; }
}
