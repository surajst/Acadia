package com.concept.family.data;

import com.concept.common.BaseTenantEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Something a family child does every day: for {@code targetDays} days, or
 * with no end when that is null. Status: ACTIVE, then COMPLETED (all days
 * done) or STOPPED (the parent ended it).
 */
@Entity
@Table(name = "daily_quests")
public class DailyQuest extends BaseTenantEntity {

    @Id
    private UUID id;
    @Column(name = "student_id", nullable = false)
    private UUID studentId;
    @Column(nullable = false, length = 80)
    private String title;
    @Column(length = 16)
    private String emoji;
    @Column(name = "xp_per_day", nullable = false)
    private int xpPerDay;
    /** How many approved days finish it; null for a quest with no end. */
    @Column(name = "target_days")
    private Integer targetDays;
    /** Paid when it is finished, or at each milestone of a quest with no end. */
    @Column(name = "bonus_xp", nullable = false)
    private int bonusXp;
    /** When true, more misses in a calendar week than allowed starts the count again. */
    @Column(name = "restart_on_miss", nullable = false)
    private boolean restartOnMiss;
    @Column(name = "allowed_misses_per_week", nullable = false)
    private int allowedMissesPerWeek;
    @Column(nullable = false, length = 20)
    private String status;
    @Column(name = "started_on", nullable = false)
    private LocalDate startedOn;
    /** The highest milestone (7, 30, 100 days) already paid on a quest with no end. */
    @Column(name = "milestone_paid", nullable = false)
    private int milestonePaid;
    @Column(name = "created_by_user_id")
    private UUID createdByUserId;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
    @Column(name = "finished_at")
    private Instant finishedAt;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getStudentId() { return studentId; }
    public void setStudentId(UUID studentId) { this.studentId = studentId; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getEmoji() { return emoji; }
    public void setEmoji(String emoji) { this.emoji = emoji; }
    public int getXpPerDay() { return xpPerDay; }
    public void setXpPerDay(int xpPerDay) { this.xpPerDay = xpPerDay; }
    public Integer getTargetDays() { return targetDays; }
    public void setTargetDays(Integer targetDays) { this.targetDays = targetDays; }
    public int getBonusXp() { return bonusXp; }
    public void setBonusXp(int bonusXp) { this.bonusXp = bonusXp; }
    public boolean isRestartOnMiss() { return restartOnMiss; }
    public void setRestartOnMiss(boolean restartOnMiss) { this.restartOnMiss = restartOnMiss; }
    public int getAllowedMissesPerWeek() { return allowedMissesPerWeek; }
    public void setAllowedMissesPerWeek(int allowedMissesPerWeek) { this.allowedMissesPerWeek = allowedMissesPerWeek; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public LocalDate getStartedOn() { return startedOn; }
    public void setStartedOn(LocalDate startedOn) { this.startedOn = startedOn; }
    public int getMilestonePaid() { return milestonePaid; }
    public void setMilestonePaid(int milestonePaid) { this.milestonePaid = milestonePaid; }
    public UUID getCreatedByUserId() { return createdByUserId; }
    public void setCreatedByUserId(UUID createdByUserId) { this.createdByUserId = createdByUserId; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getFinishedAt() { return finishedAt; }
    public void setFinishedAt(Instant finishedAt) { this.finishedAt = finishedAt; }
}
