package com.mydays.billing;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.Map;
import org.junit.jupiter.api.Test;

class HttpMercadoPagoTest {
    @Test
    void lee_la_respuesta_de_mercado_pago() {
        MercadoPago.Preapproval p = HttpMercadoPago.parse(Map.of(
                "id", "2c938084", "status", "authorized",
                "init_point", "https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_id=2c938084",
                "next_payment_date", "2026-12-22T10:00:00.000-04:00", "external_reference", "abc"));
        assertThat(p.status()).isEqualTo("authorized");
        assertThat(p.nextPaymentAt()).isEqualTo(Instant.parse("2026-12-22T14:00:00Z"));
        assertThat(p.externalReference()).isEqualTo("abc");
    }

    @Test
    void una_fecha_rara_no_rompe_nada() {
        assertThat(HttpMercadoPago.parse(Map.of("id", "x", "status", "pending", "next_payment_date", "mañana")).nextPaymentAt()).isNull();
    }

    @Test
    void lee_los_cobros_de_la_suscripcion() {
        var cobros = HttpMercadoPago.parsePayments(Map.of("results", java.util.List.of(
                Map.of("transaction_amount", 4485, "payment", Map.of("id", 123L, "status", "approved")),
                Map.of("transaction_amount", "4485.00", "payment", Map.of("id", 124L, "status", "refunded")),
                Map.of("transaction_amount", 4485, "status", "scheduled")))); // factura futura, sin cobro
        assertThat(cobros).extracting(MercadoPago.Payment::id).containsExactly("123", "124");
        assertThat(cobros.get(0).charged()).isTrue();
        assertThat(cobros.get(1).charged()).isFalse();
        assertThat(cobros.get(1).amountArs()).isEqualByComparingTo("4485");
        assertThat(HttpMercadoPago.parsePayments(Map.of())).isEmpty();
    }

    @Test
    void lo_cobrado_segun_mercado_pago() {
        assertThat(HttpMercadoPago.chargedAmount(Map.of("summarized", Map.of("charged_amount", 8970)))).isEqualByComparingTo("8970");
        assertThat(HttpMercadoPago.chargedAmount(Map.of("id", "x"))).isEqualByComparingTo("0");
    }
}
