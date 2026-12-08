package com.mydays.usage;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mydays.support.MutableClock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** Métricas anónimas: se suman totales por día, sin token, y el panel de métricas arma el embudo. */
@SpringBootTest(properties = "app.push.scheduler-enabled=false")
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class UsageIT {
    static final String ADMIN = UUID.randomUUID().toString(); // un valor al azar, no una credencial real

    @TestConfiguration
    static class Fakes {
        @Bean @Primary
        MutableClock testClock() { return new MutableClock(Instant.parse("2026-12-08T15:00:00Z")); }
    }

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) {
        registry.add("app.metrics.admin-token", () -> ADMIN);
    }

    @Autowired MockMvc mvc;
    @Autowired MutableClock clock;
    @Autowired JdbcTemplate db;

    /** La base de los tests es compartida (H2 en memoria): cada test arranca sin conteos (solo en tests). */
    @BeforeEach
    void sinConteos() {
        db.update("delete from usage_counts");
    }

    private ResultActions avisar(String event, String channel, String ip) throws Exception {
        return mvc.perform(post("/api/usage").contentType(MediaType.APPLICATION_JSON)
                .header("X-Forwarded-For", ip + ", 10.0.0.1")
                .content("{\"event\":\"" + event + "\",\"channel\":\"" + channel + "\"}"));
    }

    private ResultActions metricas() throws Exception {
        return mvc.perform(get("/api/admin/metrics").header("Authorization", "Bearer " + ADMIN));
    }

    @Test
    void suma_totales_por_dia_y_arma_el_embudo() throws Exception {
        avisar("active", "web", "1.1.1.1").andExpect(status().isNoContent());
        avisar("active", "web", "2.2.2.2");
        avisar("active", "play", "3.3.3.3");
        avisar("active_partner", "web", "1.1.1.1");
        avisar("onboarded", "web", "2.2.2.2");
        avisar("plans_view", "play", "3.3.3.3");
        clock.advance(Duration.ofDays(1));
        avisar("active", "web", "1.1.1.1");

        metricas()
                .andExpect(jsonPath("$.funnel.activeDays").value(4))
                .andExpect(jsonPath("$.funnel.activePartnerDays").value(1))
                .andExpect(jsonPath("$.funnel.activePerDayLast7").value(0.6)) // 4 en 7 días
                .andExpect(jsonPath("$.funnel.onboarded").value(1))
                .andExpect(jsonPath("$.funnel.plansViews").value(1))
                .andExpect(jsonPath("$.funnel.checkoutsStarted").isNumber()) // sale de las suscripciones (BillingFlowIT)
                .andExpect(jsonPath("$.funnel.byChannel.active.web").value(3))
                .andExpect(jsonPath("$.funnel.byChannel.active.play").value(1));

        clock.advance(Duration.ofDays(31)); // fuera de la ventana de 30 días
        metricas().andExpect(jsonPath("$.funnel.activeDays").value(0));
    }

    @Test
    void no_cuenta_basura_ni_rafagas_y_no_dice_por_que() throws Exception {
        avisar("hackeado", "web", "4.4.4.4").andExpect(status().isNoContent());
        avisar("active", "ios", "4.4.4.4").andExpect(status().isNoContent());
        for (int i = 0; i < UsageService.MAX_PER_HOUR + 10; i++) avisar("plans_view", "web", "5.5.5.5");
        metricas()
                .andExpect(jsonPath("$.funnel.plansViews").value(UsageService.MAX_PER_HOUR))
                .andExpect(jsonPath("$.funnel.byChannel.hackeado").doesNotExist());

        clock.advance(Duration.ofMinutes(61)); // pasó la hora: puede volver a mandar
        avisar("plans_view", "web", "5.5.5.5");
        metricas().andExpect(jsonPath("$.funnel.plansViews").value(UsageService.MAX_PER_HOUR + 1));

        mvc.perform(post("/api/usage").contentType(MediaType.APPLICATION_JSON).content("{\"event\":\"\"}"))
                .andExpect(status().isBadRequest());
    }
}
