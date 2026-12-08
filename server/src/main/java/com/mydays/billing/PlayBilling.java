package com.mydays.billing;

import com.mydays.common.ApiException;
import java.time.Instant;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * Suscripciones compradas dentro de la app de Google Play. Igual que con Mercado Pago, el estado SIEMPRE se le
 * pregunta a Google (la app solo manda el comprobante de compra, que no se puede inventar).
 */
@Component
class PlayBilling {
    private static final Logger log = LoggerFactory.getLogger(PlayBilling.class);
    private final PlayProperties props;
    private final GooglePlay play;
    private final SubscriptionRepository subs;

    PlayBilling(PlayProperties props, GooglePlay play, SubscriptionRepository subs) {
        this.props = props;
        this.play = play;
        this.subs = subs;
    }

    boolean enabled() {
        return props.enabled();
    }

    /**
     * La app compró (o restauró) en Google Play: verificamos el comprobante con Google y la suscripción queda en
     * este teléfono. Si el comprobante ya estaba en otro teléfono, pasa a este: solo lo tiene la cuenta de Google
     * que pagó. Las compras nuevas se confirman a Google (si no, las devuelve a los 3 días).
     */
    Subscription verify(UUID deviceId, String purchaseToken, Instant now) {
        if (!enabled()) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "BILLING_DISABLED", "Los pagos con Google Play todavía no están habilitados");
        GooglePlay.PlaySubscription p = play.get(purchaseToken);
        BillingPeriod period = props.periodOf(p.productId());
        if (period == null) throw ApiException.notFound("PURCHASE_NOT_FOUND", "Esa compra no es de My Days Premium");
        Subscription sub = subs.findByPlayPurchaseToken(purchaseToken)
                .orElseGet(() -> subs.save(Subscription.fromPlay(deviceId, period, p.productId(), purchaseToken, now)));
        if (!sub.getDeviceId().equals(deviceId)) sub.moveTo(deviceId, now);
        sub.apply(p, now);
        acknowledgeIfNeeded(sub, p);
        return sub;
    }

    void refreshQuietly(Subscription sub, Instant now) {
        if (!enabled()) return;
        try {
            GooglePlay.PlaySubscription p = play.get(sub.getPlayPurchaseToken());
            sub.apply(p, now);
            acknowledgeIfNeeded(sub, p);
        } catch (ApiException e) {
            log.warn("No se pudo actualizar la suscripción de Play {}: {}", sub.getId(), e.getMessage());
        }
    }

    /** Corta la renovación: Premium sigue hasta el fin del período pagado. */
    void cancel(Subscription sub, Instant now) {
        play.cancel(sub.getPlayProductId(), sub.getPlayPurchaseToken());
        sub.apply(play.get(sub.getPlayPurchaseToken()), now);
    }

    /**
     * Botón de arrepentimiento: Google devuelve la plata y termina la suscripción (revoke). Si eso falla, al menos
     * se corta la renovación (si también falla, la excepción frena todo y no cambia nada) y la devolución queda pendiente.
     */
    Withdrawal.Refund withdraw(Subscription sub) {
        try {
            play.revoke(sub.getPlayProductId(), sub.getPlayPurchaseToken());
            return Withdrawal.Refund.REFUNDED;
        } catch (ApiException e) {
            log.warn("Google Play no dejó devolver la suscripción {}: {}", sub.getId(), e.getMessage());
            play.cancel(sub.getPlayProductId(), sub.getPlayPurchaseToken());
            return Withdrawal.Refund.PENDING;
        }
    }

    /** Aviso de Google (RTDN): trae solo el comprobante; el estado se lo volvemos a pedir a Google. */
    void onNotification(String purchaseToken, Instant now) {
        if (purchaseToken == null || purchaseToken.isBlank() || !enabled()) return;
        subs.findByPlayPurchaseToken(purchaseToken).ifPresent(sub -> refreshQuietly(sub, now));
    }

    private void acknowledgeIfNeeded(Subscription sub, GooglePlay.PlaySubscription p) {
        if (p.acknowledged() || !MercadoPago.AUTHORIZED.equals(sub.getStatus())) return;
        try {
            play.acknowledge(sub.getPlayProductId(), sub.getPlayPurchaseToken());
        } catch (ApiException e) {
            log.warn("No se pudo confirmar la compra de Play {} (se reintenta al actualizar): {}", sub.getId(), e.getMessage());
        }
    }
}
