package com.concept.demoschool.data;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Writes past attendance for the demo school in one batch. The attendance use
 * case marks today's register only, and a demo needs a month of history for the
 * percentages and the parent's log to mean anything.
 */
@Component
public class DemoAttendanceWriter {

    public record Mark(UUID studentId, UUID classSectionId, LocalDate date, String status) {}

    private final JdbcTemplate jdbc;

    public DemoAttendanceWriter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public int write(UUID tenantId, UUID academicYearId, List<Mark> marks) {
        List<Object[]> rows = marks.stream().map(m -> new Object[]{
                UUID.randomUUID(), tenantId, academicYearId, m.classSectionId(), m.studentId(),
                java.sql.Date.valueOf(m.date()), m.status(), null}).toList();
        jdbc.batchUpdate("INSERT INTO attendance (id, tenant_id, academic_year_id, class_section_id, student_id, "
                + "attendance_date, status, remarks) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", rows);
        return rows.size();
    }
}
