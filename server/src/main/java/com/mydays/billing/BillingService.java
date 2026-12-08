package com.mydays.billing;

import com.mydays.common.ApiException;
import com.mydays.device.Tokens;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reglas de la suscripción a Premium.
 * Regla de oro: el estado SIEMPRE se le pregunta a Mercado Pago (nunca creemos lo que dice el navegador
 * ni el cuerpo de un webhook, que cualquiera podría falsificar).
 */
@Service
public class BillingService {
    private static final Logger log = LoggerFactory.getLogger(BillingService.class);
    /** Cada cuánto re-consultamos a Mercado Pago una suscripción activa (por si se canceló desde su app). */
    static final Duration REFRESH_EVERY = Duration.ofHours(6);

    private final BillingProperties props;
    private final MercadoPago mp;
    private final SubscriptionRepository subs;
    private final WithdrawalRepository withdrawals;
    private final ExchangeRates rates;
    private final PlayBilling play;
    private final PlayProperties playProps;
    private final Clock clock;

    @SuppressWarnings("java:S107") // son las dependencias del servicio de cobros; agruparlas no lo haría más claro
    BillingService(BillingProperties props, MercadoPago mp, SubscriptionRepository subs, WithdrawalRepository withdrawals,
                   ExchangeRates rates, PlayBilling play, PlayProperties playProps, Clock clock) {
        this.props = props;
        this.play = play;
        this.playProps = playProps;
        this.rates = rates;
        this.mp = mp;
        this.subs = subs;
        this.withdrawals = withdrawals;
        this.clock = clock;
    }

    public record Price(BigDecimal usd, BigDecimal ars) { }

    /** Cobro dentro de la app de Google Play: si está habilitado y los ids de los productos (los precios los da Google). */
    public record PlayInfo(boolean enabled, String monthly, String yearly) { }

    /** rate: la cotización usada (null si no hay ninguna: entonces no se vende). */
    public record Prices(boolean enabled, int trialDays, Price monthly, Price yearly, ExchangeRates.Rate rate, PlayInfo play) { }
    /**
     * Estado del plan. withdrawUntil: hasta cuándo se puede usar el botón de arrepentimiento (null si ya no);
     * withdrawn: si se arrepintió de esta suscripción.
     */
    public record Status(String plan, String status, BillingPeriod period, Instant nextPaymentAt, BigDecimal amountArs,
                         Instant withdrawUntil, boolean withdrawn, String provider) {
        static final Status FREE = new Status("free", null, null, null, null, null, false, null);
    }

    /** Resultado del botón de arrepentimiento: el código de trámite y qué pasó con la plata. */
    public record WithdrawalResult(String code, Withdrawal.Refund refund, BigDecimal refundedArs, Status subscription) { }

    public Prices prices() {
        ExchangeRates.Rate rate = rates.current().orElse(null);
        return new Prices(selling(), props.trialDays(),
                new Price(props.monthlyUsd(), rate == null ? null : props.ars(BillingPeriod.MONTHLY, rate.arsPerUsd())),
                new Price(props.yearlyUsd(), rate == null ? null : props.ars(BillingPeriod.YEARLY, rate.arsPerUsd())),
                rate, new PlayInfo(play.enabled(), playProps.monthlyProduct(), playProps.yearlyProduct()));
    }

    /** La app de Google Play compró o restauró una suscripción: se verifica con Google y queda en este teléfono. */
    @Transactional
    public Status verifyPlay(UUID deviceId, String purchaseToken) {
        Instant now = clock.instant();
        return view(play.verify(deviceId, purchaseToken, now), now);
    }

    /** Aviso de Google Play (RTDN). */
    @Transactional
    public void onPlayNotification(String purchaseToken) {
        play.onNotification(purchaseToken, clock.instant());
    }

    /** Se vende si está Mercado Pago y hay una cotización para pasar el precio a pesos. */
    private boolean selling() {
        return props.enabled() && rates.current().isPresent();
    }

