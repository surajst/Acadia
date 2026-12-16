package com.concept.admissions.app;

import java.util.Map;

/**
 * What the calling service says about one finished call, in our words. Any
 * field may be null: a missed call has a number and nothing else.
 *
 * @param extracted the details the agent was asked to collect, keyed as the
 *                  agent was set up; {@link EnquiryFields} reads them tolerantly
 */
public record CallReport(String callId, String agentId, String fromNumber, String summary,
                         String recordingUrl, String outcome, Map<String, String> extracted) {

    public CallReport {
        extracted = extracted == null ? Map.of() : Map.copyOf(extracted);
    }

    /** This report's fields, with any this one lacks taken from {@code other}. */
    public CallReport orElse(CallReport other) {
        if (other == null) return this;
        java.util.Map<String, String> merged = new java.util.LinkedHashMap<>(other.extracted);
        merged.putAll(extracted);
        return new CallReport(first(callId, other.callId), first(agentId, other.agentId),
                first(fromNumber, other.fromNumber), first(summary, other.summary),
                first(recordingUrl, other.recordingUrl), first(outcome, other.outcome), merged);
    }

    private static String first(String a, String b) {
        return a != null && !a.isBlank() ? a : b;
    }
}
