package com.pizzaco.commandcenter.model;

import java.util.Locale;

public enum SuspectStatus {
    SUSPECT_FLED_SCENE,
    SUSPECT_ON_SCENE_UNARMED,
    SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER,
    UNKNOWN;

    public static SuspectStatus fromString(String raw) {
        if (raw == null || raw.isBlank()) {
            return UNKNOWN;
        }
        try {
            return SuspectStatus.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return UNKNOWN;
        }
    }
}
