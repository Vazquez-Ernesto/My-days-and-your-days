package com.mydays.billing;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Cotización del dólar para pasar los precios a pesos. Arranca con MP_USD_RATE (manual, de respaldo) y se
 * actualiza sola con el dólar oficial (al arrancar y cada 6 horas). Si la consulta falla, sigue con la última.
 * Control contra datos rotos: una cotización nueva que se aleje más de 50% de la anterior se ignora (y se avisa
 * en el log); si fue una devaluación de verdad, se carga a mano en MP_USD_RATE y se reinicia el servidor.
 */
@Component
public class ExchangeRates {
    private static final Logger log = LoggerFactory.getLogger(ExchangeRates.class);
    static final BigDecimal MAX_DOWN = new BigDecimal("0.67");
    static final BigDecimal MAX_UP = new BigDecimal("1.5");

    /** Pesos por dólar, de dónde salió ("oficial" o "manual") y cuándo se consultó (null si es manual). */
    public record Rate(BigDecimal arsPerUsd, String source, Instant updatedAt) { }

    private final RateSource source;
    private final Clock clock;
    private final AtomicReference<Rate> current = new AtomicReference<>();

    public ExchangeRates(BillingProperties props, RateSource source, Clock clock) {
        this.source = source;
        this.clock = clock;
        if (props.usdRate() != null && props.usdRate().signum() > 0) current.set(new Rate(props.usdRate(), "manual", null));
    }

    public Optional<Rate> current() {
        return Optional.ofNullable(current.get());
    }

    @Scheduled(initialDelayString = "${app.billing.rate-initial-delay:PT10S}", fixedDelayString = "${app.billing.rate-every:PT6H}")
    public void refresh() {
        Optional<BigDecimal> fetched;
        try {
            fetched = source.fetch();
        } catch (RuntimeException e) {
            log.warn("No se pudo consultar la cotización del dólar: {}", e.getMessage());
            return;
        }
        fetched.ifPresent(this::accept);
    }

    private void accept(BigDecimal value) {
        Rate before = current.get();
        if (value.signum() <= 0) return;
        if (before != null && !plausible(before.arsPerUsd(), value)) {
            log.warn("Cotización ignorada: {} se aleja demasiado de {}. Si es real, cargala en MP_USD_RATE.", value, before.arsPerUsd());
            return;
        }
        current.set(new Rate(value, "oficial", clock.instant()));
    }

    static boolean plausible(BigDecimal before, BigDecimal value) {
        return value.compareTo(before.multiply(MAX_DOWN)) >= 0 && value.compareTo(before.multiply(MAX_UP)) <= 0;
    }
}
