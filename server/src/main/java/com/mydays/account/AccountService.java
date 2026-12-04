package com.mydays.account;

import com.mydays.billing.BillingService;
import com.mydays.device.DeviceRepository;
import com.mydays.pair.PairRepository;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * "Borrar todo" (derecho de supresión): borra del servidor todo lo que hay de un teléfono.
 * - El vínculo de pareja → la base borra en cascada lo compartido (resumen, mensajes, perfiles).
 * - El dispositivo → la base borra en cascada la suscripción push, los avisos programados y el historial de pagos.
 * Antes cancela la suscripción en Mercado Pago: si no se pudiera, NO borramos nada (si no, le seguirían cobrando
 * y ya no tendría cómo cancelarla desde la app).
 */
@Service
public class AccountService {
    private final DeviceRepository devices;
    private final PairRepository pairs;
    private final BillingService billing;

    public AccountService(DeviceRepository devices, PairRepository pairs, BillingService billing) {
        this.devices = devices;
        this.pairs = pairs;
        this.billing = billing;
    }

    @Transactional
    public void deleteEverything(UUID deviceId) {
        billing.cancelBeforeDeletion(deviceId);
        pairs.findByMember(deviceId).ifPresent(pairs::delete);
        pairs.flush(); // primero el vínculo (apunta al dispositivo), después el dispositivo
        devices.deleteById(deviceId);
    }
}
