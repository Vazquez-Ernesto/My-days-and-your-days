package com.mydays.common;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

/** El ping de GitHub y el chequeo de Render usan /actuator/health/liveness, que no depende de la base. */
@SpringBootTest(properties = {"app.push.scheduler-enabled=false", "management.endpoint.health.show-components=always"})
@AutoConfigureMockMvc
class HealthIT {
    @Autowired MockMvc mvc;

    @Test
    void liveness_solo_mira_si_el_servidor_esta_vivo_sin_la_base() throws Exception {
        mvc.perform(get("/actuator/health/liveness"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.components.livenessState").exists())
                .andExpect(jsonPath("$.components.db").doesNotExist()); // la base no participa
        mvc.perform(get("/actuator/health"))
                .andExpect(jsonPath("$.components.db").exists()); // el chequeo completo sí (para diagnosticar a mano)
    }
}
