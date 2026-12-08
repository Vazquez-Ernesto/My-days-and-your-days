package com.mydays.billing;

import java.math.BigDecimal;
import java.util.Map;
import java.util.Optional;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Dólar oficial (Banco Nación, venta) de https://dolarapi.com/v1/dolares/oficial, que responde
 * { "compra": 1405, "venta": 1455, "fechaActualizacion": "..." }. Gratis y sin clave.
 * Con app.billing.rate-url vacío no consulta nada (queda la cotización manual).
 */
@Component
class HttpRateSource implements RateSource {
    private final String url;
    private final RestClient http;

    HttpRateSource(BillingProperties props) {
        this.url = props.rateUrl();
        SimpleClientHttpRequestFactory timeouts = new SimpleClientHttpRequestFactory();
        timeouts.setConnectTimeout(10_000);
        timeouts.setReadTimeout(10_000);
        this.http = RestClient.builder().requestFactory(timeouts).build();
    }

    @Override
    public Optional<BigDecimal> fetch() {
        if (url == null || url.isBlank()) return Optional.empty();
        return parse(http.get().uri(url).retrieve().body(Map.class));
    }

    static Optional<BigDecimal> parse(Map<?, ?> json) {
        if (json == null || json.get("venta") == null) return Optional.empty();
        try {
            return Optional.of(new BigDecimal(json.get("venta").toString()));
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
    }
}
