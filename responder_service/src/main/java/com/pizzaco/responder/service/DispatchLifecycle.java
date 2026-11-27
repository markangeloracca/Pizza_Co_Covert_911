package com.pizzaco.responder.service;
import java.util.Locale;
import java.util.Set;
public enum DispatchLifecycle {
    DISPATCHED,
    ACCEPTED,
    EN_ROUTE,
    ON_SCENE,
    RESOLVED,
    DECLINED,
    REASSIGNED,
    /** The command center took the call away (safe-PIN cancel, or the unit went off duty or silent). */
    WITHDRAWN;
    public boolean isFinished() {
        return this == RESOLVED || this == DECLINED || this == REASSIGNED || this == WITHDRAWN;
    }
    public boolean canMoveTo(DispatchLifecycle next) {
        if (isFinished()) {
            return false;
        }
        return switch (next) {
            case ACCEPTED -> this == DISPATCHED;
            // EN_ROUTE -> DECLINED: a responder already en route can request a transfer (vehicle
            // trouble, a personal emergency, etc.). command_center_service re-triages the incident
            // to another responder and, because the decline came mid-call, marks this responder
            // UNAVAILABLE until they report ready or the 30-minute window passes (GitHub #46).
            case DECLINED -> this == DISPATCHED || this == ACCEPTED || this == EN_ROUTE;
            case EN_ROUTE, ON_SCENE, RESOLVED -> this != DISPATCHED && next.ordinal() > ordinal();
            default -> false;
        };
    }
    private static final Set<DispatchLifecycle> RESPONDER_SETTABLE = Set.of(ACCEPTED, DECLINED, EN_ROUTE, ON_SCENE, RESOLVED);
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
        }
        throw new IllegalArgumentException(
            "Unknown dispatch status '" + raw + "'. Use ACCEPTED, DECLINED, EN_ROUTE, ON_SCENE or RESOLVED.");
    }
}