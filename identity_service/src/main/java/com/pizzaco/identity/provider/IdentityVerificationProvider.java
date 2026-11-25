package com.pizzaco.identity.provider;

import com.pizzaco.identity.model.IdentityModels.ProviderSession;
import com.pizzaco.identity.model.IdentityModels.VerificationOutcome;

/**
 * The verification provider, abstracted (OCP/LSP) the same way {@code ResponderMatchingStrategy}
 * abstracts responder selection.
 *
 * <p>The whole point of this interface is that the provider's SDK types appear in exactly one
 * implementation. Everything above it — service, controllers, repository, Kafka — speaks only our
 * own records, so a second provider, or the in-memory stand-in used when no keys are configured,
 * drops in without touching a line of the core.
 */
public interface IdentityVerificationProvider {

    /**
     * Opens a fresh session for a customer.
     *
     * @param customerId attached to the session as a reference so an outcome can be traced back
     * @param email      given to the provider so it can contact the customer; may be null
     */
    ProviderSession createSession(String customerId, String email);

    /**
     * Re-opens an existing session so the customer can have another go at it.
     *
     * <p>The provider's own guidance is to reuse a live session rather than create a second one,
     * because the session is what tracks the failed attempts.
     */
    ProviderSession resumeSession(String sessionId);

    /**
     * The session's state straight from the provider, for when our stored copy may be stale.
     *
     * <p>Returns the failure code alongside the status, because the two are only available together:
     * a status polled on its own cannot say whether {@code REQUIRES_INPUT} means "not attempted
     * yet" or "the last attempt failed", and the customer-facing wording turns on exactly that.
     */
    VerificationOutcome fetchStatus(String sessionId);
}
