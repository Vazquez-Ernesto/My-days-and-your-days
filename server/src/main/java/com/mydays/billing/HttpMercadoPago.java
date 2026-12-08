package com.mydays.billing;

import com.mydays.common.ApiException;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/** Cliente HTTP real de Mercado Pago (https://api.mercadopago.com). */
@Component
class HttpMercadoPago implements MercadoPago {
    private static final Logger log = LoggerFactory.getLogger(HttpMercadoPago.class);
    private final RestClient http;

    HttpMercadoPago(BillingProperties props) {
        SimpleClientHttpRequestFactory timeouts = new SimpleClientHttpRequestFactory();
        timeouts.setConnectTimeout(10_000);
        timeouts.setReadTimeout(20_000);
        this.http = RestClient.builder()
                .baseUrl(props.apiBase())
                .requestFactory(timeouts)
                .defaultHeader("Authorization", "Bearer " + (props.accessToken() == null ? "" : props.accessToken()))
                .build();
    }

    @Override
    public Preapproval create(NewPreapproval r) {
        Map<String, Object> recurring = new LinkedHashMap<>();
        recurring.put("frequency", r.frequencyMonths());
        recurring.put("frequency_type", "months");
        recurring.put("transaction_amount", r.amountArs());
        recurring.put("currency_id", "ARS");
        if (r.trialDays() > 0) recurring.put("free_trial", Map.of("frequency", r.trialDays(), "frequency_type", "days"));

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("reason", r.reason());
        body.put("external_reference", r.externalReference());
        body.put("payer_email", r.payerEmail());
        body.put("auto_recurring", recurring);
        body.put("back_url", r.backUrl());
        body.put("status", PENDING);
        return call(() -> http.post().uri("/preapproval")
                .header("X-Idempotency-Key", UUID.randomUUID().toString())
                .contentType(MediaType.APPLICATION_JSON).body(body)
                .retrieve().body(Map.class));
    }

    @Override
    public Preapproval get(String id) {
        return call(() -> http.get().uri("/preapproval/{id}", id).retrieve().body(Map.class));
    }

    @Override
    public Preapproval cancel(String id) {
        return call(() -> http.put().uri("/preapproval/{id}", id)
                .contentType(MediaType.APPLICATION_JSON).body(Map.of("status", CANCELLED))
                .retrieve().body(Map.class));
    }

    /**
     * Facturas de la suscripción: GET /authorized_payments/search?preapproval_id=...&payer_id=...
     * (Mercado Pago pide también el payer_id, que sale de la suscripción).
     */
    @Override
    public List<Payment> payments(String preapprovalId) {
        Map<?, ?> preapproval = request(() -> http.get().uri("/preapproval/{id}", preapprovalId).retrieve().body(Map.class));
        Object payer = preapproval == null ? null : preapproval.get("payer_id");
        Map<?, ?> found = request(() -> http.get()
                .uri(b -> b.path("/authorized_payments/search")
                        .queryParam("preapproval_id", preapprovalId)
                        .queryParamIfPresent("payer_id", java.util.Optional.ofNullable(payer))
                        .build())
                .retrieve().body(Map.class));
        List<Payment> payments = parsePayments(found);
        // control cruzado: si Mercado Pago dice que cobró más de lo que encontramos, no damos nada por devuelto
        BigDecimal listed = payments.stream().filter(p -> p.charged() || "refunded".equals(p.status()))
                .map(Payment::amountArs).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (chargedAmount(preapproval).compareTo(listed) > 0) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "PAYMENT_PROVIDER_ERROR", "No encontramos todos los cobros de la suscripción");
        }
        return payments;
    }

    /** "summarized.charged_amount": lo que lleva cobrado la suscripción según Mercado Pago. */
    static BigDecimal chargedAmount(Map<?, ?> preapproval) {
        if (preapproval != null && preapproval.get("summarized") instanceof Map<?, ?> summary) return amount(summary.get("charged_amount"));
        return BigDecimal.ZERO;
    }

    /** POST /v1/payments/{id}/refunds sin monto = devolución total. La clave de idempotencia evita devolver dos veces. */
    @Override
    public void refund(String paymentId) {
        request(() -> http.post().uri("/v1/payments/{id}/refunds", paymentId)
                .header("X-Idempotency-Key", "arrepentimiento-" + paymentId)
                .contentType(MediaType.APPLICATION_JSON).body(Map.of())
                .retrieve().toBodilessEntity());
    }

    private Preapproval call(Supplier<Map<?, ?>> call) {
        return parse(request(call));
    }

    private static <T> T request(Supplier<T> call) {
        try {
            return call.get();
        } catch (RestClientException e) {
            log.warn("Mercado Pago respondió con error: {}", e.getMessage());
            throw new ApiException(HttpStatus.BAD_GATEWAY, "PAYMENT_PROVIDER_ERROR",
                    "Mercado Pago no respondió bien. Probá de nuevo en un rato.");
        }
    }

    /** Cada factura trae su cobro en "payment" ({ id, status }); el monto está en la factura. */
    static List<Payment> parsePayments(Map<?, ?> json) {
        if (json == null || !(json.get("results") instanceof List<?> results)) return List.of();
        List<Payment> out = new ArrayList<>();
        for (Object r : results) {
            if (r instanceof Map<?, ?> invoice && invoice.get("payment") instanceof Map<?, ?> payment && payment.get("id") != null) {
                out.add(new Payment(str(payment.get("id")), str(payment.get("status")), amount(invoice.get("transaction_amount"))));
            }
        }
        return out;
    }

    private static BigDecimal amount(Object o) {
        try {
            return o == null ? BigDecimal.ZERO : new BigDecimal(o.toString());
        } catch (NumberFormatException e) {
            return BigDecimal.ZERO;
        }
    }

    static Preapproval parse(Map<?, ?> json) {
        if (json == null) throw new ApiException(HttpStatus.BAD_GATEWAY, "PAYMENT_PROVIDER_ERROR", "Respuesta vacía de Mercado Pago");
        return new Preapproval(
                str(json.get("id")), str(json.get("status")), str(json.get("init_point")),
                instant(json.get("next_payment_date")), str(json.get("external_reference")));
    }

    private static String str(Object o) { return o == null ? null : o.toString(); }

    private static java.time.Instant instant(Object o) {
        if (o == null) return null;
        try {
            return OffsetDateTime.parse(o.toString()).toInstant();
        } catch (DateTimeParseException e) {
            return null;
        }
    }
}
