package com.clothing.exception;

/**
 * The request is valid but conflicts with the resource's current state
 * (e.g. a duplicate return request, or an invalid status transition). Maps to HTTP 409.
 */
public class ConflictException extends ApiException {
    public ConflictException(String message) {
        super(message);
    }
}
