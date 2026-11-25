package com.pizzaco.identity.provider;

import com.pizzaco.identity.model.VerificationStatus;

/**
 * The one place Stripe's session status strings are translated into our own enum.
 *
 * <p>Shared by the session adapter and the webhook verifier so the mapping cannot drift between
 * the two paths a status can arrive by.
 */
final class StripeVerificationStatuses {

    private StripeVerificationStatuses() {
    }

    /**
     * @param status Stripe's {@code status} string, or null
     * @return our equivalent; an unknown or missing status reads as {@code UNSTARTED} rather than
     *     throwing, because a provider is free to add a status we have never seen and that must not
     *     take the endpoint down
     */
    static VerificationStatus from(String status) {
        if (status == null) return VerificationStatus.UNSTARTED;
        return switch (status) {
            case "requires_input" -> VerificationStatus.REQUIRES_INPUT;
            case "processing" -> VerificationStatus.PROCESSING;
            case "verified" -> VerificationStatus.VERIFIED;
            case "canceled" -> VerificationStatus.CANCELED;
            default -> VerificationStatus.UNSTARTED;
        };
    }
}
