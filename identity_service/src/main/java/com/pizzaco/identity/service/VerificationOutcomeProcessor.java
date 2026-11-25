package com.pizzaco.identity.service;

import com.pizzaco.identity.model.IdentityModels.VerificationOutcome;

/**
 * Segregated inbound interface (ISP/DIP) for results arriving from the provider rather than from a
 * customer. Mirrors {@code IncidentEventProcessor} in the adapter service: one interface per
 * inbound direction, so the webhook adapter depends on this and nothing else.
 */
public interface VerificationOutcomeProcessor {

    /**
     * Records a finished check and, when there is news, publishes it.
     *
     * <p>Must be safe to call twice with the same outcome: providers retry webhooks.
     */
    void processOutcome(VerificationOutcome outcome);
}
