package com.mydays.billing;

import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Configuración de cobros (sección "app.billing" de application.yml).
 * Mercado Pago cobra suscripciones en PESOS: el precio se define en dólares y se convierte con la cotización
 * del dólar oficial, que se actualiza sola (ver {@link ExchangeRates}).
 *
 * @param accessToken token privado de Mercado Pago (variable MP_ACCESS_TOKEN). Vacío = cobros desactivados.
 * @param usdRate     pesos por dólar de respaldo (variable MP_USD_RATE): se usa hasta que llega la cotización
 *                    automática y si la consulta falla.
 * @param rateUrl     de dónde sale la cotización automática (vacío = solo la manual).
 * @param backUrl     a dónde vuelve la persona después de pagar en Mercado Pago (tiene que ser https).
 */
@ConfigurationProperties(prefix = "app.billing")
public record BillingProperties(
        String accessToken,
        BigDecimal usdRate,
        BigDecimal monthlyUsd,
        BigDecimal yearlyUsd,
        int trialDays,
        String backUrl,
        String apiBase,
        String rateUrl) {

    /** ¿Está el token de Mercado Pago? (para vender además hace falta una cotización: ver BillingService). */
    public boolean enabled() {
        return accessToken != null && !accessToken.isBlank();
    }

    /** Precio en dólares del período. */
    public BigDecimal usd(BillingPeriod period) {
        return period == BillingPeriod.YEARLY ? yearlyUsd : monthlyUsd;
    }

    /** Precio en pesos con esa cotización, redondeado a pesos enteros (prolijo en el resumen de la tarjeta). */
    public BigDecimal ars(BillingPeriod period, BigDecimal arsPerUsd) {
        return usd(period).multiply(arsPerUsd).setScale(0, RoundingMode.HALF_UP);
    }
}
