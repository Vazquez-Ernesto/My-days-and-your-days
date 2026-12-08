-- Botón de arrepentimiento (Ley 24.240 art. 34 y Res. 424/2020): 10 días corridos desde la contratación.
-- authorized_at: cuándo se activó la suscripción (desde ahí cuentan los 10 días; si falta, se usa created_at).
-- withdrawn_at: cuándo se arrepintió (Premium termina en ese momento, aunque Mercado Pago diga otra fecha).
ALTER TABLE subscriptions ADD COLUMN authorized_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE subscriptions ADD COLUMN withdrawn_at TIMESTAMP WITH TIME ZONE;

-- (CHARACTER VARYING = VARCHAR en PostgreSQL y H2; así lo escribimos para que Sonar no lo tome por Oracle.)
-- Cada pedido de arrepentimiento, con su código de trámite. Sin clave foránea a propósito: si la persona
-- después borra todo, el pedido queda para poder terminar una devolución pendiente. No tiene datos personales.
CREATE TABLE withdrawals (
    id                 UUID PRIMARY KEY,
    code               CHARACTER VARYING(16) NOT NULL UNIQUE,     -- código de trámite que ve la persona (ARR-XXXX-XXXX)
    subscription_id    UUID NOT NULL UNIQUE,
    mp_preapproval_id  CHARACTER VARYING(64),
    refund_status      CHARACTER VARYING(16) NOT NULL,            -- NOTHING_CHARGED | REFUNDED | PENDING
    refunded_ars       NUMERIC(12, 2) NOT NULL,
    requested_at       TIMESTAMP WITH TIME ZONE NOT NULL,
    refunded_at        TIMESTAMP WITH TIME ZONE
);
CREATE INDEX withdrawals_pending ON withdrawals (refund_status, requested_at);
