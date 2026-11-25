package com.pizzaco.identity.model;

import java.time.Instant;

/**
 * Every record the identity service passes around.
 *
 * <p>Two things are deliberately absent. There is no field anywhere for the verified outputs the
 * provider can return — name, date of birth, address, document images — because the service has no
 * use for them, and the surest way not to leak personal data is never to fetch or hold it. And the
 * ephemeral key secret appears only in {@link ProviderSession} and {@link SessionCreatedResponse},
 * which travel straight out to the one customer it belongs to; it is never stored or logged.
 */
public final class IdentityModels {

    private IdentityModels() {
    }

    /**
     * A live verification session as the provider adapter hands it back.
     *
     * @param sessionId          the provider's session identifier
     * @param ephemeralKeySecret single-use, expires in an hour, for this customer's device only
     * @param status             where the session stands right now
     */
    public record ProviderSession(String sessionId, String ephemeralKeySecret, VerificationStatus status) {
    }

    /** What the mobile app needs to open the provider's verification sheet. */
    public record SessionCreatedResponse(String id, String ephemeralKeySecret) {
    }

    /**
     * The customer-facing answer to "where is my account check at?".
     *
     * @param status  machine-readable, for the app to branch on
     * @param message ordinary account wording, safe to show as-is
     */
    public record VerificationStatusResponse(VerificationStatus status, String message) {
    }

    /**
     * A finished check, as read off an authenticated provider webhook.
     *
     * @param sessionId the session the outcome belongs to
     * @param status    the status the session moved to
     * @param errorCode the provider's failure code when a check did not pass, otherwise null
     */
    public record VerificationOutcome(String sessionId, VerificationStatus status, String errorCode) {
    }

    /**
     * Published to {@code identity.verification-completed} once a customer's checks finish.
     *
     * <p>Carries the customer reference and the result only — no personal data and no provider
     * secret — so any future consumer can react without ever handling identity documents.
     */
    public record IdentityVerificationCompletedEvent(
        String eventId,
        String customerId,
        VerificationStatus status,
        String errorCode,
        Instant occurredAt
    ) {
    }

    /** One row of {@code identity_verifications}: one customer, their latest session, its result. */
    public record StoredVerification(
        String customerId,
        String sessionId,
        VerificationStatus status,
        String lastErrorCode,
        Instant createdAt,
        Instant updatedAt
    ) {
    }
}
