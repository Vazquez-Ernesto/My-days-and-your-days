package com.mydays.billing;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Lo que usamos de la API de suscripciones de Mercado Pago ("preapproval").
 * Es una interfaz para poder reemplazarla por una falsa en los tests (no se cobra nada al testear).
 */
public interface MercadoPago {
    String PENDING = "pending";
    String AUTHORIZED = "authorized";
    String PAUSED = "paused";
    String CANCELLED = "cancelled";

    /** Crea la suscripción y devuelve el link (initPoint) donde la persona carga su medio de pago. */
    Preapproval create(NewPreapproval request);

    Preapproval get(String id);

    Preapproval cancel(String id);

    /** Los cobros que ya hizo esta suscripción (para devolverlos si la persona se arrepiente). */
    java.util.List<Payment> payments(String preapprovalId);

    /** Devuelve el total de un cobro. Repetirlo con el mismo id no devuelve dos veces. */
    void refund(String paymentId);

    record NewPreapproval(String reason, String externalReference, String payerEmail,
                          BigDecimal amountArs, int frequencyMonths, int trialDays, String backUrl) { }

    /** Un cobro de la suscripción. approved = cobrado; refunded = ya devuelto. */
    record Payment(String id, String status, BigDecimal amountArs) {
        public boolean charged() { return "approved".equals(status); }
    }

    record Preapproval(String id, String status, String initPoint, Instant nextPaymentAt, String externalReference) { }
}
