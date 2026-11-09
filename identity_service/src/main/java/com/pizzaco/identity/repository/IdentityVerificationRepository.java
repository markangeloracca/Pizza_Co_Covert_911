package com.pizzaco.identity.repository;

import com.pizzaco.identity.model.IdentityModels.StoredVerification;
import com.pizzaco.identity.model.VerificationStatus;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/**
 * One row per customer, holding their latest verification session and its result.
 *
 * <p>The provider's session id is encrypted at rest with AES-GCM under {@code IDENTITY_SESSION_KEY},
 * the same construction {@code OrderRepository} uses for a delivery access code. An encrypted
 * column cannot be searched, though, and a webhook arrives knowing only the session id — so each
 * row also carries {@code session_lookup}, a SHA-256 of the id. The hash is what the unique index
 * is built on and what the webhook path searches by; the ciphertext is what we read back out. The
 * hash is deterministic by design, which is exactly why it is a hash of a provider-issued random
 * identifier and not of anything personal.
 *
 * <p>Deliberately not stored anywhere in this table: the ephemeral key secret, and any verified
 * output the provider could return about the person.
 */
@Repository
public class IdentityVerificationRepository {

    private static final int GCM_IV_BYTES = 12;
    private static final int GCM_TAG_BITS = 128;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final JdbcTemplate jdbc;
    private final byte[] sessionKey;

    public IdentityVerificationRepository(JdbcTemplate jdbc, @Value("${IDENTITY_SESSION_KEY:}") String keyBase64) {
        this.jdbc = jdbc;
        if (keyBase64 == null || keyBase64.isBlank()) {
            this.sessionKey = null;
        } else {
            byte[] decoded = Base64.getDecoder().decode(keyBase64);
            if (decoded.length != 32) {
                throw new IllegalArgumentException("IDENTITY_SESSION_KEY must be a base64-encoded 32-byte AES key");
            }
            this.sessionKey = decoded.clone();
        }
    }

    /**
     * Writes the customer's current session, replacing whatever was there.
     *
     * <p>One row per customer: a new session supersedes the last one, and the row is the answer to
     * "where is this customer at?", not an audit trail of every attempt. The provider keeps the
     * attempt history on the session itself.
     */
    @Transactional
    public void upsert(StoredVerification verification) {
        jdbc.update("""
            INSERT INTO identity_verifications
            (customer_id, session_lookup, session_id_ciphertext, status, last_error_code, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (customer_id) DO UPDATE SET
                session_lookup = EXCLUDED.session_lookup,
                session_id_ciphertext = EXCLUDED.session_id_ciphertext,
                status = EXCLUDED.status,
                last_error_code = EXCLUDED.last_error_code,
                updated_at = EXCLUDED.updated_at
            """,
            verification.customerId(),
            lookupHash(verification.sessionId()),
            encryptSessionId(verification.sessionId()),
            verification.status().name(),
            verification.lastErrorCode(),
            Timestamp.from(verification.createdAt()),
            Timestamp.from(verification.updatedAt()));
    }

    @Transactional(readOnly = true)
    public Optional<StoredVerification> findByCustomerId(String customerId) {
        return single(jdbc.query("""
            SELECT customer_id, session_id_ciphertext, status, last_error_code, created_at, updated_at
              FROM identity_verifications WHERE customer_id = ?
            """, this::mapRow, customerId));
    }

    /** Finds the row a webhook belongs to, by the hash of the session id it names. */
    @Transactional(readOnly = true)
    public Optional<StoredVerification> findBySessionId(String sessionId) {
        return single(jdbc.query("""
            SELECT customer_id, session_id_ciphertext, status, last_error_code, created_at, updated_at
              FROM identity_verifications WHERE session_lookup = ?
            """, this::mapRow, lookupHash(sessionId)));
    }

    /**
     * Records an outcome against a session.
     *
     * @return true if a row was updated; false means we have never seen this session, which for a
     *     webhook is normal — the provider's dashboard can create sessions this service did not
     */
    @Transactional
    public boolean recordOutcome(String sessionId, VerificationStatus status, String errorCode, Timestamp updatedAt) {
        return jdbc.update("""
            UPDATE identity_verifications
               SET status = ?, last_error_code = ?, updated_at = ?
             WHERE session_lookup = ?
            """, status.name(), errorCode, updatedAt, lookupHash(sessionId)) == 1;
    }

    private StoredVerification mapRow(java.sql.ResultSet rs, int row) throws java.sql.SQLException {
        return new StoredVerification(
            rs.getString("customer_id"),
            decryptSessionId(rs.getBytes("session_id_ciphertext")),
            VerificationStatus.valueOf(rs.getString("status")),
            rs.getString("last_error_code"),
            rs.getTimestamp("created_at").toInstant(),
            rs.getTimestamp("updated_at").toInstant());
    }

    private static Optional<StoredVerification> single(List<StoredVerification> rows) {
        return rows.isEmpty() ? Optional.empty() : Optional.of(rows.get(0));
    }

    /** Deterministic index over the session id, so an encrypted column stays searchable. */
    private static String lookupHash(String sessionId) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(sessionId.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is required to index verification sessions", ex);
        }
    }

    private byte[] encryptSessionId(String sessionId) {
        SecretKeySpec key = requiredKey();
        byte[] iv = new byte[GCM_IV_BYTES];
        SECURE_RANDOM.nextBytes(iv);
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(GCM_TAG_BITS, iv));
            byte[] ciphertext = cipher.doFinal(sessionId.getBytes(StandardCharsets.UTF_8));
            return ByteBuffer.allocate(iv.length + ciphertext.length).put(iv).put(ciphertext).array();
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Failed to encrypt verification session id", ex);
        }
    }

    private String decryptSessionId(byte[] data) {
        if (data == null) return null;
        if (data.length <= GCM_IV_BYTES) throw new IllegalStateException("Invalid encrypted session id");
        SecretKeySpec key = requiredKey();
        byte[] iv = new byte[GCM_IV_BYTES];
        byte[] ciphertext = new byte[data.length - GCM_IV_BYTES];
        System.arraycopy(data, 0, iv, 0, iv.length);
        System.arraycopy(data, iv.length, ciphertext, 0, ciphertext.length);
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(GCM_TAG_BITS, iv));
            return new String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8);
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Failed to decrypt verification session id", ex);
        }
    }

    private SecretKeySpec requiredKey() {
        if (sessionKey == null) {
            throw new IllegalStateException("IDENTITY_SESSION_KEY is required to store verification sessions");
        }
        return new SecretKeySpec(sessionKey, "AES");
    }
}
