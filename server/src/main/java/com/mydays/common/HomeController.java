package com.mydays.common;

import java.net.URI;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * El servidor es solo la API: si alguien abre la raíz en el navegador (por ejemplo, desde el panel
 * de Render o de Mercado Pago), lo mandamos a la app en vez de mostrar la página de error 404.
 */
@RestController
public class HomeController {
    private final URI webUrl;

    public HomeController(@Value("${app.web-url}") String webUrl) {
        this.webUrl = URI.create(webUrl);
    }

    @GetMapping("/")
    public ResponseEntity<Void> home() {
        return ResponseEntity.status(HttpStatus.FOUND).location(webUrl).build();
    }
}
