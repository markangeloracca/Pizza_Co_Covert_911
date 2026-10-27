package com.pizzaco.commandcenter.model;

import java.util.Locale;

public enum IncidentStatus {
    NEW_REPORT,
    SITUATION_UPDATE,
    CANCELLATION_REQUESTED,
    COERCION_DURESS_ESCALATION;

    public static IncidentStatus fromString(String raw) {
        if (raw == null || raw.isBlank()) {
            return NEW_REPORT;
        }
        try {
            return IncidentStatus.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return NEW_REPORT;
        }
    }
}
