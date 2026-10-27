package com.pizzaco.commandcenter.model;

public enum IncidentState {
    NEW,
    TRIAGED,
    NEEDS_REVIEW,
    AWAITING_RESPONDER,
    DISPATCHED,
    ACCEPTED,
    EN_ROUTE,
    ON_SCENE,
    RESOLVED;

    public boolean isOpen() {
        return this != RESOLVED;
    }
}
