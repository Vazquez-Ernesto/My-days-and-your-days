package com.mydays.metrics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.mydays.billing.FakeMercadoPago;
import com.mydays.billing.MercadoPago;
import com.mydays.support.MutableClock;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Métricas: solo con el token de administración, y solo totales. */
@SpringBootTest(properties = {"app.billing.usd-rate=1500", "app.push.scheduler-enabled=false"})
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class MetricsIT {
    static final String ADMIN = UUID.randomUUID().toString(); // un valor al azar, no una credencial real

    @TestConfiguration
    static class Fakes {
        @Bean @Primary
        MutableClock testClock() { return new MutableClock(Instant.parse("2026-12-08T12:00:00Z")); }

        @Bean @Primary
        FakeMercadoPago fakeMercadoPago() { return new FakeMercadoPago(); }
    }

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) {
        registry.add("app.billing.access-token", () -> UUID.randomUUID().toString());
        registry.add("app.metrics.admin-token", () -> ADMIN);
    }

    @Autowired MockMvc mvc;
    @Autowired FakeMercadoPago mp;

    private MockHttpServletRequestBuilder as(String token, MockHttpServletRequestBuilder req) {
        return req.header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON);
    }

    private String json(MockHttpServletRequestBuilder req) throws Exception {
        return mvc.perform(req).andReturn().getResponse().getContentAsString();
    }

    private String metrics() throws Exception {
        return mvc.perform(as(ADMIN, get("/api/admin/metrics"))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    private static long n(String json, String path) {
        return ((Number) JsonPath.read(json, path)).longValue();
    }

    @Test
    void cuenta_telefonos_parejas_y_suscripciones() throws Exception {
        String before = metrics();

        String ella = JsonPath.read(json(post("/api/devices")), "$.token");
        String el = JsonPath.read(json(post("/api/devices")), "$.token");
        String invite = json(as(ella, post("/api/pairs")));
        mvc.perform(as(el, post("/api/pairs/join")).content("{\"code\":\"" + JsonPath.read(invite, "$.inviteCode") + "\"}"))
                .andExpect(status().isOk());
        String url = JsonPath.read(json(as(ella, post("/api/billing/checkout")).content("{\"period\":\"YEARLY\",\"email\":\"ana@example.com\"}")), "$.checkoutUrl");
        mp.set(url.substring(url.indexOf("preapproval_id=") + 15), MercadoPago.AUTHORIZED, Instant.parse("2027-12-08T12:00:00Z"));
        mvc.perform(as(ella, get("/api/billing/me"))).andExpect(status().isOk()); // refresca el estado desde Mercado Pago

        String after = metrics();
        assertThat(n(after, "$.devices.total") - n(before, "$.devices.total")).isEqualTo(2);
        assertThat(n(after, "$.devices.last7Days") - n(before, "$.devices.last7Days")).isEqualTo(2);
        assertThat(n(after, "$.pairs.active") - n(before, "$.pairs.active")).isEqualTo(1);
        assertThat(n(after, "$.subscriptions.byStatus.authorized") - n(before, "$.subscriptions.byStatus.authorized")).isEqualTo(1);
        assertThat(n(after, "$.subscriptions.yearly") - n(before, "$.subscriptions.yearly")).isEqualTo(1);
        assertThat(n(after, "$.subscriptions.newLast30Days") - n(before, "$.subscriptions.newLast30Days")).isEqualTo(1);
        assertThat(after).doesNotContain("ana@example.com").doesNotContain(ella); // nada personal
    }

    @Test
    void sin_el_token_de_administracion_no_se_ve_nada() throws Exception {
        String ella = JsonPath.read(json(post("/api/devices")), "$.token");
        mvc.perform(get("/api/admin/metrics")).andExpect(status().isUnauthorized());
        mvc.perform(as(ella, get("/api/admin/metrics"))).andExpect(status().isUnauthorized()); // el token de un teléfono no sirve
        mvc.perform(as(ADMIN + "x", get("/api/admin/metrics"))).andExpect(status().isUnauthorized());
    }
}
