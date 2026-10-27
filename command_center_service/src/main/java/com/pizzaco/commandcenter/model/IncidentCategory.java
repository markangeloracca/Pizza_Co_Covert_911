package com.pizzaco.commandcenter.model;

import java.util.Locale;

public enum IncidentCategory {
    MEDICAL_EMERGENCY,
    DOMESTIC_DISTURBANCE,
    VIOLENT_ASSAULT,
    UNLAWFUL_CONFINEMENT_OR_STALKING,
    UNCLASSIFIED_SILENT_ALARM;

    public static IncidentCategory fromString(String raw) {
        if (raw == null || raw.isBlank()) {
            return UNCLASSIFIED_SILENT_ALARM;
        }
        try {
            return IncidentCategory.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return UNCLASSIFIED_SILENT_ALARM;
        }
    }
}
