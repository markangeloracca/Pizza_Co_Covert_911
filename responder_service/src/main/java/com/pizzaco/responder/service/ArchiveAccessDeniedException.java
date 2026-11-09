package com.pizzaco.responder.service;

/** The investigation password on the archive endpoints was missing or wrong (HTTP 403). */
public class ArchiveAccessDeniedException extends RuntimeException {

    public ArchiveAccessDeniedException(String message) {
        super(message);
    }
}
