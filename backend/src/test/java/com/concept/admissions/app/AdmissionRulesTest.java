package com.concept.admissions.app;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The admissions rules that need no database: statuses, reading Nutaan's JSON, and the agent's page. */
class AdmissionRulesTest {

    private final ObjectMapper json = new ObjectMapper();

    @Test
    void anOpenEnquiryMayMoveAnywhereButAdmittedIsFinal() {
        assertTrue(EnquiryStatus.NEW.canMoveTo(EnquiryStatus.APPLIED), "a walk-in can apply the same day");
        assertTrue(EnquiryStatus.NOT_JOINING.canMoveTo(EnquiryStatus.CONTACTED), "families change their minds");
        assertFalse(EnquiryStatus.ADMITTED.canMoveTo(EnquiryStatus.NEW));
        assertFalse(EnquiryStatus.NEW.canMoveTo(EnquiryStatus.NEW));
        assertFalse(EnquiryStatus.NEW.canMoveTo(null));
        assertNull(EnquiryStatus.parse("ENROLLED"));
        assertEquals(EnquiryStatus.VISIT_BOOKED, EnquiryStatus.parse(" visit_booked "));
    }

    @Test
    void aWebhookBodyReadsInEitherSpelling() throws Exception {
        CallReport camel = NutaanCallReports.parse(json.readTree("""
                {"callId":"c-1","agentId":"ag-9","fromNumber":"+919876543210","recordingUrl":"https://r/1.wav",
                 "outcome":"completed","analysis":{"summary":"Asked about Grade 3 fees",
                 "extractedData":{"parent_name":"Ramesh Sharma","Child Name":"Arjun","class":"Grade 3","age":7}}}"""));
        assertEquals("c-1", camel.callId());
        assertEquals("ag-9", camel.agentId());
        assertEquals("Asked about Grade 3 fees", camel.summary());
        assertEquals("7", camel.extracted().get("age"), "numbers arrive as text");

        CallReport snake = NutaanCallReports.parse(json.readTree("""
                {"data":{"call_id":"c-2","from_number":"9876500000","analysis":{"extracted_data":{"guardianName":"Lata"}}}}"""));
        assertEquals("c-2", snake.callId());
        assertEquals("9876500000", snake.fromNumber());
        assertEquals("Lata", snake.extracted().get("guardianName"));

        assertTrue(NutaanCallReports.isSms(json.readTree("{\"type\":\"sms.received\",\"from\":\"x\"}")));
        assertNull(NutaanCallReports.parse(json.readTree("[]")).callId(), "nonsense reads as empty, not an error");
    }

    @Test
    void theEnquiryDetailsAreFoundWhateverTheAgentCalledThem() {
        CallReport r = new CallReport("c", null, "+919800000001", null, null, null,
                Map.of("Parent Name", " Ramesh Sharma ", "student-name", "Arjun", "Class Applying For", "Grade 3",
                        "previous_school", "Little Stars"));
        EnquiryFields f = EnquiryFields.from(r);
        assertEquals("Ramesh Sharma", f.parentName());
        assertEquals("Arjun", f.childName());
        assertEquals("Grade 3", f.classWanted());
        assertEquals("Little Stars", f.currentSchool());
        assertEquals("+919800000001", f.phone(), "the caller's number when none was asked for");

        EnquiryFields missed = EnquiryFields.from(new CallReport("c", null, "+919800000002", null, null, "no_response", Map.of()));
        assertNull(missed.parentName());
        assertEquals("+919800000002", missed.phone(), "a hang-up still leaves a number to ring back");
    }

    @Test
    void theServicesOwnRecordWinsAndThePostedBodyOnlyFillsGaps() {
        CallReport known = new CallReport("c", "ag", "+91111", null, null, "completed", Map.of("class", "Grade 1"));
        CallReport posted = new CallReport("c", "forged", "+92222", "summary", "https://r", null, Map.of("class", "Grade 9", "parent_name", "P"));
        CallReport merged = known.orElse(posted);
        assertEquals("ag", merged.agentId());
        assertEquals("+91111", merged.fromNumber());
        assertEquals("summary", merged.summary());
        assertEquals("Grade 1", merged.extracted().get("class"));
        assertEquals("P", merged.extracted().get("parent_name"));
    }

    @Test
    void theAgentsPageStatesFeesFromThePlansAndSaysWhatToDoWhenUnsure() {
        String page = AdmissionInfoText.build(new AdmissionInfoText.Input("Sunrise Public School", true,
                List.of("Nursery", "Grade 1", "Grade 2"),
                List.of(new AdmissionInfoText.FeeLine("Grade 1", new BigDecimal("85000.00"))),
                "Grade 1: 6 years by 1 June", null, "Admission fee Rs 10,000 once", null, null,
                LocalDate.of(2026, 12, 16)));
        assertTrue(page.contains("Admissions information for Sunrise Public School"));
        assertTrue(page.contains("Answer only from this page"));
        assertTrue(page.contains("Classes at this school: Nursery, Grade 1, Grade 2."));
        assertTrue(page.contains("Grade 1: Rs 85,000 per year"), page);
        assertTrue(page.contains("ELIGIBILITY\nGrade 1: 6 years by 1 June"));
        assertFalse(page.contains("IMPORTANT DATES"), "an empty section is left out, not shown blank");

        String closed = AdmissionInfoText.build(new AdmissionInfoText.Input(null, false, List.of(), List.of(),
                null, null, null, null, null, LocalDate.of(2026, 12, 16)));
        assertTrue(closed.contains("Admissions are currently closed"));
    }

    @Test
    void gradesSortByNumberWithNamedOnesFirst() {
        List<String> sorted = java.util.stream.Stream.of("Grade 10", "Grade 2", "LKG", "Grade 1")
                .sorted(java.util.Comparator.comparing(AdmissionSettingsService::gradeOrder)
                        .thenComparing(java.util.Comparator.naturalOrder()))
                .toList();
        assertEquals(List.of("LKG", "Grade 1", "Grade 2", "Grade 10"), sorted);
    }

    @Test
    void onlyHttpsRecordingsAreKeptAndNamesSplitForTheGuardian() {
        assertEquals("https://x/1.wav", AdmissionCaptureService.httpsOnly(" https://x/1.wav "));
        assertNull(AdmissionCaptureService.httpsOnly("javascript:alert(1)"));
        assertEquals(List.of("Ramesh", "Kumar Sharma"), List.of(AdmissionsService.splitName("  Ramesh  Kumar Sharma ")));
        assertEquals(List.of("Lata", ""), List.of(AdmissionsService.splitName("Lata")));
        assertEquals(32, AdmissionSettingsService.token().length());
    }
}
