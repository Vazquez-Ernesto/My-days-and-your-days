-- Métricas anónimas de uso: SOLO totales por día. Sin teléfono, sin IP, sin nada que identifique a nadie.
-- event: active (ella usó la app ese día), active_partner (él), onboarded, plans_view (vio Premium).
-- channel: web o play (de dónde se abrió la app).
CREATE TABLE usage_counts (
    usage_day DATE NOT NULL,
    event    CHARACTER VARYING(32) NOT NULL,
    channel  CHARACTER VARYING(8) NOT NULL,
    total    BIGINT NOT NULL,
    PRIMARY KEY (usage_day, event, channel)
);
