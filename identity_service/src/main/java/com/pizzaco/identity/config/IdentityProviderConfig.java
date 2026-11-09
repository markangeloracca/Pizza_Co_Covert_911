package com.pizzaco.identity.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pizzaco.identity.provider.IdentityVerificationProvider;
import com.pizzaco.identity.provider.InMemoryIdentityVerificationProvider;
import com.pizzaco.identity.provider.RejectingWebhookSignatureVerifier;
import com.pizzaco.identity.provider.StripeIdentityVerificationProvider;
import com.pizzaco.identity.provider.StripeWebhookSignatureVerifier;
import com.pizzaco.identity.provider.WebhookSignatureVerifier;
import com.stripe.StripeClient;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Chooses which provider implementation to wire in, based on whether credentials are configured.
 *
 * <p>Done as explicit bean methods rather than conditional annotations so the choice is readable
 * in one place, and so the service announces at startup which way it went. Both credentials are
 * read from the environment; neither is ever written to a configuration file or logged.
 */
@Configuration
public class IdentityProviderConfig {

    private static final Logger log = LoggerFactory.getLogger(IdentityProviderConfig.class);

    @Bean
    public IdentityVerificationProvider identityVerificationProvider(
        @Value("${app.stripe.secret-key:}") String secretKey,
        @Value("${app.stripe.api-version}") String apiVersion,
        @Value("${app.stripe.require-matching-selfie:true}") boolean requireMatchingSelfie
    ) {
        if (secretKey == null || secretKey.isBlank()) {
            log.warn("STRIPE_SECRET_KEY is not set — account checks will run against the in-memory provider");
            return new InMemoryIdentityVerificationProvider();
        }
        log.info("Account checks will run against Stripe Identity (API version {}, matching selfie {})",
            apiVersion, requireMatchingSelfie ? "required" : "not required");
        return new StripeIdentityVerificationProvider(new StripeClient(secretKey), apiVersion, requireMatchingSelfie);
    }

    @Bean
    public WebhookSignatureVerifier webhookSignatureVerifier(
        @Value("${app.stripe.webhook-secret:}") String webhookSecret,
        ObjectMapper objectMapper
    ) {
        if (webhookSecret == null || webhookSecret.isBlank()) {
            log.warn("STRIPE_WEBHOOK_SECRET is not set — inbound webhooks will be refused");
            return new RejectingWebhookSignatureVerifier();
        }
        return new StripeWebhookSignatureVerifier(webhookSecret, objectMapper);
    }
}
