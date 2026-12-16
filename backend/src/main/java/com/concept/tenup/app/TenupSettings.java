package com.concept.tenup.app;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * TenUp integration settings, from the environment. Without both secrets the integration is off:
 * no Practise button, no launch, results refused (docs/integrations/acadia-tenup.md).
 */
@Component
public class TenupSettings {

    private final String launchSecret;
    private final String resultsSecret;
    private final String baseUrl;

    public TenupSettings(@Value("${ACADIA_TENUP_LAUNCH_SECRET:}") String launchSecret,
                         @Value("${ACADIA_TENUP_RESULTS_SECRET:}") String resultsSecret,
                         @Value("${TENUP_BASE_URL:https://tenup.concept-edu.com}") String baseUrl) {
        this.launchSecret = launchSecret == null ? "" : launchSecret.trim();
        this.resultsSecret = resultsSecret == null ? "" : resultsSecret.trim();
        this.baseUrl = baseUrl.replaceAll("/+$", "");
    }

    /** Secrets shorter than 32 characters count as missing. */
    public boolean enabled() {
        return launchSecret.length() >= 32 && resultsSecret.length() >= 32;
    }

    public String launchSecret() { return launchSecret; }
    public String resultsSecret() { return resultsSecret; }
    public String baseUrl() { return baseUrl; }
}
