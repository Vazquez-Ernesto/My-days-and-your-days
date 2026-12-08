package com.mydays.metrics;

import com.mydays.usage.UsageService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Cuentas simples para saber si la app crece y si Premium se vende (conversión, bajas).
 * Ojo: solo cuenta teléfonos que usaron el servidor (modo pareja, notificaciones o pagos):
 * quien usa la app sola, sin servidor, no deja rastro. Es a propósito.
 */
@Service
public class MetricsService {
    private final JdbcTemplate db;
    private final Clock clock;

    public MetricsService(JdbcTemplate db, Clock clock) {
        this.db = db;
        this.clock = clock;
    }

    public record Devices(long total, long last7Days, long last30Days, long withNotifications) { }
    public record Pairs(long active, long pendingInvites) { }
    public record Subscriptions(Map<String, Long> byStatus, long monthly, long yearly, long newLast30Days, long cancelledLast30Days,
                                long withdrawalsLast30Days, long pendingRefunds) { }
    /**
     * Embudo de los últimos 30 días, con las métricas anónimas de la app (solo de quien no las apagó):
     * días-teléfono de uso de ella y de él, bienvenidas completadas, veces que se abrió Premium,
     * cuántos empezaron a pagar y cuántas suscripciones se activaron. byChannel separa web y Google Play.
     */
    public record Funnel(long activeDays, long activePartnerDays, double activePerDayLast7, long onboarded, long plansViews,
                         long checkoutsStarted, long activated, Map<String, Map<String, Long>> byChannel) { }
    public record Metrics(Instant at, Devices devices, Pairs pairs, Subscriptions subscriptions, Funnel funnel) { }

    @Transactional(readOnly = true)
    public Metrics metrics() {
        Instant now = clock.instant();
        OffsetDateTime d7 = at(now.minus(Duration.ofDays(7)));
        OffsetDateTime d30 = at(now.minus(Duration.ofDays(30)));

        Devices devices = new Devices(
                count("select count(*) from devices"),
                count("select count(*) from devices where created_at >= ?", d7),
                count("select count(*) from devices where created_at >= ?", d30),
                count("select count(*) from push_subscriptions"));
        Pairs pairs = new Pairs(
                count("select count(*) from pairs where partner_device_id is not null"),
                count("select count(*) from pairs where partner_device_id is null and invite_expires_at > ?", at(now)));

        Map<String, Long> byStatus = new LinkedHashMap<>();
        for (String s : new String[] {"pending", "authorized", "paused", "cancelled"}) byStatus.put(s, 0L);
        db.query("select status, count(*) from subscriptions group by status",
                rs -> { byStatus.put(rs.getString(1), rs.getLong(2)); });
        Subscriptions subs = new Subscriptions(byStatus,
                count("select count(*) from subscriptions where status = 'authorized' and billing_period = 'MONTHLY'"),
                count("select count(*) from subscriptions where status = 'authorized' and billing_period = 'YEARLY'"),
                count("select count(*) from subscriptions where created_at >= ?", d30),
                count("select count(*) from subscriptions where status = 'cancelled' and updated_at >= ?", d30),
                count("select count(*) from withdrawals where requested_at >= ?", d30),
                count("select count(*) from withdrawals where refund_status = 'PENDING'"));
        return new Metrics(now, devices, pairs, subs, funnel(now, d30));
    }

    private Funnel funnel(Instant now, OffsetDateTime d30) {
        LocalDate today = LocalDate.ofInstant(now, UsageService.ARGENTINA);
        LocalDate from30 = today.minusDays(29);
        LocalDate from7 = today.minusDays(6);
        Map<String, Map<String, Long>> byChannel = new TreeMap<>();
        db.query("select event, channel, sum(total) from usage_counts where usage_day >= ? group by event, channel",
                rs -> { byChannel.computeIfAbsent(rs.getString(1), k -> new TreeMap<>()).put(rs.getString(2), rs.getLong(3)); }, from30);
        long active7 = count("select coalesce(sum(total), 0) from usage_counts where event = 'active' and usage_day >= ?", from7);
        return new Funnel(total(byChannel, "active"), total(byChannel, "active_partner"),
                Math.round(active7 / 7.0 * 10) / 10.0, total(byChannel, "onboarded"), total(byChannel, "plans_view"),
                count("select count(*) from subscriptions where created_at >= ?", d30),
                count("select count(*) from subscriptions where authorized_at >= ?", d30),
                byChannel);
    }

    private static long total(Map<String, Map<String, Long>> byChannel, String event) {
        return byChannel.getOrDefault(event, Map.of()).values().stream().mapToLong(Long::longValue).sum();
    }

    private static OffsetDateTime at(Instant i) {
        return i.atOffset(ZoneOffset.UTC);
    }

    private long count(String sql, Object... args) {
        Long n = db.queryForObject(sql, Long.class, args);
        return n == null ? 0 : n;
    }
}
