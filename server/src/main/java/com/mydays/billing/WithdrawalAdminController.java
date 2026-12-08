package com.mydays.billing;

import com.mydays.common.AdminGuard;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Devoluciones del botón de arrepentimiento que Mercado Pago no pudo hacer solo.
 * Se hacen a mano en el panel de Mercado Pago (buscando la suscripción por su id) y después se marcan acá.
 */
@RestController
@RequestMapping("/api/admin/withdrawals")
public class WithdrawalAdminController {
    private final BillingService billing;
    private final AdminGuard admin;

    public WithdrawalAdminController(BillingService billing, AdminGuard admin) {
        this.billing = billing;
        this.admin = admin;
    }

    public record Pending(String code, Instant requestedAt, String mpPreapprovalId, Withdrawal.Refund refund, BigDecimal refundedArs) {
        static Pending of(Withdrawal w) {
            return new Pending(w.getCode(), w.getRequestedAt(), w.getMpPreapprovalId(), w.getRefund(), w.getRefundedArs());
        }
    }

    /** GET /api/admin/withdrawals: las devoluciones pendientes, la más vieja primero. */
    @GetMapping
    public List<Pending> pending(@RequestHeader(value = "Authorization", required = false) String header) {
        admin.check(header);
        return billing.pendingRefunds().stream().map(Pending::of).toList();
    }

    /** POST /api/admin/withdrawals/{code}/refunded: ya la devolví a mano. */
    @PostMapping("/{code}/refunded")
    public Pending refunded(@RequestHeader(value = "Authorization", required = false) String header, @PathVariable String code) {
        admin.check(header);
        return Pending.of(billing.markRefunded(code));
    }
}
