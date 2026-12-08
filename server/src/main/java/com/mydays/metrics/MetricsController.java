package com.mydays.metrics;

import com.mydays.common.ApiException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.beans.factory.annotation.Value;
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
    private final byte[] adminToken;

    public MetricsController(MetricsService service, @Value("${app.metrics.admin-token:}") String adminToken) {
        this.service = service;
        this.adminToken = adminToken.getBytes(StandardCharsets.UTF_8);
    }

    /** GET /api/admin/metrics con "Authorization: Bearer &lt;ADMIN_TOKEN&gt;". */
    @GetMapping("/metrics")
    public MetricsService.Metrics metrics(@RequestHeader(value = "Authorization", required = false) String header) {
        if (adminToken.length == 0) throw ApiException.notFound("NOT_FOUND", "No existe");
        String given = header != null && header.startsWith("Bearer ") ? header.substring(7).trim() : "";
        // comparación en tiempo constante: no se puede adivinar el token midiendo cuánto tarda la respuesta
        if (!MessageDigest.isEqual(adminToken, given.getBytes(StandardCharsets.UTF_8))) {
            throw ApiException.unauthorized("Token de administración inválido");
        }
        return service.metrics();
    }
}
