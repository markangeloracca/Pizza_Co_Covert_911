package com.pizzaco.adapter.service;

import com.pizzaco.adapter.model.IncidentStatus;

/**
 * Single-responsibility abstraction for verifying whether a cancellation PIN
 * is a genuine user safe PIN or a coerced/duress code (SRP / DIP).
 */
public interface SafePinVerifier {

    IncidentStatus evaluateCancelCode(String victimId, String cancelCode);

    void registerUserSafePin(String userId, String safePin);
}
