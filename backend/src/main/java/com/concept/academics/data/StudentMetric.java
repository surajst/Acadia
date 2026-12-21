package com.concept.academics.data;

import com.concept.common.BaseTenantEntity;
import com.concept.shared.data.Student;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import java.util.UUID;

@Entity
@Table(name = "student_metrics")
public class StudentMetric extends BaseTenantEntity {
    @Id
    private UUID id;
    private Integer schoolXp;
    private Integer parentXp;
    private Integer activeStreak;
    /**
     * School points ever earned. {@link #schoolXp} is the balance left to
     * spend; this one is never reduced, and the Scholar Level counts it.
     */
    private Integer schoolXpEarned = 0;

    @OneToOne
    @JoinColumn(name = "student_id", nullable = false)
    private Student student;
    
    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public Integer getSchoolXp() { return schoolXp; }
    public void setSchoolXp(Integer schoolXp) { this.schoolXp = schoolXp; }
    public Integer getSchoolXpEarned() { return schoolXpEarned; }
    public void setSchoolXpEarned(Integer schoolXpEarned) { this.schoolXpEarned = schoolXpEarned; }

    /**
     * Award school points: they go on the spendable balance and on the earned
     * total. Every award goes through here, so the two can't drift; spending
     * changes only the balance (setSchoolXp).
     */
    public void earnSchoolXp(int points) {
        if (points <= 0) {
            return;
        }
        schoolXp = (schoolXp == null ? 0 : schoolXp) + points;
        schoolXpEarned = (schoolXpEarned == null ? 0 : schoolXpEarned) + points;
    }

    public Integer getParentXp() { return parentXp; }
    public void setParentXp(Integer parentXp) { this.parentXp = parentXp; }
    public Integer getActiveStreak() { return activeStreak; }
    public void setActiveStreak(Integer activeStreak) { this.activeStreak = activeStreak; }
    public Student getStudent() { return student; }
    public void setStudent(Student student) { this.student = student; }
}
