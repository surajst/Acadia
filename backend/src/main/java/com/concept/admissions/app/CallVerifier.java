package com.concept.admissions.app;

import java.util.Optional;

/**
 * Asks the calling service about a call, so a report posted to us can be
 * checked against the service's own record before an enquiry is filed.
 *
 * <p>Nutaan does not sign its webhooks; the secret address alone would let
 * anyone who learns it file enquiries. Looking the call up with our own API key
 * means only calls that really happened, on the school's own agent, get in.
 */
public interface CallVerifier {

    /** False when no API key is set; reports are then accepted on the secret address alone, marked unverified. */
    boolean isConfigured();

    /**
     * The service's own record of the call, or empty when it has never heard of it.
     *
     * @throws CallVerifierUnavailable when the service could not be asked
     */
    Optional<CallReport> lookUp(String callId);

    class CallVerifierUnavailable extends RuntimeException {
        public CallVerifierUnavailable(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
