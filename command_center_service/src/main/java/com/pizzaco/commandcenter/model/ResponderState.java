package com.pizzaco.commandcenter.model;

public enum ResponderState {
    OFF_DUTY,
    AVAILABLE,
    RESERVED,
    BUSY,
    /**
     * On duty but unable to take work for now, because of a problem the responder reported
     * themselves (a mid-call transfer request: vehicle, medical or safety issue). Never matched
     * or manually assignable. Clears when the responder says they are ready, or on its own when
     * {@code ResponderUnit.unavailableUntil} passes.
     */
    UNAVAILABLE
}
