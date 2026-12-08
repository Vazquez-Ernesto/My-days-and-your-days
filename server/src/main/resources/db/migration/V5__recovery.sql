-- Recuperar Premium en otro teléfono sin crear una cuenta: guardamos solo el hash (SHA-256) del código.
-- Generar un código nuevo reemplaza al anterior; usarlo lo borra (sirve una sola vez).
ALTER TABLE subscriptions ADD COLUMN recovery_hash VARCHAR(64);
CREATE UNIQUE INDEX subscriptions_recovery ON subscriptions (recovery_hash);
