package com.pizzaco.orderservice.service;

import java.util.Locale;
import java.util.Set;

/**
 * Lifecycle of a dispatch from the responder's side. TRIAGED happens in the command center before a
 * dispatch exists; a responder's dispatch starts at DISPATCHED and only ever moves forward.
 */
public enum DispatchLifecycle {
    DISPATCHED,
    ACCEPTED,
    EN_ROUTE,
    ON_SCENE,
    RESOLVED,
    /** Responder turned the dispatch down; the command center reassigns the next nearest responder. */
    DECLINED,
    /** The command center gave the incident to another responder. */
    REASSIGNED;

    public boolean isFinished() {
        return this == RESOLVED || this == DECLINED || this == REASSIGNED;
    }

    /**
     * Forward-only progress: a dispatch must be accepted before anything else, may skip ahead
     * (e.g. resolved before arrival), and can only be declined before the responder is en route.
     */
    public boolean canMoveTo(DispatchLifecycle next) {
        if (isFinished()) {
            return false;
        }
        return switch (next) {
            case ACCEPTED -> this == DISPATCHED;
            case DECLINED -> this == DISPATCHED || this == ACCEPTED;
            case EN_ROUTE, ON_SCENE, RESOLVED -> this != DISPATCHED && next.ordinal() > ordinal();
            default -> false;
        };
    }

    private static final Set<DispatchLifecycle> RESPONDER_SETTABLE = Set.of(ACCEPTED, DECLINED, EN_ROUTE, ON_SCENE, RESOLVED);

    /** Parses a status a responder may report, or throws {@link IllegalArgumentException}. */
    public static DispatchLifecycle fromResponderStatus(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new IllegalArgumentException("Dispatch status is required");
        }
        try {
            DispatchLifecycle status = valueOf(raw.trim().toUpperCase(Locale.ROOT).replace(' ', '_'));
            if (RESPONDER_SETTABLE.contains(status)) {
                return status;
            }
        } catch (IllegalArgumentException ignored) {
            // fall through to the error below
        }
        throw new IllegalArgumentException(
            "Unknown dispatch status '" + raw + "'. Use ACCEPTED, DECLINED, EN_ROUTE, ON_SCENE or RESOLVED.");
    }
}
