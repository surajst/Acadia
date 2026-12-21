package com.concept.tenup.app;

/** A refusal with the HTTP status the controller should answer with. */
public class TenupException extends RuntimeException {

    private final int status;

    private TenupException(int status, String message) {
        super(message);
        this.status = status;
    }

    public static TenupException badRequest(String message) { return new TenupException(400, message); }
    public static TenupException unauthorized(String message) { return new TenupException(401, message); }
    public static TenupException notFound(String message) { return new TenupException(404, message); }
    public static TenupException unavailable(String message) { return new TenupException(503, message); }

    public int status() { return status; }
}
