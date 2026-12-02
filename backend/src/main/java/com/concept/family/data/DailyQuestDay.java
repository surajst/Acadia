package com.concept.family.data;

import com.concept.common.BaseTenantEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** One day's tick on a daily quest. Status: SUBMITTED, then APPROVED or REJECTED. */
@Entity
@Table(name = "daily_quest_days")
public class DailyQuestDay extends BaseTenantEntity {

    @Id
    private UUID id;
    @Column(name = "daily_quest_id", nullable = false)
    private UUID dailyQuestId;
    @Column(name = "student_id", nullable = false)
    private UUID studentId;
    @Column(name = "quest_day", nullable = false)
    private LocalDate questDay;
    @Column(nullable = false, length = 20)
    private String status;
    /** The APPROVED parent quest written when the day was approved; counts it towards levels. */
    @Column(name = "quest_id")
    private UUID questId;
    @Column(name = "submitted_at", nullable = false)
    private Instant submittedAt;
    @Column(name = "reviewed_at")
    private Instant reviewedAt;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getDailyQuestId() { return dailyQuestId; }
    public void setDailyQuestId(UUID dailyQuestId) { this.dailyQuestId = dailyQuestId; }
    public UUID getStudentId() { return studentId; }
    public void setStudentId(UUID studentId) { this.studentId = studentId; }
    public LocalDate getQuestDay() { return questDay; }
    public void setQuestDay(LocalDate questDay) { this.questDay = questDay; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public UUID getQuestId() { return questId; }
    public void setQuestId(UUID questId) { this.questId = questId; }
    public Instant getSubmittedAt() { return submittedAt; }
    public void setSubmittedAt(Instant submittedAt) { this.submittedAt = submittedAt; }
    public Instant getReviewedAt() { return reviewedAt; }
    public void setReviewedAt(Instant reviewedAt) { this.reviewedAt = reviewedAt; }
}
