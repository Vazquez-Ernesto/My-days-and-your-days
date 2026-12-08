package com.mydays.metrics;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.Map;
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
    public record Metrics(Instant at, Devices devices, Pairs pairs, Subscriptions subscriptions) { }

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
        return new Metrics(now, devices, pairs, subs);
    }

    private static OffsetDateTime at(Instant i) {
        return i.atOffset(ZoneOffset.UTC);
    }

    private long count(String sql, Object... args) {
        Long n = db.queryForObject(sql, Long.class, args);
        return n == null ? 0 : n;
    }
}
