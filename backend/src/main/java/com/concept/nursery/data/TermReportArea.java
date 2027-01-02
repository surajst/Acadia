package com.concept.nursery.data;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.util.UUID;

/** One development area's line in a term report. */
@Entity
@Table(name = "nursery_term_report_area")
public class TermReportArea {

    @Id
    private UUID id;

    @Column(name = "report_id", nullable = false)
    private UUID reportId;

    @Column(name = "area", nullable = false, length = 32)
    private String area;

    @Column(name = "progress", length = 16)
    private String progress;

    @Column(name = "comment", length = 800)
    private String comment;

    protected TermReportArea() {
    }

    public TermReportArea(UUID reportId, String area, String progress, String comment) {
        this.id = UUID.randomUUID();
        this.reportId = reportId;
        this.area = area;
        this.progress = progress;
        this.comment = comment;
    }

    public UUID getReportId() { return reportId; }
    public String getArea() { return area; }
    public String getProgress() { return progress; }
    public String getComment() { return comment; }
}
