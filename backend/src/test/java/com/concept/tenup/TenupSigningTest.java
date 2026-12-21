package com.concept.tenup;

import com.concept.tenup.app.TenupSigning;
import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The two signatures of the TenUp contract. TenUp's tests check the same values from its side. */
class TenupSigningTest {

    static final String SECRET = "a-test-secret-that-is-at-least-32-bytes-long";

    @Test
    void signsLaunchNotesAsAStandardHs256Jwt() {
        Map<String, Object> claims = new LinkedHashMap<>();
        claims.put("iss", "acadia");
        claims.put("sub", "11111111-1111-4111-8111-111111111111");
        String note = TenupSigning.signNote(claims, SECRET);
        String[] parts = note.split("\\.");
        assertEquals(3, parts.length);
        // Known value: TenUp's tests (partners-acadia.test.ts) verify a note with the same claims and secret.
        assertEquals("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9", parts[0]);
    }

    @Test
    void acceptsAResultSignedNowAndRefusesAnyChange() {
        long now = 1_765_875_600L;
        String body = "{\"v\":1}";
        String header = TenupSigning.resultSignature(body, SECRET, now);
        assertTrue(TenupSigning.resultSignatureValid(header, body, SECRET, now));
        assertTrue(TenupSigning.resultSignatureValid(header, body, SECRET, now + 299));
        assertFalse(TenupSigning.resultSignatureValid(header, body, SECRET, now + 301), "too old");
        assertFalse(TenupSigning.resultSignatureValid(header, body + " ", SECRET, now), "body changed");
        assertFalse(TenupSigning.resultSignatureValid(header, body, SECRET + "x", now), "other secret");
        assertFalse(TenupSigning.resultSignatureValid(null, body, SECRET, now));
        assertFalse(TenupSigning.resultSignatureValid("t=1,v1=zz", body, SECRET, now));
    }
}
