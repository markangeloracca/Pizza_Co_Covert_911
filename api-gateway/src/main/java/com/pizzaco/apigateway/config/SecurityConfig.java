package com.pizzaco.apigateway.config;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Collection;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.convert.converter.Converter;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.config.annotation.web.reactive.EnableWebFluxSecurity;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusReactiveJwtDecoder;
import org.springframework.security.oauth2.jwt.ReactiveJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.ReactiveJwtAuthenticationConverterAdapter;
import org.springframework.security.web.server.SecurityWebFilterChain;
import org.springframework.web.server.ServerWebExchange;

import reactor.core.publisher.Mono;

/**
 * Keycloak JWT validation and role-based access at the gateway, per keycloak_api_gateway_implementation_plan.md.
 *
 * <p>Currently enforced for the responder APIs only. The customer ({@code /api/v1/order*}) and dispatcher
 * ({@code /api/v1/dispatch/**}) routes stay open until order_app and command_center_web_app send Keycloak
 * tokens; switch their matchers to {@code hasAuthority("ROLE_CUSTOMER")} / {@code hasAuthority("ROLE_DISPATCHER")}
 * as in the plan when they do.
 */
@Configuration
@EnableWebFluxSecurity
public class SecurityConfig {

    @Bean
    public SecurityWebFilterChain springSecurityFilterChain(ServerHttpSecurity http) {
        return http
            .csrf(ServerHttpSecurity.CsrfSpec::disable)
            .authorizeExchange(exchanges -> exchanges
                // Preflight CORS, Keycloak OIDC realms, Socket.IO transport & Actuator health
                .pathMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .pathMatchers("/actuator/**", "/realms", "/realms/**", "/socket.io", "/socket.io/**").permitAll()

                // Responder App Users (ROLE_RESPONDER) -> responder presence, dispatch inbox, live stream & status APIs
                .pathMatchers("/api/v1/responders", "/api/v1/responders/**").hasAuthority("ROLE_RESPONDER")

                // TODO(team): enforce ROLE_CUSTOMER / ROLE_DISPATCHER once those apps authenticate with Keycloak.
                .anyExchange().permitAll()
            )
            .oauth2ResourceServer(oauth2 -> oauth2
                .jwt(jwt -> jwt.jwtAuthenticationConverter(keycloakJwtAuthenticationConverter()))
                .authenticationEntryPoint((exchange, ex) ->
                    writePizzaStoreError(exchange, HttpStatus.UNAUTHORIZED,
                        "Please sign in to your Pizza Co. account to continue."))
                .accessDeniedHandler((exchange, ex) ->
                    writePizzaStoreError(exchange, HttpStatus.FORBIDDEN,
                        "This Pizza Co. rewards feature is not available for your account."))
            )
            .build();
    }

    /**
     * Reactive JWT decoder that validates signatures against Keycloak's JWKS endpoint and accepts
     * tokens issued for the {@code pizza-co} realm across localhost, 127.0.0.1, or LAN/Wi-Fi host IPs.
     */
    @Bean
    public ReactiveJwtDecoder reactiveJwtDecoder(
        @Value("${spring.security.oauth2.resourceserver.jwt.jwk-set-uri:http://localhost:8081/realms/pizza-co/protocol/openid-connect/certs}")
        String jwkSetUri
    ) {
        NimbusReactiveJwtDecoder decoder = NimbusReactiveJwtDecoder.withJwkSetUri(jwkSetUri).build();
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
            new JwtTimestampValidator(),
            new SameNetworkRealmIssuerValidator("/realms/pizza-co")
        ));
        return decoder;
    }

    /**
     * Validates that the JWT {@code iss} claim targets the expected Keycloak realm path on either
     * loopback or a private LAN / Wi-Fi network address.
     */
    static class SameNetworkRealmIssuerValidator implements OAuth2TokenValidator<Jwt> {
        private static final OAuth2Error INVALID_ISSUER =
            new OAuth2Error("invalid_token", "The iss claim is not a valid Pizza Co. realm issuer", null);

        private final String expectedRealmPath;

        SameNetworkRealmIssuerValidator(String expectedRealmPath) {
            this.expectedRealmPath = expectedRealmPath;
        }

        @Override
        public OAuth2TokenValidatorResult validate(Jwt jwt) {
            String issuer = jwt.getClaimAsString("iss");
            if (issuer == null || issuer.isBlank()) {
                return OAuth2TokenValidatorResult.failure(INVALID_ISSUER);
            }
            try {
                URI uri = URI.create(issuer.trim());
                String scheme = uri.getScheme();
                String host = uri.getHost();
                String path = uri.getPath();
                if (("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme))
                    && host != null
                    && isAllowedNetworkHost(host)
                    && expectedRealmPath.equals(path)) {
                    return OAuth2TokenValidatorResult.success();
                }
            } catch (IllegalArgumentException ignored) {
                // Fall through to failure
            }
            return OAuth2TokenValidatorResult.failure(INVALID_ISSUER);
        }

        static boolean isAllowedNetworkHost(String host) {
            String h = host.toLowerCase();
            if ("localhost".equals(h) || "127.0.0.1".equals(h) || "::1".equals(h) || "[::1]".equals(h)
                || "keycloak".equals(h) || h.endsWith(".local")) {
                return true;
            }
            if (h.startsWith("10.") || h.startsWith("192.168.")) {
                return true;
            }
            if (h.startsWith("172.")) {
                String[] parts = h.split("\\.");
                if (parts.length == 4) {
                    try {
                        int secondOctet = Integer.parseInt(parts[1]);
                        return secondOctet >= 16 && secondOctet <= 31;
                    } catch (NumberFormatException ignored) {
                        return false;
                    }
                }
            }
            return false;
        }
    }

    @Bean
    public Converter<Jwt, Mono<AbstractAuthenticationToken>> keycloakJwtAuthenticationConverter() {
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(new KeycloakRealmRoleConverter());
        return new ReactiveJwtAuthenticationConverterAdapter(converter);
    }

    /** Maps Keycloak's {@code realm_access.roles} claim to Spring authorities. */
    static class KeycloakRealmRoleConverter implements Converter<Jwt, Collection<GrantedAuthority>> {
        @Override
        public Collection<GrantedAuthority> convert(Jwt jwt) {
            Map<String, Object> realmAccess = jwt.getClaim("realm_access");
            if (realmAccess == null || !(realmAccess.get("roles") instanceof List<?> roles)) {
                return Collections.emptyList();
            }
            return roles.stream()
                .filter(String.class::isInstance)
                .map(String.class::cast)
                .map(role -> role.startsWith("ROLE_") ? role : "ROLE_" + role)
                .map(SimpleGrantedAuthority::new)
                .collect(Collectors.toList());
        }
    }

    private Mono<Void> writePizzaStoreError(ServerWebExchange exchange, HttpStatus status, String message) {
        var response = exchange.getResponse();
        response.setStatusCode(status);
        response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
        String body = String.format("{\"status\":%d,\"message\":\"%s\"}", status.value(), message);
        DataBuffer buffer = response.bufferFactory().wrap(body.getBytes(StandardCharsets.UTF_8));
        return response.writeWith(Mono.just(buffer));
    }
}
