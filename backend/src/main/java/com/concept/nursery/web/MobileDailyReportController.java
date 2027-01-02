package com.concept.nursery.web;

import com.concept.nursery.app.DailyReportService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.UUID;

/**
 * A parent reads their nursery child's day in the app. Only sent reports, and
 * only for the parent's own children: the service resolves the child from the
 * parent, whatever id is asked for.
 */
@RestController
public class MobileDailyReportController {

    private final DailyReportService reports;

    public MobileDailyReportController(DailyReportService reports) {
        this.reports = reports;
    }

    @GetMapping("/api/mobile/parent/daily-report")
    public DailyReportService.ParentView dailyReport(
            Authentication authentication,
            @RequestParam(value = "studentId", required = false) UUID studentId,
            @RequestParam(value = "date", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return reports.forParent(authentication, studentId, date);
    }
}
