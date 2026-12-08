-- Suscripciones compradas dentro de la app de Google Play (Play Billing), en la misma tabla que las de Mercado Pago.
-- provider: mercadopago | play. En Play el precio lo pone Google en la moneda de cada país: amount_ars queda vacío.
-- play_purchase_token: el comprobante de compra de Google (con él se consulta el estado a la Play Developer API).
ALTER TABLE subscriptions ADD COLUMN provider CHARACTER VARYING(16) DEFAULT 'mercadopago' NOT NULL;
ALTER TABLE subscriptions ADD COLUMN play_purchase_token CHARACTER VARYING(512);
ALTER TABLE subscriptions ADD COLUMN play_product_id CHARACTER VARYING(64);
ALTER TABLE subscriptions ALTER COLUMN amount_ars DROP NOT NULL;
CREATE UNIQUE INDEX subscriptions_play_token ON subscriptions (play_purchase_token);
