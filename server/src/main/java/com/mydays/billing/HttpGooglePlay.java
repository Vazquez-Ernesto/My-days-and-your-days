package com.mydays.billing;

import com.mydays.common.ApiException;
import java.security.PrivateKey;
import java.time.Clock;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.json.JsonParserFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClientException;

/**
 * Cliente HTTP real de la Google Play Developer API (androidpublisher v3), con la cuenta de servicio.
 * Solo se usa si están PLAY_PACKAGE_NAME y PLAY_SERVICE_ACCOUNT_JSON.
 */
@Component
class HttpGooglePlay implements GooglePlay {
    private static final Logger log = LoggerFactory.getLogger(HttpGooglePlay.class);
    private final PlayProperties props;
    private final Clock clock;
    private final RestClient http;
    private ServiceAccountToken.Cached token;

    HttpGooglePlay(PlayProperties props, Clock clock) {
        this.props = props;
        this.clock = clock;
        SimpleClientHttpRequestFactory timeouts = new SimpleClientHttpRequestFactory();
        timeouts.setConnectTimeout(10_000);
        timeouts.setReadTimeout(20_000);
        this.http = RestClient.builder().requestFactory(timeouts).build();
    }

    private String base() {
        String api = props.apiBase() == null || props.apiBase().isBlank() ? "https://androidpublisher.googleapis.com" : props.apiBase();
        return api + "/androidpublisher/v3/applications/" + props.packageName() + "/purchases";
    }

    @Override
    public PlaySubscription get(String purchaseToken) {
        try {
            return parse(http.get().uri(base() + "/subscriptionsv2/tokens/{t}", purchaseToken)
                    .header("Authorization", "Bearer " + accessToken()).retrieve().body(Map.class));
        } catch (HttpClientErrorException.BadRequest | HttpClientErrorException.NotFound | HttpClientErrorException.Gone e) {
            throw ApiException.notFound("PURCHASE_NOT_FOUND", "Google Play no reconoce esa compra"); // comprobante inventado o vencido
        } catch (RestClientException e) {
            throw providerError(e);
        }
    }

    @Override
    public void acknowledge(String productId, String purchaseToken) {
        post("/subscriptions/{p}/tokens/{t}:acknowledge", productId, purchaseToken);
    }

    @Override
    public void cancel(String productId, String purchaseToken) {
        post("/subscriptions/{p}/tokens/{t}:cancel", productId, purchaseToken);
    }

    @Override
    public void revoke(String productId, String purchaseToken) {
        post("/subscriptions/{p}/tokens/{t}:revoke", productId, purchaseToken);
    }

    private void post(String path, String productId, String purchaseToken) {
        call(() -> http.post().uri(base() + path, productId, purchaseToken)
                .header("Authorization", "Bearer " + accessToken())
                .contentType(MediaType.APPLICATION_JSON).body(Map.of())
                .retrieve().toBodilessEntity());
    }

    private synchronized String accessToken() {
        Instant now = clock.instant();
        if (token != null && token.validAt(now)) return token.accessToken();
        Map<String, Object> account = JsonParserFactory.getJsonParser().parseMap(props.serviceAccountJson());
        PrivateKey key = ServiceAccountToken.privateKey(String.valueOf(account.get("private_key")));
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer");
        form.add("assertion", ServiceAccountToken.assertion(String.valueOf(account.get("client_email")), key, now));
        Map<?, ?> json = call(() -> http.post().uri(ServiceAccountToken.TOKEN_URL)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form).retrieve().body(Map.class));
        token = ServiceAccountToken.Cached.from(json, clock);
        return token.accessToken();
    }

    private static <T> T call(Supplier<T> request) {
        try {
            return request.get();
        } catch (RestClientException e) {
            throw providerError(e);
        }
    }

    private static ApiException providerError(RestClientException e) {
        log.warn("Google Play respondió con error: {}", e.getMessage());
        return new ApiException(HttpStatus.BAD_GATEWAY, "PAYMENT_PROVIDER_ERROR", "Google Play no respondió bien. Probá de nuevo en un rato.");
    }

    /** Respuesta de purchases.subscriptionsv2.get. */
    static PlaySubscription parse(Map<?, ?> json) {
        if (json == null) throw new ApiException(HttpStatus.BAD_GATEWAY, "PAYMENT_PROVIDER_ERROR", "Respuesta vacía de Google Play");
        String productId = null;
        Instant expiry = null;
        if (json.get("lineItems") instanceof List<?> items) {
            for (Object o : items) {
                if (!(o instanceof Map<?, ?> item)) continue;
                Instant e = instant(item.get("expiryTime"));
                if (expiry == null || (e != null && e.isAfter(expiry))) {
                    expiry = e;
                    productId = item.get("productId") == null ? null : item.get("productId").toString();
                }
            }
        }
        return new PlaySubscription(str(json.get("subscriptionState")), productId, expiry,
                "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED".equals(str(json.get("acknowledgementState"))),
                str(json.get("linkedPurchaseToken")));
    }

    private static String str(Object o) { return o == null ? null : o.toString(); }

    private static Instant instant(Object o) {
        try {
            return o == null ? null : Instant.parse(o.toString());
        } catch (DateTimeParseException e) {
            return null;
        }
    }
}
