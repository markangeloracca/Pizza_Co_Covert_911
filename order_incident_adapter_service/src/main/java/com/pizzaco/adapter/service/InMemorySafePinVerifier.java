package com.pizzaco.adapter.service;

import com.pizzaco.adapter.model.IncidentStatus;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * Default in-memory implementation of {@link SafePinVerifier} that evaluates
 * user safe PINs against the universal duress code (9999).
 */
@Component
public class InMemorySafePinVerifier implements SafePinVerifier {

    public static final String DURESS_CODE = "9999";

    private final Map<String, String> verifiedSafePinsByUser = new ConcurrentHashMap<>(Map.of(
        "customer1", "2486",
        "customer2", "1357",
        "customer3", "7531",
        "customer4", "8642",
        "customer5", "4321"
    ));

    @Override
    public void registerUserSafePin(String userId, String safePin) {
        if (userId != null && !userId.isBlank() && safePin != null && !safePin.isBlank()) {
            verifiedSafePinsByUser.put(userId, safePin.trim());
        }
    }

    @Override
    public IncidentStatus evaluateCancelCode(String victimId, String cancelCode) {
        if (cancelCode == null || cancelCode.isBlank()) {
            return IncidentStatus.COERCION_DURESS_ESCALATION;
        }
        String trimmed = cancelCode.trim();
        if (DURESS_CODE.equals(trimmed)) {
            return IncidentStatus.COERCION_DURESS_ESCALATION;
        }
        if (victimId != null) {
            String expectedSafePin = verifiedSafePinsByUser.get(victimId);
            if (expectedSafePin != null && expectedSafePin.equals(trimmed)) {
                return IncidentStatus.CANCELLATION_REQUESTED;
            }
        }
        return IncidentStatus.COERCION_DURESS_ESCALATION;
    }
}
