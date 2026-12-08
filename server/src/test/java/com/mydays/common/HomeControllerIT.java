package com.mydays.common;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

/** Abrir la raíz del servidor en el navegador lleva a la app, no a una página de error. */
@SpringBootTest(properties = "app.push.scheduler-enabled=false")
@AutoConfigureMockMvc
class HomeControllerIT {
    @Autowired MockMvc mvc;

    @Test
    void la_raiz_redirige_a_la_app() throws Exception {
        mvc.perform(get("/"))
                .andExpect(status().isFound())
                .andExpect(header().string("Location", "https://vazquez-ernesto.github.io/My-days-and-your-days/"));
    }

    @Test
    void una_ruta_desconocida_sigue_siendo_404() throws Exception {
        mvc.perform(get("/no-existe")).andExpect(status().isNotFound());
    }
}
