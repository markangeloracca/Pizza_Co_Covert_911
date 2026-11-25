package com.pizzaco.identity.model;

/**
 * Where a customer's account check stands.
 *
 * <p>These mirror the provider's own session statuses one-for-one, with {@code UNSTARTED} added for
 * a customer who has never begun a check. Keeping our own enum means the rest of the service never
 * passes raw provider strings around, and a provider swap cannot ripple past the provider adapter.
 */
public enum VerificationStatus {

    /** No check has been started for this customer yet. */
    UNSTARTED,

    /**
     * The check is open and waiting on the customer.
     *
     * <p>This covers two situations the provider does not distinguish: a session just opened that
     * nobody has attempted yet, and one whose last attempt failed. They read very differently to a
     * customer, so what tells them apart is whether a failure code was recorded against the row —
     * see {@code IdentityVerificationService.describe}.
     */
    REQUIRES_INPUT,

    /** The customer submitted their details and the checks are running. */
    PROCESSING,

    /** Every check passed. */
    VERIFIED,

    /** The check was cancelled and cannot be submitted against again. */
    CANCELED;

    /**
     * Terminal for our purposes: the checks finished, pass or fail, so there is news to publish.
     *
     * <p>Only ever asked of a status the session has just <em>moved to</em>. A session sitting at
     * {@code REQUIRES_INPUT} is not necessarily finished — it may never have been attempted — so
     * this is not the right question to ask about a stored row. For "can this still change?", use
     * {@link #isResumable()}.
     */
    public boolean isOutcome() {
        return this == VERIFIED || this == REQUIRES_INPUT;
    }

    /**
     * A customer may resume a check that is still live. A verified or cancelled session cannot be
     * submitted against again, so a fresh one has to be created instead.
     */
    public boolean isResumable() {
        return this == REQUIRES_INPUT || this == PROCESSING;
    }
}
