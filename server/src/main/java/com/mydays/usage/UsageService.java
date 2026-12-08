package com.mydays.usage;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * Métricas anónimas: la app avisa "pasó esto" sin decir quién, y acá solo se suma 1 al total del día.
 * Para que nadie infle los números, cada IP puede mandar pocos avisos por hora (la IP se usa en memoria
 * para ese límite y nunca se guarda ni se escribe en el log).
 */
@Service
public class UsageService {
    public static final Set<String> EVENTS = Set.of("active", "active_partner", "onboarded", "plans_view");
    public static final Set<String> CHANNELS = Set.of("web", "play");
    static final int MAX_PER_HOUR = 30;
    public static final ZoneId ARGENTINA = ZoneId.of("America/Argentina/Buenos_Aires");

    private final JdbcTemplate db;
    private final Clock clock;
    private final Map<String, AtomicInteger> perIp = new ConcurrentHashMap<>();
    private volatile Instant windowStart;

    public UsageService(JdbcTemplate db, Clock clock) {
        this.db = db;
        this.clock = clock;
        this.windowStart = clock.instant();
    }

    /** Suma 1. Devuelve false si el aviso no vale (evento desconocido) o si esa IP ya mandó demasiados. */
    public boolean count(String event, String channel, String ip) {
        if (!EVENTS.contains(event) || !CHANNELS.contains(channel)) return false;
        if (!allow(ip)) return false;
        LocalDate day = LocalDate.ofInstant(clock.instant(), ARGENTINA);
        if (increment(day, event, channel) == 0) {
            try {
                db.update("insert into usage_counts (usage_day, event, channel, total) values (?, ?, ?, 1)", day, event, channel);
            } catch (DuplicateKeyException e) {
                increment(day, event, channel); // otro aviso lo insertó al mismo tiempo
            }
        }
        return true;
    }

    private int increment(LocalDate day, String event, String channel) {
        return db.update("update usage_counts set total = total + 1 where usage_day = ? and event = ? and channel = ?", day, event, channel);
    }

    private boolean allow(String ip) {
        Instant now = clock.instant();
        if (now.isAfter(windowStart.plus(Duration.ofHours(1)))) {
            perIp.clear();
            windowStart = now;
        }
        return perIp.computeIfAbsent(ip == null ? "?" : ip, k -> new AtomicInteger()).incrementAndGet() <= MAX_PER_HOUR;
    }
}
