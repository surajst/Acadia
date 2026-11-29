package com.concept.family.app;

/** A family-account request that cannot be served, with the HTTP status to answer it with. */
public class FamilyException extends RuntimeException {

    private final int status;

    private FamilyException(int status, String message) {
        super(message);
        this.status = status;
    }

    public int status() {
        return status;
    }

    public static FamilyException badRequest(String message) {
        return new FamilyException(400, message);
    }

    /**
     * 422, not 401: the app treats any 401 as "your session has ended" and
     * signs out, so a child mistyping the parent's PIN would be signed out of
     * their own profile.
     */
    public static FamilyException wrongPin(String message) {
        return new FamilyException(422, message);
    }

    public static FamilyException forbidden(String message) {
        return new FamilyException(403, message);
    }

    public static FamilyException conflict(String message) {
        return new FamilyException(409, message);
    }

    public static FamilyException locked(String message) {
        return new FamilyException(429, message);
    }
}
