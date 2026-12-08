package com.mydays.billing;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Un pedido de arrepentimiento (botón de arrepentimiento). El código de trámite es lo que pide la
 * Res. 424/2020: se le muestra a la persona en el momento. No guarda datos personales.
 */
@Entity
@Table(name = "withdrawals")
public class Withdrawal {
    public enum Refund { NOTHING_CHARGED, REFUNDED, PENDING }

    @Id
    private UUID id;

    @Column(nullable = false, unique = true)
    private String code;

    @Column(name = "subscription_id", nullable = false, unique = true)
    private UUID subscriptionId;

    @Column(name = "mp_preapproval_id")
    private String mpPreapprovalId;

    @Column(name = "refund_status", nullable = false)
    @Enumerated(EnumType.STRING)
    private Refund refund;

    @Column(name = "refunded_ars", nullable = false)
    private BigDecimal refundedArs;

    @Column(name = "requested_at", nullable = false)
    private Instant requestedAt;

    @Column(name = "refunded_at")
    private Instant refundedAt;

    protected Withdrawal() { }

    Withdrawal(String code, Subscription sub, Refund refund, BigDecimal refundedArs, Instant now) {
        this.id = UUID.randomUUID();
        this.code = code;
        this.subscriptionId = sub.getId();
        this.mpPreapprovalId = sub.getMpPreapprovalId();
        this.refund = refund;
        this.refundedArs = refundedArs;
        this.requestedAt = now;
        if (refund == Refund.REFUNDED) this.refundedAt = now;
    }

    /** La devolución que había quedado pendiente se hizo a mano desde el panel de Mercado Pago. */
    void markRefunded(Instant now) {
        this.refund = Refund.REFUNDED;
        this.refundedAt = now;
    }

    public String getCode() { return code; }
    public String getMpPreapprovalId() { return mpPreapprovalId; }
    public Refund getRefund() { return refund; }
    public BigDecimal getRefundedArs() { return refundedArs; }
    public Instant getRequestedAt() { return requestedAt; }
    public UUID getSubscriptionId() { return subscriptionId; }
}
