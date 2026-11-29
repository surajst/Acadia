package com.concept.family.data;

import com.concept.common.BaseTenantEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDate;
import java.util.UUID;

/** A day a family child opened ACADIA. Consecutive days make the streak. */
@Entity
@Table(name = "student_activity_days")
public class StudentActivityDay extends BaseTenantEntity {

    @Id
    private UUID id;

    @Column(name = "student_id", nullable = false)
    private UUID studentId;

    /** "day" is a reserved word in H2, hence the column name. */
    @Column(name = "activity_day", nullable = false)
    private LocalDate day;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getStudentId() { return studentId; }
    public void setStudentId(UUID studentId) { this.studentId = studentId; }
    public LocalDate getDay() { return day; }
    public void setDay(LocalDate day) { this.day = day; }
}
