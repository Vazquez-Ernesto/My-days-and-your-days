package com.mydays.billing;

import com.mydays.common.ApiException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.Map;
import org.springframework.boot.json.JsonParserFactory;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Notificaciones en tiempo real de Google Play (RTDN), que llegan por Google Cloud Pub/Sub (suscripción "push").
 * Cuerpo: { "message": { "data": base64({ "subscriptionNotification": { "purchaseToken": ... } }) } }.
 * La URL lleva ?token=PLAY_RTDN_TOKEN para descartar avisos de cualquiera; igual, el estado se le pide a Google.
 */
@RestController
@RequestMapping("/api/billing/play/rtdn")
public class PlayNotificationController {
    private final BillingService billing;
    private final PlayProperties props;

    public PlayNotificationController(BillingService billing, PlayProperties props) {
        this.billing = billing;
        this.props = props;
    }

    @PostMapping
    public Map<String, Boolean> notify(@RequestParam(name = "token", required = false) String token,
                                       @RequestBody(required = false) Map<String, Object> body) {
        String expected = props.rtdnToken() == null ? "" : props.rtdnToken();
        if (expected.isBlank() || token == null
                || !MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), token.getBytes(StandardCharsets.UTF_8))) {
            throw ApiException.unauthorized("Aviso de Google Play no autorizado");
        }
        billing.onPlayNotification(purchaseToken(body));
        return Map.of("received", true); // 200: si no, Pub/Sub reintenta
    }

    /** El comprobante de compra que trae el aviso, o null (avisos de prueba, compras únicas, datos rotos). */
    static String purchaseToken(Map<String, Object> body) {
        if (body == null || !(body.get("message") instanceof Map<?, ?> message) || message.get("data") == null) return null;
        try {
            String json = new String(Base64.getDecoder().decode(message.get("data").toString()), StandardCharsets.UTF_8);
            Map<String, Object> notification = JsonParserFactory.getJsonParser().parseMap(json);
            if (notification.get("subscriptionNotification") instanceof Map<?, ?> sub && sub.get("purchaseToken") != null) {
                return sub.get("purchaseToken").toString();
            }
        } catch (IllegalArgumentException e) { // base64 o JSON roto (JsonParseException también es IllegalArgumentException)
            return null;
        }
        return null;
    }
}
