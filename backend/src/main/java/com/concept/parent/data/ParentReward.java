package com.concept.parent.data;
import com.concept.shared.data.Parent;
import com.concept.shared.data.Student;

import com.concept.common.BaseTenantEntity;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.UUID;

@Entity
@Table(name = "parent_rewards")
public class ParentReward extends BaseTenantEntity {
    @Id
    private UUID id;
    private String rewardTitle;
    private Integer xpCost;
    private String status;

    /** A picture for the store tile; a single emoji. Null on rewards from before the store. */
    @jakarta.persistence.Column(length = 16)
    private String emoji;

    /** Stays in the store after a purchase (each purchase is its own row). */
    @jakarta.persistence.Column(nullable = false)
    private boolean repeatable = false;

    /** A child's wish, priced by the parent before it is buyable. */
    @jakarta.persistence.Column(name = "requested_by_child", nullable = false)
    private boolean requestedByChild = false;

    @jakarta.persistence.Column(name = "created_at")
    private java.time.Instant createdAt;

    @ManyToOne
    @JoinColumn(name = "parent_id")
    @com.fasterxml.jackson.annotation.JsonIgnore
    private Parent parent;

    @ManyToOne
    @JoinColumn(name = "student_id", nullable = false)
    @com.fasterxml.jackson.annotation.JsonIgnore
    private Student student;
    
    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getRewardTitle() { return rewardTitle; }
    public void setRewardTitle(String rewardTitle) { this.rewardTitle = rewardTitle; }
    public Integer getXpCost() { return xpCost; }
    public void setXpCost(Integer xpCost) { this.xpCost = xpCost; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Parent getParent() { return parent; }
    public void setParent(Parent parent) { this.parent = parent; }
    public Student getStudent() { return student; }
    public void setStudent(Student student) { this.student = student; }

    public String getEmoji() { return emoji; }
    public void setEmoji(String emoji) { this.emoji = emoji; }
    public boolean isRepeatable() { return repeatable; }
    public void setRepeatable(boolean repeatable) { this.repeatable = repeatable; }
    public boolean isRequestedByChild() { return requestedByChild; }
    public void setRequestedByChild(boolean requestedByChild) { this.requestedByChild = requestedByChild; }
    public java.time.Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(java.time.Instant createdAt) { this.createdAt = createdAt; }
}
