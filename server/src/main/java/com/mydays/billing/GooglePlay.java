package com.mydays.billing;

import java.time.Instant;

/**
 * Lo que usamos de la Google Play Developer API para las suscripciones compradas desde la app de Google Play.
 * Es una interfaz para poder reemplazarla por una falsa en los tests (no se cobra nada al testear).
 */
public interface GooglePlay {
    String ACTIVE = "SUBSCRIPTION_STATE_ACTIVE";
    String IN_GRACE_PERIOD = "SUBSCRIPTION_STATE_IN_GRACE_PERIOD";
    String ON_HOLD = "SUBSCRIPTION_STATE_ON_HOLD";
    String PAUSED = "SUBSCRIPTION_STATE_PAUSED";
    String CANCELED = "SUBSCRIPTION_STATE_CANCELED";
    String EXPIRED = "SUBSCRIPTION_STATE_EXPIRED";
    String PENDING = "SUBSCRIPTION_STATE_PENDING";

    /** purchases.subscriptionsv2.get: la fuente de verdad del estado. */
    PlaySubscription get(String purchaseToken);

    /** Hay que confirmar cada compra nueva dentro de los 3 días; si no, Google la devuelve sola. */
    void acknowledge(String productId, String purchaseToken);

    /** Corta la renovación (sigue hasta el fin del período pagado). */
    void cancel(String productId, String purchaseToken);

    /** Devuelve la plata y termina la suscripción ya mismo (botón de arrepentimiento). */
    void revoke(String productId, String purchaseToken);

    /**
     * Estado según Google. expiryTime: hasta cuándo está pagada (o la próxima renovación).
     * linkedPurchaseToken: si es una re-suscripción, el token de la anterior.
     */
    record PlaySubscription(String state, String productId, Instant expiryTime, boolean acknowledged, String linkedPurchaseToken) {

        /** El estado traducido a los mismos que usamos con Mercado Pago (así Premium se decide igual). */
        String asStatus() {
            return switch (state == null ? "" : state) {
                case ACTIVE, IN_GRACE_PERIOD -> MercadoPago.AUTHORIZED;
                case ON_HOLD, PAUSED -> MercadoPago.PAUSED;
                case PENDING -> MercadoPago.PENDING;
                default -> MercadoPago.CANCELLED; // cancelada (Premium hasta expiryTime) o vencida
            };
        }
    }
}
