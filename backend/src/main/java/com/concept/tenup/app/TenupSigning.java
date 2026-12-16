package com.concept.tenup.app;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The two signatures of the TenUp contract: HS256 launch notes, and HMAC-signed result messages. */
public final class TenupSigning {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();
    private static final Pattern RESULT_HEADER = Pattern.compile("^t=(\\d{1,12}),v1=([0-9a-f]{64})$");
    /** A result older or newer than this is refused. */
    public static final long RESULT_WINDOW_SECONDS = 300;

    private TenupSigning() {}

    /** A compact JWT, HS256, as TenUp's launch route expects. */
    public static String signNote(Map<String, Object> claims, String secret) {
        try {
            Map<String, Object> header = new LinkedHashMap<>();
            header.put("alg", "HS256");
            header.put("typ", "JWT");
            String head = B64.encodeToString(JSON.writeValueAsBytes(header));
            String body = B64.encodeToString(JSON.writeValueAsBytes(claims));
            String sig = B64.encodeToString(hmac(secret, head + "." + body));
            return head + "." + body + "." + sig;
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("launch note could not be written", e);
        }
    }

    /** Checks "t=<unix>,v1=<hex HMAC of '<t>.<body>'>" against the body and the time now. */
    public static boolean resultSignatureValid(String header, String body, String secret, long nowSeconds) {
        if (header == null || body == null) return false;
        Matcher m = RESULT_HEADER.matcher(header.trim());
        if (!m.matches()) return false;
        long t = Long.parseLong(m.group(1));
        if (Math.abs(nowSeconds - t) > RESULT_WINDOW_SECONDS) return false;
        byte[] expected = HexFormat.of().formatHex(hmac(secret, t + "." + body)).getBytes(StandardCharsets.US_ASCII);
        return MessageDigest.isEqual(expected, m.group(2).getBytes(StandardCharsets.US_ASCII));
    }

    /** What TenUp puts in X-TenUp-Signature. Used by tests. */
    public static String resultSignature(String body, String secret, long nowSeconds) {
        return "t=" + nowSeconds + ",v1=" + HexFormat.of().formatHex(hmac(secret, nowSeconds + "." + body));
    }

    private static byte[] hmac(String secret, String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HMAC-SHA256 unavailable", e);
        }
    }
}
