package com.mydays.billing;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Signature;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class HttpGooglePlayTest {
    @Test
    void lee_la_respuesta_de_subscriptionsv2() {
        GooglePlay.PlaySubscription p = HttpGooglePlay.parse(Map.of(
                "kind", "androidpublisher#subscriptionPurchaseV2",
                "subscriptionState", "SUBSCRIPTION_STATE_ACTIVE",
                "acknowledgementState", "ACKNOWLEDGEMENT_STATE_PENDING",
                "lineItems", List.of(Map.of("productId", "premium_anual", "expiryTime", "2027-12-08T12:00:00.123Z",
                        "autoRenewingPlan", Map.of("autoRenewEnabled", true)))));
        assertThat(p.productId()).isEqualTo("premium_anual");
        assertThat(p.expiryTime()).isEqualTo(Instant.parse("2027-12-08T12:00:00.123Z"));
        assertThat(p.acknowledged()).isFalse();
        assertThat(p.asStatus()).isEqualTo(MercadoPago.AUTHORIZED);
    }

    @Test
    void traduce_los_estados_de_google_a_los_nuestros() {
        assertThat(state("SUBSCRIPTION_STATE_IN_GRACE_PERIOD")).isEqualTo("authorized"); // sigue con Premium
        assertThat(state("SUBSCRIPTION_STATE_ON_HOLD")).isEqualTo("paused");
        assertThat(state("SUBSCRIPTION_STATE_PAUSED")).isEqualTo("paused");
        assertThat(state("SUBSCRIPTION_STATE_PENDING")).isEqualTo("pending");
        assertThat(state("SUBSCRIPTION_STATE_CANCELED")).isEqualTo("cancelled");
        assertThat(state("SUBSCRIPTION_STATE_EXPIRED")).isEqualTo("cancelled");
        assertThat(state(null)).isEqualTo("cancelled");
    }

    private static String state(String s) {
        return new GooglePlay.PlaySubscription(s, "x", null, true, null).asStatus();
    }

    @Test
    void el_aviso_de_pubsub_trae_el_comprobante() {
        String data = Base64.getEncoder().encodeToString(
                "{\"subscriptionNotification\":{\"notificationType\":4,\"purchaseToken\":\"tok\"}}".getBytes(StandardCharsets.UTF_8));
        assertThat(PlayNotificationController.purchaseToken(Map.of("message", Map.of("data", data)))).isEqualTo("tok");
        String prueba = Base64.getEncoder().encodeToString("{\"testNotification\":{\"version\":\"1.0\"}}".getBytes(StandardCharsets.UTF_8));
        assertThat(PlayNotificationController.purchaseToken(Map.of("message", Map.of("data", prueba)))).isNull();
        assertThat(PlayNotificationController.purchaseToken(Map.of("message", Map.of("data", "%%no-es-base64")))).isNull();
        assertThat(PlayNotificationController.purchaseToken(null)).isNull();
    }

    @Test
    void firma_el_jwt_de_la_cuenta_de_servicio_con_rs256() throws Exception {
        KeyPair keys = KeyPairGenerator.getInstance("RSA").generateKeyPair();
        String pem = "-----BEGIN PRIVATE KEY-----\\n" + Base64.getEncoder().encodeToString(keys.getPrivate().getEncoded())
                + "\\n-----END PRIVATE KEY-----\\n"; // como viene en el JSON (con \n escritos)
        Instant now = Instant.parse("2026-12-08T12:00:00Z");
        String jwt = ServiceAccountToken.assertion("cuenta@proyecto.iam.gserviceaccount.com", ServiceAccountToken.privateKey(pem), now);

        String[] parts = jwt.split("\\.");
        String claims = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8);
        assertThat(claims).contains("\"iss\":\"cuenta@proyecto.iam.gserviceaccount.com\"")
                .contains("\"scope\":\"https://www.googleapis.com/auth/androidpublisher\"")
                .contains("\"aud\":\"https://oauth2.googleapis.com/token\"")
                .contains("\"exp\":" + now.plusSeconds(3600).getEpochSecond());
        Signature sig = Signature.getInstance("SHA256withRSA");
        sig.initVerify(keys.getPublic());
        sig.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
        assertThat(sig.verify(Base64.getUrlDecoder().decode(parts[2]))).isTrue();

        Clock clock = Clock.fixed(now, ZoneOffset.UTC);
        ServiceAccountToken.Cached cached = ServiceAccountToken.Cached.from(Map.of("access_token", "ya29.x", "expires_in", 3599), clock);
        assertThat(cached.validAt(now.plusSeconds(3000))).isTrue();
        assertThat(cached.validAt(now.plusSeconds(3560))).isFalse(); // se renueva un minuto antes
    }
}
