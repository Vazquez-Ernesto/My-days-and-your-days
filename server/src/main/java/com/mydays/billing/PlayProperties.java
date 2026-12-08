package com.mydays.billing;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Cobros dentro de la app de Google Play (sección "app.play" de application.yml).
 *
 * @param packageName        id de la app en Play (variable PLAY_PACKAGE_NAME), ej. io.github.vazquez_ernesto.twa
 * @param serviceAccountJson JSON de la cuenta de servicio con acceso a la Play Developer API (PLAY_SERVICE_ACCOUNT_JSON)
 * @param monthlyProduct     id del producto de suscripción mensual en Play Console
 * @param yearlyProduct      id del producto de suscripción anual en Play Console
 * @param rtdnToken          secreto que va en la URL de las notificaciones de Play (PLAY_RTDN_TOKEN)
 */
@ConfigurationProperties(prefix = "app.play")
public record PlayProperties(
        String packageName,
        String serviceAccountJson,
        String monthlyProduct,
        String yearlyProduct,
        String rtdnToken,
        String apiBase) {

    public boolean enabled() {
        return packageName != null && !packageName.isBlank() && serviceAccountJson != null && !serviceAccountJson.isBlank();
    }

    /** El período del producto, o null si no es uno nuestro. */
    public BillingPeriod periodOf(String productId) {
        if (productId == null) return null;
        if (productId.equals(monthlyProduct)) return BillingPeriod.MONTHLY;
        if (productId.equals(yearlyProduct)) return BillingPeriod.YEARLY;
        return null;
    }
}
