package com.concept.nursery.data;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;

/** One nursery child's day. Parents see it only once {@code sentAt} is set. */
@Entity
@Table(name = "nursery_daily_report")
public class DailyReport {

    @Id
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    @Column(name = "student_id", nullable = false)
    private UUID studentId;

    @Column(name = "report_date", nullable = false)
    private LocalDate reportDate;

    @Column(name = "mood", length = 16)
    private String mood;

    @Column(name = "morning_snack", length = 16)
    private String morningSnack;

    @Column(name = "lunch", length = 16)
    private String lunch;

    @Column(name = "afternoon_snack", length = 16)
    private String afternoonSnack;

    @Column(name = "nap_from")
    private LocalTime napFrom;

    @Column(name = "nap_to")
    private LocalTime napTo;

    @Column(name = "no_nap", nullable = false)
    private boolean noNap;

    @Column(name = "toilet_visits")
    private Integer toiletVisits;

    @Column(name = "requests", length = 200)
    private String requests;

    @Column(name = "note", length = 500)
    private String note;

    @Column(name = "sent_at")
    private Instant sentAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "updated_by")
    private UUID updatedBy;

    protected DailyReport() {
    }

    public DailyReport(UUID tenantId, UUID studentId, LocalDate reportDate) {
        this.id = UUID.randomUUID();
        this.tenantId = tenantId;
        this.studentId = studentId;
        this.reportDate = reportDate;
    }

    public void write(String mood, String morningSnack, String lunch, String afternoonSnack, boolean noNap,
                      LocalTime napFrom, LocalTime napTo, Integer toiletVisits, String requests, String note,
                      Instant now, UUID by) {
        this.mood = mood;
        this.morningSnack = morningSnack;
        this.lunch = lunch;
        this.afternoonSnack = afternoonSnack;
        this.noNap = noNap;
        this.napFrom = napFrom;
        this.napTo = napTo;
        this.toiletVisits = toiletVisits;
        this.requests = requests;
        this.note = note;
        this.updatedAt = now;
        this.updatedBy = by;
    }

    public void markSent(Instant now) {
        this.sentAt = now;
    }

    public UUID getId() { return id; }
    public UUID getTenantId() { return tenantId; }
    public UUID getStudentId() { return studentId; }
    public LocalDate getReportDate() { return reportDate; }
    public String getMood() { return mood; }
    public String getMorningSnack() { return morningSnack; }
    public String getLunch() { return lunch; }
    public String getAfternoonSnack() { return afternoonSnack; }
    public LocalTime getNapFrom() { return napFrom; }
    public LocalTime getNapTo() { return napTo; }
    public boolean isNoNap() { return noNap; }
    public Integer getToiletVisits() { return toiletVisits; }
    public String getRequests() { return requests; }
    public String getNote() { return note; }
    public Instant getSentAt() { return sentAt; }
}
