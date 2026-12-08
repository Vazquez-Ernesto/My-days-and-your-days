package com.mydays.billing;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/** Una suscripción a Premium de un teléfono. El estado real lo tiene Mercado Pago; acá guardamos una copia. */
@Entity
@Table(name = "subscriptions")
public class Subscription {
    /** Ley 24.240, art. 34: 10 días corridos para revocar la aceptación. */
    static final Duration WITHDRAWAL_DAYS = Duration.ofDays(10);

    @Id
    private UUID id;

    @Column(name = "device_id", nullable = false)
    private UUID deviceId;

    @Enumerated(EnumType.STRING)
    @Column(name = "billing_period", nullable = false)
    private BillingPeriod period;

    @Column(name = "amount_ars")
    private BigDecimal amountArs;

    @Column(name = "mp_preapproval_id")
    private String mpPreapprovalId;

    @Column(nullable = false)
    private String status;

    @Column(name = "next_payment_at")
    private Instant nextPaymentAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    /** SHA-256 del código para recuperar Premium en otro teléfono (nunca el código). */
    @Column(name = "recovery_hash")
    private String recoveryHash;

    /** Cuándo se activó (desde ahí corren los 10 días para arrepentirse). */
    @Column(name = "authorized_at")
    private Instant authorizedAt;

    /** Cuándo se arrepintió: Premium termina en ese momento. */
    @Column(name = "withdrawn_at")
    private Instant withdrawnAt;

    /** mercadopago o play. */
    @Column(nullable = false)
    private String provider = MERCADO_PAGO;

    /** Comprobante de compra de Google Play (solo si provider = play). */
    @Column(name = "play_purchase_token")
    private String playPurchaseToken;

    @Column(name = "play_product_id")
    private String playProductId;

    static final String MERCADO_PAGO = "mercadopago";
    static final String PLAY = "play";

    protected Subscription() { }

    /** Una compra hecha dentro de la app de Google Play. */
    static Subscription fromPlay(UUID deviceId, BillingPeriod period, String productId, String purchaseToken, Instant now) {
        Subscription s = new Subscription(UUID.randomUUID(), deviceId, period, null, now);
        s.provider = PLAY;
        s.playProductId = productId;
        s.playPurchaseToken = purchaseToken;
        return s;
    }

    /** Copia el estado que devolvió Google Play. */
    void apply(GooglePlay.PlaySubscription p, Instant now) {
        this.status = p.asStatus();
        if (authorizedAt == null && MercadoPago.AUTHORIZED.equals(status)) this.authorizedAt = now;
        if (p.expiryTime() != null) this.nextPaymentAt = p.expiryTime();
        this.updatedAt = now;
    }

    public Subscription(UUID id, UUID deviceId, BillingPeriod period, BigDecimal amountArs, Instant now) {
        this.id = id;
        this.deviceId = deviceId;
        this.period = period;
        this.amountArs = amountArs;
        this.status = MercadoPago.PENDING;
        this.createdAt = now;
        this.updatedAt = now;
    }

    /** Copia el estado que devolvió Mercado Pago. */
    void apply(MercadoPago.Preapproval p, Instant now) {
        this.mpPreapprovalId = p.id();
        this.status = p.status();
        if (authorizedAt == null && MercadoPago.AUTHORIZED.equals(p.status())) this.authorizedAt = now;
        if (p.nextPaymentAt() != null) this.nextPaymentAt = p.nextPaymentAt();
        this.updatedAt = now;
    }

    void setRecoveryHash(String hash) {
        this.recoveryHash = hash;
    }

    /** Pasa la suscripción a otro teléfono (recuperación). El código usado deja de servir. */
    void moveTo(UUID newDeviceId, Instant now) {
        this.deviceId = newDeviceId;
        this.recoveryHash = null;
        this.updatedAt = now;
    }

    /**
     * Hasta cuándo se puede arrepentir: 10 días corridos desde que se activó. Vacío si nunca se activó
     * o si ya se arrepintió. Para suscripciones viejas sin authorizedAt, cuenta desde que se creó.
     */
    Optional<Instant> withdrawableUntil() {
        if (withdrawnAt != null || MercadoPago.PENDING.equals(status)) return Optional.empty();
        Instant from = authorizedAt != null ? authorizedAt : createdAt;
        return Optional.of(from.plus(WITHDRAWAL_DAYS));
    }

    /** Se arrepintió: se termina Premium ya mismo y el código de recuperación deja de servir. */
    void withdraw(Instant now) {
        this.withdrawnAt = now;
        this.recoveryHash = null;
        this.updatedAt = now;
    }

    /** ¿Sigue cobrando o puede volver a cobrar? (activa, pausada o esperando el pago) */
    boolean isOpen() {
        return MercadoPago.AUTHORIZED.equals(status) || MercadoPago.PAUSED.equals(status) || MercadoPago.PENDING.equals(status);
    }

    /**
     * ¿Tiene Premium? Sí mientras la suscripción esté activa, y si la canceló, hasta el final del período que ya pagó.
     */
    public boolean grantsPremium(Instant now) {
        if (withdrawnAt != null) return false;
        if (MercadoPago.AUTHORIZED.equals(status)) return true;
        return MercadoPago.CANCELLED.equals(status) && nextPaymentAt != null && now.isBefore(nextPaymentAt);
    }

    public UUID getId() { return id; }
    public UUID getDeviceId() { return deviceId; }
    public BillingPeriod getPeriod() { return period; }
    public BigDecimal getAmountArs() { return amountArs; }
    public String getMpPreapprovalId() { return mpPreapprovalId; }
    public String getStatus() { return status; }
    public Instant getNextPaymentAt() { return nextPaymentAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Instant getWithdrawnAt() { return withdrawnAt; }
    public boolean isPlay() { return PLAY.equals(provider); }
    public String getProvider() { return provider; }
    public String getPlayPurchaseToken() { return playPurchaseToken; }
    public String getPlayProductId() { return playProductId; }
}
