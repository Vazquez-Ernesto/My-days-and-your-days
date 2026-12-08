package com.mydays.billing;

import com.mydays.common.ApiException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;

/** Mercado Pago de mentira: guarda lo que le pidieron y deja que el test decida el estado de cada suscripción. */
public class FakeMercadoPago implements MercadoPago {
    public final List<NewPreapproval> created = new ArrayList<>();
    private final Map<String, Preapproval> byId = new HashMap<>();
    public boolean down = false;
    /** Simula que Mercado Pago no deja devolver (la devolución queda pendiente, para hacerla a mano). */
    public boolean refundsDown = false;
    private final Map<String, List<Payment>> paymentsById = new HashMap<>();
    public final List<String> refunded = new ArrayList<>();

    @Override
    public synchronized Preapproval create(NewPreapproval r) {
        failIfDown();
        created.add(r);
        String id = "pre_" + java.util.UUID.randomUUID();
        Preapproval p = new Preapproval(id, PENDING, "https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_id=" + id, null, r.externalReference());
        byId.put(id, p);
        return p;
    }

    @Override
    public synchronized Preapproval get(String id) {
        failIfDown();
        Preapproval p = byId.get(id);
        if (p == null) throw ApiException.notFound("NOT_FOUND", "no existe");
        return p;
    }

    @Override
    public synchronized Preapproval cancel(String id) {
        Preapproval p = get(id);
        return set(id, CANCELLED, p.nextPaymentAt());
    }

    @Override
    public synchronized List<Payment> payments(String preapprovalId) {
        failIfDown();
        return List.copyOf(paymentsById.getOrDefault(preapprovalId, List.of()));
    }

    @Override
    public synchronized void refund(String paymentId) {
        failIfDown();
        if (refundsDown) throw new ApiException(HttpStatus.BAD_GATEWAY, "PAYMENT_PROVIDER_ERROR", "no deja devolver");
        refunded.add(paymentId);
        paymentsById.replaceAll((pre, list) -> list.stream()
                .map(p -> p.id().equals(paymentId) ? new Payment(p.id(), "refunded", p.amountArs()) : p)
                .collect(java.util.stream.Collectors.toCollection(ArrayList::new)));
    }

    /** Simula un cobro aprobado de la suscripción. Devuelve el id del cobro. */
    public synchronized String charge(String preapprovalId, java.math.BigDecimal amountArs) {
        String paymentId = "pay_" + java.util.UUID.randomUUID();
        paymentsById.computeIfAbsent(preapprovalId, k -> new ArrayList<>()).add(new Payment(paymentId, "approved", amountArs));
        return paymentId;
    }

    /** Simula lo que pasa en Mercado Pago (la persona pagó, se canceló desde su app, etc.). */
    public synchronized Preapproval set(String id, String status, Instant nextPaymentAt) {
        Preapproval p = byId.get(id);
        Preapproval updated = new Preapproval(id, status, p.initPoint(), nextPaymentAt, p.externalReference());
        byId.put(id, updated);
        return updated;
    }

    private void failIfDown() {
        if (down) throw new ApiException(HttpStatus.BAD_GATEWAY, "PAYMENT_PROVIDER_ERROR", "caído");
    }
}
