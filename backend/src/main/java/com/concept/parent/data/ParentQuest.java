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
@Table(name = "parent_quests")
public class ParentQuest extends BaseTenantEntity {
    @Id
    private UUID id;
    private String taskDescription;
    private Integer xpBounty;
    private String status;

    @jakarta.persistence.Column(name = "created_at")
    private java.time.Instant createdAt;

    /** When the parent approved it and the XP was paid; feeds the activity charts. */
    @jakarta.persistence.Column(name = "approved_at")
    private java.time.Instant approvedAt;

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
    public String getTaskDescription() { return taskDescription; }
    public void setTaskDescription(String taskDescription) { this.taskDescription = taskDescription; }
    public Integer getXpBounty() { return xpBounty; }
    public void setXpBounty(Integer xpBounty) { this.xpBounty = xpBounty; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Parent getParent() { return parent; }
    public void setParent(Parent parent) { this.parent = parent; }
    public Student getStudent() { return student; }
    public void setStudent(Student student) { this.student = student; }

    public java.time.Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(java.time.Instant createdAt) { this.createdAt = createdAt; }
    public java.time.Instant getApprovedAt() { return approvedAt; }
    public void setApprovedAt(java.time.Instant approvedAt) { this.approvedAt = approvedAt; }
}
