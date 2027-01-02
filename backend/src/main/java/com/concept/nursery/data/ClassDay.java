package com.concept.nursery.data;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** What one nursery class did on one day, shown on every child's report. */
@Entity
@Table(name = "nursery_class_day")
public class ClassDay {

    @Id
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    @Column(name = "class_section_id", nullable = false)
    private UUID classSectionId;

    @Column(name = "report_date", nullable = false)
    private LocalDate reportDate;

    @Column(name = "activities", length = 1000)
    private String activities;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "updated_by")
    private UUID updatedBy;

    protected ClassDay() {
    }

    public ClassDay(UUID tenantId, UUID classSectionId, LocalDate reportDate) {
        this.id = UUID.randomUUID();
        this.tenantId = tenantId;
        this.classSectionId = classSectionId;
        this.reportDate = reportDate;
    }

    public void write(String activities, Instant now, UUID by) {
        this.activities = activities;
        this.updatedAt = now;
        this.updatedBy = by;
    }

    public String getActivities() { return activities; }
}
