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
    REASSIGNED;
    public boolean isFinished() {
        return this == RESOLVED || this == DECLINED || this == REASSIGNED;
    }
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