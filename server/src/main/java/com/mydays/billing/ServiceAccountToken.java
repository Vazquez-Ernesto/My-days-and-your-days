package com.mydays.billing;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;

/**
 * Login de servidor a servidor con una cuenta de servicio de Google (OAuth 2.0, "JWT bearer"):
 * firmamos un JWT con la clave privada de la cuenta (RS256) y Google lo cambia por un access token de 1 hora.
 */
final class ServiceAccountToken {
    static final String TOKEN_URL = "https://oauth2.googleapis.com/token";
    static final String SCOPE = "https://www.googleapis.com/auth/androidpublisher";

    private ServiceAccountToken() { }

    /** El JWT que se manda como "assertion" a TOKEN_URL. */
    static String assertion(String clientEmail, PrivateKey key, Instant now) {
        Base64.Encoder b64 = Base64.getUrlEncoder().withoutPadding();
        String header = b64.encodeToString("{\"alg\":\"RS256\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.UTF_8));
        String claims = b64.encodeToString(("{\"iss\":\"" + clientEmail + "\",\"scope\":\"" + SCOPE + "\",\"aud\":\"" + TOKEN_URL
                + "\",\"iat\":" + now.getEpochSecond() + ",\"exp\":" + now.plusSeconds(3600).getEpochSecond() + "}")
                .getBytes(StandardCharsets.UTF_8));
        String unsigned = header + "." + claims;
        try {
            Signature sig = Signature.getInstance("SHA256withRSA");
            sig.initSign(key);
            sig.update(unsigned.getBytes(StandardCharsets.US_ASCII));
            return unsigned + "." + b64.encodeToString(sig.sign());
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("No se pudo firmar el JWT de la cuenta de servicio", e);
        }
    }

    /** La clave "private_key" del JSON de la cuenta de servicio (PEM PKCS#8). */
    static PrivateKey privateKey(String pem) {
        String body = pem.replace("-----BEGIN PRIVATE KEY-----", "").replace("-----END PRIVATE KEY-----", "")
                .replace("\\n", "").replaceAll("\\s", "");
        try {
            return KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(body)));
        } catch (GeneralSecurityException | IllegalArgumentException e) {
            throw new IllegalStateException("La clave de la cuenta de servicio no es válida", e);
        }
    }

    /** Access token vigente (se renueva un minuto antes de vencer). */
    record Cached(String accessToken, Instant expiresAt) {
        boolean validAt(Instant now) { return accessToken != null && now.isBefore(expiresAt.minusSeconds(60)); }

        static Cached from(Map<?, ?> json, Clock clock) {
            Object token = json == null ? null : json.get("access_token");
            Object seconds = json == null ? null : json.get("expires_in");
            if (token == null) throw new IllegalStateException("Google no devolvió el access token");
            long ttl = seconds == null ? 3600 : Long.parseLong(seconds.toString());
            return new Cached(token.toString(), clock.instant().plusSeconds(ttl));
        }
    }
}
