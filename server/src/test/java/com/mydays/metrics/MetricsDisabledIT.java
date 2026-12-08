package com.mydays.metrics;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

/** Sin ADMIN_TOKEN (lo normal hasta que lo configures en Render) el endpoint no existe. */
@SpringBootTest(properties = "app.push.scheduler-enabled=false")
@AutoConfigureMockMvc
class MetricsDisabledIT {
    @Autowired MockMvc mvc;

    @Test
    void sin_token_configurado_responde_404_aunque_manden_algo() throws Exception {
        mvc.perform(get("/api/admin/metrics")).andExpect(status().isNotFound());
        mvc.perform(get("/api/admin/metrics").header("Authorization", "Bearer ")).andExpect(status().isNotFound());
    }
}
