package com.pizzaco.identity.service;

import com.pizzaco.identity.model.IdentityModels.SessionCreatedResponse;
import com.pizzaco.identity.model.IdentityModels.VerificationStatusResponse;

/**
 * Segregated inbound interface (ISP/DIP) for what a signed-in customer can do: begin a check, and
 * ask how it is going. The webhook side of the service lives behind its own interface, so neither
 * caller can reach the other's operations.
 */
public interface IdentityVerificationOperations {

    /**
     * Starts a check, or resumes the customer's existing one if it is still live.
     *
     * @param customerId the signed-in customer
     * @param email      used by the provider to contact the customer about the check; may be null
     */
    SessionCreatedResponse startVerification(String customerId, String email);

    /** Where this customer's check stands, with wording safe to show them. */
    VerificationStatusResponse currentStatus(String customerId);
}
