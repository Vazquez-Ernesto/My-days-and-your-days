package com.mydays.metrics;

import com.mydays.common.AdminGuard;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Métricas del negocio, solo para quien administra la app (variable ADMIN_TOKEN en Render).
 * Sin ADMIN_TOKEN el endpoint "no existe" (404). Devuelve solo totales: ningún dato de nadie.
 */
@RestController
@RequestMapping("/api/admin")
public class MetricsController {
    private final MetricsService service;
    private final AdminGuard admin;

    public MetricsController(MetricsService service, AdminGuard admin) {
        this.service = service;
        this.admin = admin;
    }

    /** GET /api/admin/metrics con "Authorization: Bearer &lt;ADMIN_TOKEN&gt;". */
    @GetMapping("/metrics")
    public MetricsService.Metrics metrics(@RequestHeader(value = "Authorization", required = false) String header) {
        admin.check(header);
        return service.metrics();
    }
}
