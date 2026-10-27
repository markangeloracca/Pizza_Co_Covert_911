package com.pizzaco.commandcenter.model;

import java.util.Locale;

public enum PriorityLevel {
    PRIORITY_1_CRITICAL_IMMEDIATE(1),
    PRIORITY_2_URGENT(2),
    PRIORITY_3_LOW(3);

    private final int severityRank;

    PriorityLevel(int severityRank) {
        this.severityRank = severityRank;
    }

    public int severityRank() {
        return severityRank;
    }

    public static PriorityLevel fromString(String raw) {
        if (raw == null || raw.isBlank()) {
            return PRIORITY_1_CRITICAL_IMMEDIATE;
        }
        try {
            return PriorityLevel.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return PRIORITY_1_CRITICAL_IMMEDIATE;
        }
    }

    public static PriorityLevel highest(PriorityLevel a, PriorityLevel b) {
        if (a == null) {
            return b != null ? b : PRIORITY_1_CRITICAL_IMMEDIATE;
        }
        if (b == null) {
            return a;
        }
        return a.severityRank <= b.severityRank ? a : b;
    }
}
