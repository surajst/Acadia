package com.concept.family.data;

import com.concept.common.BaseTenantEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

/**
 * Something helpful a family child did without being asked, sent to a parent
 * for review. Status: SUBMITTED, then REWARDED or NOT_REWARDED.
 */
@Entity
@Table(name = "volunteer_tasks")
public class VolunteerTask extends BaseTenantEntity {

    @Id
    private UUID id;
    @Column(name = "student_id", nullable = false)
    private UUID studentId;
    @Column(nullable = false, length = 80)
    private String title;
    @Column(length = 500)
    private String note;
    @Column(length = 16)
    private String emoji;
    @Column(name = "photo_display_key", length = 300)
    private String photoDisplayKey;
    @Column(name = "photo_thumb_key", length = 300)
    private String photoThumbKey;
    @Column(nullable = false, length = 20)
    private String status;
    @Column(name = "xp_awarded")
    private Integer xpAwarded;
    @Column(name = "parent_comment", length = 200)
    private String parentComment;
    @Column(name = "reviewed_by_user_id")
    private UUID reviewedByUserId;
    /** The APPROVED parent quest written when it was rewarded; counts it towards levels. */
    @Column(name = "quest_id")
    private UUID questId;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
    @Column(name = "reviewed_at")
    private Instant reviewedAt;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getStudentId() { return studentId; }
    public void setStudentId(UUID studentId) { this.studentId = studentId; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public String getEmoji() { return emoji; }
    public void setEmoji(String emoji) { this.emoji = emoji; }
    public String getPhotoDisplayKey() { return photoDisplayKey; }
    public void setPhotoDisplayKey(String photoDisplayKey) { this.photoDisplayKey = photoDisplayKey; }
    public String getPhotoThumbKey() { return photoThumbKey; }
    public void setPhotoThumbKey(String photoThumbKey) { this.photoThumbKey = photoThumbKey; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Integer getXpAwarded() { return xpAwarded; }
    public void setXpAwarded(Integer xpAwarded) { this.xpAwarded = xpAwarded; }
    public String getParentComment() { return parentComment; }
    public void setParentComment(String parentComment) { this.parentComment = parentComment; }
    public UUID getReviewedByUserId() { return reviewedByUserId; }
    public void setReviewedByUserId(UUID reviewedByUserId) { this.reviewedByUserId = reviewedByUserId; }
    public UUID getQuestId() { return questId; }
    public void setQuestId(UUID questId) { this.questId = questId; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getReviewedAt() { return reviewedAt; }
    public void setReviewedAt(Instant reviewedAt) { this.reviewedAt = reviewedAt; }
}
