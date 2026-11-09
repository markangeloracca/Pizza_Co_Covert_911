package com.pizzaco.identity.controller;

import com.pizzaco.identity.model.IdentityModels.SessionCreatedResponse;
import com.pizzaco.identity.model.IdentityModels.VerificationStatusResponse;
import com.pizzaco.identity.service.IdentityVerificationOperations;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * The customer-facing half of the identity API, reached only through the gateway.
 *
 * <p>Depends on {@link IdentityVerificationOperations} alone, so there is no route from a customer
 * request to the webhook side of the service.
 *
 * <p>The customer identity comes from the {@code X-User-*} headers the gateway derives from the
 * verified JWT, the same convention {@code OrderController} follows — a customer cannot nominate
 * whose account to verify.
 */
@RestController
@RequestMapping("/api/v1/identity")
@Tag(name = "Account Identity", description = "Confirming a customer's details during account setup")
public class IdentityController {

    private final IdentityVerificationOperations operations;

    public IdentityController(IdentityVerificationOperations operations) {
        this.operations = operations;
    }

    /**
     * Starts the customer's check, or resumes the one they already have open.
     *
     * <p>The response carries a single-use secret the app needs in order to open the verification
     * sheet. It is short-lived and belongs to this one customer, so it is returned and forgotten —
     * never stored, never logged, never put in a URL.
     */
    @Operation(summary = "Start or resume an account check")
    @PostMapping("/session")
    public SessionCreatedResponse createSession(
        @RequestHeader(value = "X-User-Id", defaultValue = "customer1") String userId,
        @RequestHeader(value = "X-User-Email", required = false) String userEmail
    ) {
        return operations.startVerification(userId, userEmail);
    }

    /** Where the customer's check stands, with wording safe to put straight on screen. */
    @Operation(summary = "Read the state of the customer's account check")
    @GetMapping("/status")
    public VerificationStatusResponse status(
        @RequestHeader(value = "X-User-Id", defaultValue = "customer1") String userId
    ) {
        return operations.currentStatus(userId);
    }
}
