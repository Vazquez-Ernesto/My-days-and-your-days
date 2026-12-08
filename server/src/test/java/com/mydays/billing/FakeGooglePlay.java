package com.mydays.billing;

import com.mydays.common.ApiException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;

/** Google Play de mentira: el test decide qué compras existen y en qué estado están. */
public class FakeGooglePlay implements GooglePlay {
    private final Map<String, PlaySubscription> byToken = new HashMap<>();
    public final List<String> acknowledged = new ArrayList<>();
    public final List<String> canceled = new ArrayList<>();
    public final List<String> revoked = new ArrayList<>();
    public boolean revokeDown = false;

    /** Simula una compra (o un cambio de estado) en Google Play. */
    public synchronized void set(String token, String state, String productId, Instant expiry, boolean ack) {
        byToken.put(token, new PlaySubscription(state, productId, expiry, ack, null));
    }

    @Override
    public synchronized PlaySubscription get(String token) {
        PlaySubscription p = byToken.get(token);
        if (p == null) throw ApiException.notFound("PURCHASE_NOT_FOUND", "no existe");
        return p;
    }

    @Override
    public synchronized void acknowledge(String productId, String token) {
        acknowledged.add(token);
        PlaySubscription p = get(token);
        byToken.put(token, new PlaySubscription(p.state(), p.productId(), p.expiryTime(), true, null));
    }

    @Override
    public synchronized void cancel(String productId, String token) {
        canceled.add(token);
        PlaySubscription p = get(token);
        byToken.put(token, new PlaySubscription(CANCELED, p.productId(), p.expiryTime(), p.acknowledged(), null));
    }

    @Override
    public synchronized void revoke(String productId, String token) {
        if (revokeDown) throw new ApiException(HttpStatus.BAD_GATEWAY, "PAYMENT_PROVIDER_ERROR", "no deja devolver");
        revoked.add(token);
        PlaySubscription p = get(token);
        byToken.put(token, new PlaySubscription(EXPIRED, p.productId(), p.expiryTime(), p.acknowledged(), null));
    }
}
