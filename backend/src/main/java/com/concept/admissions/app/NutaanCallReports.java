package com.concept.admissions.app;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Reads Nutaan's call JSON -- the post-call webhook body and the
 * {@code GET /voice/calls/:id} object -- into a {@link CallReport}.
 *
 * <p>Nutaan sends both camelCase and snake_case keys and documents both, so
 * every field is looked up under either spelling. A body may also wrap the call
 * in {@code data} or {@code call}. Anything unexpected reads as null rather than
 * failing: a missed enquiry costs the school a family, a missing summary does not.
 */
public final class NutaanCallReports {

    private NutaanCallReports() {}

    /** True for the inbound-SMS events Nutaan sends to the same webhook. */
    public static boolean isSms(JsonNode body) {
        return body != null && text(body, "type") != null && text(body, "type").startsWith("sms");
    }

    public static CallReport parse(JsonNode body) {
        if (body == null || !body.isObject()) {
            return new CallReport(null, null, null, null, null, null, Map.of());
        }
        JsonNode call = body;
        for (String wrapper : new String[] {"data", "call"}) {
            JsonNode inner = body.get(wrapper);
            if (inner != null && inner.isObject() && text(inner, "callId", "call_id", "id") != null) {
                call = inner;
                break;
            }
        }
        JsonNode analysis = node(call, "analysis");
        String summary = text(analysis, "summary");
        if (summary == null) summary = text(call, "summary");

        Map<String, String> extracted = new LinkedHashMap<>();
        collect(node(analysis, "extractedData", "extracted_data"), extracted);
        collect(node(call, "extractedData", "extracted_data"), extracted);
        collect(node(call, "variables"), extracted);

        return new CallReport(
                text(call, "callId", "call_id", "id"),
                text(call, "agentId", "agent_id"),
                text(call, "fromNumber", "from_number", "from"),
                summary,
                text(call, "recordingUrl", "recording_url"),
                text(call, "outcome"),
                extracted);
    }

    private static void collect(JsonNode object, Map<String, String> into) {
        if (object == null || !object.isObject()) return;
        Iterator<Map.Entry<String, JsonNode>> fields = object.fields();
        while (fields.hasNext()) {
            Map.Entry<String, JsonNode> f = fields.next();
            JsonNode v = f.getValue();
            if (v == null || v.isNull() || v.isContainerNode()) continue;
            String s = v.asText().trim();
            if (!s.isEmpty()) into.putIfAbsent(f.getKey(), s);
        }
    }

    private static JsonNode node(JsonNode parent, String... names) {
        if (parent == null) return null;
        for (String n : names) {
            JsonNode v = parent.get(n);
            if (v != null && !v.isNull()) return v;
        }
        return null;
    }

    private static String text(JsonNode parent, String... names) {
        JsonNode v = node(parent, names);
        if (v == null || v.isContainerNode()) return null;
        String s = v.asText().trim();
        return s.isEmpty() ? null : s;
    }
}
