package com.mydays.billing;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

class ExchangeRatesTest {
    static final Instant NOW = Instant.parse("2026-12-08T12:00:00Z");
    final AtomicReference<Object> next = new AtomicReference<>(Optional.empty());

    /** Fuente falsa: devuelve lo que diga el test, o explota si le pasamos una excepción. */
    final RateSource source = () -> {
        if (next.get() instanceof RuntimeException e) throw e;
        @SuppressWarnings("unchecked") Optional<BigDecimal> v = (Optional<BigDecimal>) next.get();
        return v;
    };

    private ExchangeRates rates(String manual) {
        BillingProperties props = new BillingProperties("tok", manual == null ? null : new BigDecimal(manual),
                new BigDecimal("2.99"), new BigDecimal("19.99"), 7, "https://x", "https://api", "https://rate");
        return new ExchangeRates(props, source, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    private void llega(String value) {
        next.set(Optional.of(new BigDecimal(value)));
    }

    @Test
    void arranca_con_la_manual_y_se_actualiza_sola() {
        ExchangeRates r = rates("1450");
        assertThat(r.current()).get().extracting(ExchangeRates.Rate::source).isEqualTo("manual");
        llega("1475.5");
        r.refresh();
        assertThat(r.current()).get().isEqualTo(new ExchangeRates.Rate(new BigDecimal("1475.5"), "oficial", NOW));
    }

    @Test
    void sin_manual_espera_la_automatica() {
        ExchangeRates r = rates(null);
        assertThat(r.current()).isEmpty();
        r.refresh(); // no hay nada configurado
        assertThat(r.current()).isEmpty();
        llega("1450");
        r.refresh();
        assertThat(r.current()).isPresent();
    }

    @Test
    void si_la_consulta_falla_o_trae_algo_raro_sigue_con_la_ultima() {
        ExchangeRates r = rates("1450");
        next.set(new IllegalStateException("dolarapi caído"));
        r.refresh();
        llega("14500"); // un cero de más
        r.refresh();
        llega("700");   // la mitad
        r.refresh();
        llega("0");
        r.refresh();
        assertThat(r.current()).get().extracting(ExchangeRates.Rate::arsPerUsd).isEqualTo(new BigDecimal("1450"));
    }

    @Test
    void lee_la_respuesta_de_dolarapi() {
        assertThat(HttpRateSource.parse(Map.of("compra", 1405, "venta", 1455, "casa", "oficial"))).contains(new BigDecimal("1455"));
        assertThat(HttpRateSource.parse(Map.of("venta", "1455.50"))).contains(new BigDecimal("1455.50"));
        assertThat(HttpRateSource.parse(Map.of("venta", "n/d"))).isEmpty();
        assertThat(HttpRateSource.parse(Map.of())).isEmpty();
        assertThat(HttpRateSource.parse(null)).isEmpty();
    }
}
