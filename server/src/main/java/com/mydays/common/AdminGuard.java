package com.mydays.common;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Protege los endpoints de administración (/api/admin/...) con el ADMIN_TOKEN de Render.
 * Sin ADMIN_TOKEN, esos endpoints "no existen" (404).
 */
@Component
public class AdminGuard {
    private final byte[] adminToken;

    public AdminGuard(@Value("${app.metrics.admin-token:}") String adminToken) {
        this.adminToken = adminToken.getBytes(StandardCharsets.UTF_8);
    }

    /** Recibe el header Authorization ("Bearer &lt;ADMIN_TOKEN&gt;") y corta si no es el token. */
    public void check(String authorizationHeader) {
        if (adminToken.length == 0) throw ApiException.notFound("NOT_FOUND", "No existe");
        String given = authorizationHeader != null && authorizationHeader.startsWith("Bearer ")
                ? authorizationHeader.substring(7).trim() : "";
        // comparación en tiempo constante: no se puede adivinar el token midiendo cuánto tarda la respuesta
        if (!MessageDigest.isEqual(adminToken, given.getBytes(StandardCharsets.UTF_8))) {
            throw ApiException.unauthorized("Token de administración inválido");
        }
    }
}