    /** Crea la suscripción en Mercado Pago y devuelve el link para pagar. */
    @Transactional
    public String checkout(UUID deviceId, BillingPeriod period, String email) {
        if (!selling()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "BILLING_DISABLED", "Los pagos todavía no están habilitados");
        }
        BigDecimal amountArs = props.ars(period, rates.current().orElseThrow().arsPerUsd()); // queda fijo en la suscripción
        Instant now = clock.instant();
        List<Subscription> previous = subs.findByDeviceIdOrderByCreatedAtDesc(deviceId);
        if (previous.stream().anyMatch(s -> MercadoPago.AUTHORIZED.equals(s.getStatus()))) {
            throw ApiException.conflict("ALREADY_PREMIUM", "Ya tenés una suscripción activa");
        }
        // La prueba gratis es una sola vez: si ya hubo una suscripción que llegó a activarse, no se repite.
        boolean usedTrial = previous.stream().anyMatch(s -> !MercadoPago.PENDING.equals(s.getStatus()));

        Subscription sub = subs.save(new Subscription(UUID.randomUUID(), deviceId, period, amountArs, now));
        MercadoPago.Preapproval created = mp.create(new MercadoPago.NewPreapproval(
                "My Days Premium (" + period.label + ")", sub.getId().toString(), email.trim(),
                sub.getAmountArs(), period.months, usedTrial ? 0 : props.trialDays(), props.backUrl()));
        sub.apply(created, now);
        if (created.initPoint() == null) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "PAYMENT_PROVIDER_ERROR", "Mercado Pago no devolvió el link de pago");
        }
        return created.initPoint();
    }

    /** Estado del plan de este teléfono. Si hace falta, lo actualiza preguntándole a Mercado Pago. */
    @Transactional
    public Status status(UUID deviceId) {
        Instant now = clock.instant();
        return current(deviceId, now)
                .map(sub -> {
                    boolean stale = MercadoPago.PENDING.equals(sub.getStatus())
                            || (!MercadoPago.CANCELLED.equals(sub.getStatus()) && sub.getUpdatedAt().plus(REFRESH_EVERY).isBefore(now));
                    if (stale) refreshQuietly(sub, now);
                    return view(sub, now);
                })
                .orElse(Status.FREE);
    }

    /** Cancela los próximos cobros. Premium sigue hasta el fin del período ya pagado. */
    @Transactional
    public Status cancel(UUID deviceId) {
        Instant now = clock.instant();
        Subscription sub = current(deviceId, now)
                .filter(s -> MercadoPago.AUTHORIZED.equals(s.getStatus()) || MercadoPago.PAUSED.equals(s.getStatus()))
                .orElseThrow(() -> ApiException.notFound("NO_SUBSCRIPTION", "No hay una suscripción activa para cancelar"));
        if (sub.isPlay()) play.cancel(sub, now);
        else sub.apply(mp.cancel(sub.getMpPreapprovalId()), now);
        return view(sub, now);
    }

    /**
     * Antes de borrar la cuenta: si hay una suscripción que todavía cobra, la cancela en Mercado Pago.
     * Si Mercado Pago falla, la excepción corta el borrado (mejor reintentar que seguir cobrando).
     */
    @Transactional
    public void cancelBeforeDeletion(UUID deviceId) {
        subs.findByDeviceIdOrderByCreatedAtDesc(deviceId).stream()
                .filter(Subscription::isOpen)
                .forEach(s -> {
                    if (s.isPlay() && play.enabled()) play.cancel(s, clock.instant());
                    else if (s.getMpPreapprovalId() != null && props.enabled()) s.apply(mp.cancel(s.getMpPreapprovalId()), clock.instant());
                });
    }

    /**
     * Código para recuperar Premium en otro teléfono (sin cuenta). Se muestra una sola vez: guardamos su hash.
     * Pedir uno nuevo invalida el anterior.
     */
    @Transactional
    public String recoveryCode(UUID deviceId) {
        Instant now = clock.instant();
        Subscription sub = current(deviceId, now)
                .filter(s -> s.grantsPremium(now) || MercadoPago.PAUSED.equals(s.getStatus()))
                .orElseThrow(() -> ApiException.notFound("NO_SUBSCRIPTION", "No hay una suscripción activa"));
        String code = RecoveryCodes.generate();
        sub.setRecoveryHash(hashOf(RecoveryCodes.normalize(code).orElseThrow()));
        return code;
    }

    /**
     * Pasa la suscripción del código a este teléfono. El teléfono anterior vuelve al plan gratis
     * y el código deja de servir. Antes le preguntamos a Mercado Pago si sigue activa.
     */
    @Transactional
    public Status recover(UUID deviceId, String code) {
        Instant now = clock.instant();
        Subscription sub = RecoveryCodes.normalize(code)
                .flatMap(c -> subs.findByRecoveryHash(hashOf(c)))
                .orElseThrow(BillingService::invalidCode);
        if (!sub.getDeviceId().equals(deviceId)) {
            boolean alreadyPremium = subs.findByDeviceIdOrderByCreatedAtDesc(deviceId).stream().anyMatch(s -> s.grantsPremium(now));
            if (alreadyPremium) throw ApiException.conflict("ALREADY_PREMIUM", "Este teléfono ya tiene Premium");
        }
        refreshQuietly(sub, now);
        if (!sub.grantsPremium(now) && !MercadoPago.PAUSED.equals(sub.getStatus())) throw invalidCode();
        sub.moveTo(deviceId, now);
        return view(sub, now);
    }

    /**
     * Botón de arrepentimiento (Ley 24.240 art. 34, Res. 424/2020): dentro de los 10 días corridos desde que
     * se activó, cancela la suscripción en Mercado Pago, devuelve todo lo cobrado y termina Premium ya mismo.
     * Si Mercado Pago no deja cancelar, no cambia nada (la persona reintenta). Si cancela pero la devolución
     * falla, el pedido queda con la devolución PENDIENTE para hacerla a mano (aparece en /api/admin/withdrawals).
     * Pedirlo dos veces devuelve el mismo trámite.
     */
    @Transactional
    public WithdrawalResult withdraw(UUID deviceId) {
        Instant now = clock.instant();
        List<Subscription> all = subs.findByDeviceIdOrderByCreatedAtDesc(deviceId);
        Optional<Subscription> candidate = all.stream().filter(s -> s.withdrawableUntil().isPresent()).findFirst();
        if (candidate.isEmpty()) {
            return all.stream().filter(s -> s.getWithdrawnAt() != null).findFirst()
                    .flatMap(s -> withdrawals.findBySubscriptionId(s.getId()).map(w -> result(w, s, now)))
                    .orElseThrow(() -> ApiException.notFound("NO_SUBSCRIPTION", "No hay una compra de Premium en este teléfono"));
        }
        Subscription sub = candidate.get();
        if (!now.isBefore(sub.withdrawableUntil().orElseThrow())) {
            throw ApiException.conflict("WITHDRAWAL_EXPIRED", "Ya pasaron los 10 días para arrepentirse. Podés cancelar la suscripción.");
        }
        Refunded refunded;
        if (sub.isPlay()) {
            refunded = new Refunded(play.withdraw(sub), BigDecimal.ZERO); // el monto lo devuelve Google, en la moneda de la compra
        } else {
            if (sub.isOpen() && sub.getMpPreapprovalId() != null) sub.apply(mp.cancel(sub.getMpPreapprovalId()), now);
            refunded = refundAll(sub);
        }
        sub.withdraw(now);
        Withdrawal w = withdrawals.save(new Withdrawal(newWithdrawalCode(), sub, refunded.refund(), refunded.amount(), now));
        log.info("Arrepentimiento {}: devolución {}", w.getCode(), w.getRefund());
        return result(w, sub, now);
    }

    private record Refunded(Withdrawal.Refund refund, BigDecimal amount) { }

    private Refunded refundAll(Subscription sub) {
        if (sub.getMpPreapprovalId() == null) return new Refunded(Withdrawal.Refund.NOTHING_CHARGED, BigDecimal.ZERO);
        try {
            List<MercadoPago.Payment> charged = mp.payments(sub.getMpPreapprovalId()).stream().filter(MercadoPago.Payment::charged).toList();
            BigDecimal total = BigDecimal.ZERO;
            for (MercadoPago.Payment p : charged) {
                mp.refund(p.id());
                total = total.add(p.amountArs());
            }
            return new Refunded(charged.isEmpty() ? Withdrawal.Refund.NOTHING_CHARGED : Withdrawal.Refund.REFUNDED, total);
        } catch (ApiException e) {
            log.warn("Devolución pendiente de la suscripción {}: {}", sub.getId(), e.getMessage());
            return new Refunded(Withdrawal.Refund.PENDING, BigDecimal.ZERO);
        }
    }

    private String newWithdrawalCode() {
        String code;
        do {
            code = "ARR-" + RecoveryCodes.groups(8);
        } while (withdrawals.findByCode(code).isPresent());
        return code;
    }

    private static WithdrawalResult result(Withdrawal w, Subscription sub, Instant now) {
        return new WithdrawalResult(w.getCode(), w.getRefund(), w.getRefundedArs(), view(sub, now));
    }

    /** Devoluciones que quedaron pendientes (para hacerlas a mano desde Mercado Pago). */
    @Transactional(readOnly = true)
    public List<Withdrawal> pendingRefunds() {
        return withdrawals.findByRefundOrderByRequestedAtAsc(Withdrawal.Refund.PENDING);
    }

    /** Marca como hecha una devolución pendiente que se hizo a mano. */
    @Transactional
    public Withdrawal markRefunded(String code) {
        Withdrawal w = withdrawals.findByCode(code)
                .orElseThrow(() -> ApiException.notFound("NOT_FOUND", "No existe ese trámite"));
        w.markRefunded(clock.instant());
        return w;
    }

    private static ApiException invalidCode() {
        return ApiException.notFound("RECOVERY_CODE_INVALID", "Ese código no corresponde a una suscripción activa");
    }

    /** El código en minúsculas o con otro formato es el mismo: el hash es siempre del código normalizado. */
    private static String hashOf(String normalizedCode) {
        return Tokens.sha256("recovery:" + normalizedCode);
    }

    /**
     * La suscripción que manda en este teléfono: la que da Premium (o puede volver a darlo) antes que una
     * más nueva que quedó a medio pagar; si no hay ninguna así, la más reciente.
     */
    private Optional<Subscription> current(UUID deviceId, Instant now) {
        List<Subscription> all = subs.findByDeviceIdOrderByCreatedAtDesc(deviceId);
        return all.stream()
                .filter(s -> s.grantsPremium(now) || MercadoPago.PAUSED.equals(s.getStatus()))
                .findFirst()
                .or(() -> all.stream().findFirst());
    }

    /**
     * Aviso de Mercado Pago (webhook): solo trae el id. Volvemos a pedir la suscripción a Mercado Pago
     * con nuestro token, así un aviso falso no puede activar nada.
     */
    @Transactional
    public void onNotification(String preapprovalId) {
        if (preapprovalId == null || preapprovalId.isBlank() || !props.enabled()) return;
        Instant now = clock.instant();
        Optional<Subscription> known = subs.findByMpPreapprovalId(preapprovalId);
        if (known.isPresent()) {
            refreshQuietly(known.get(), now);
            return;
        }
        try {
            MercadoPago.Preapproval p = mp.get(preapprovalId);
            parseUuid(p.externalReference()).flatMap(subs::findById).ifPresent(sub -> sub.apply(p, now));
        } catch (ApiException e) {
            // id desconocido o Mercado Pago caído: lo ignoramos (si era real, Mercado Pago reintenta)
            log.info("Aviso de Mercado Pago ignorado: {}", e.getCode()); // el id viene de afuera: no lo escribimos en el log
        }
    }

    private void refreshQuietly(Subscription sub, Instant now) {
        if (sub.isPlay()) {
            play.refreshQuietly(sub, now);
            return;
        }
        if (sub.getMpPreapprovalId() == null || !props.enabled()) return;
        try {
            sub.apply(mp.get(sub.getMpPreapprovalId()), now);
        } catch (ApiException e) {
            log.warn("No se pudo actualizar la suscripción {}: {}", sub.getId(), e.getMessage()); // usamos la copia guardada
        }
    }

    private static Status view(Subscription sub, Instant now) {
        Instant withdrawUntil = sub.withdrawableUntil().filter(now::isBefore).orElse(null);
        return new Status(sub.grantsPremium(now) ? "premium" : "free", sub.getStatus(), sub.getPeriod(),
                sub.getNextPaymentAt(), sub.getAmountArs(), withdrawUntil, sub.getWithdrawnAt() != null, sub.getProvider());
    }

    private static Optional<UUID> parseUuid(String s) {
        try {
            return Optional.ofNullable(s).map(UUID::fromString);
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
