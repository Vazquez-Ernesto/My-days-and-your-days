package com.mydays.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.mydays.billing.FakeMercadoPago;
import com.mydays.billing.MercadoPago;
import com.mydays.push.EcKeys;
import com.mydays.support.MutableClock;
import java.security.interfaces.ECPublicKey;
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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** "Borrar todo": no tiene que quedar NADA de ese teléfono en el servidor (y no se le puede seguir cobrando). */
@SpringBootTest(properties = {"app.billing.usd-rate=1500", "app.push.scheduler-enabled=false"})
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class AccountDeletionIT {

    @TestConfiguration
    static class Fakes {
        @Bean @Primary
        MutableClock testClock() { return new MutableClock(Instant.parse("2026-12-02T12:00:00Z")); }

        @Bean @Primary
        FakeMercadoPago fakeMercadoPago() { return new FakeMercadoPago(); }
    }

    /** Un token cualquiera (no es una credencial real): solo para que los pagos figuren como habilitados. */
    @DynamicPropertySource
    static void billing(DynamicPropertyRegistry registry) {
        registry.add("app.billing.access-token", () -> UUID.randomUUID().toString());
    }

    private static final String CIPHER = "{\"ciphertext\":\"c2VjcmV0bw==\",\"iv\":\"AAECAwQFBgcICQoL\"}";

    @Autowired MockMvc mvc;
    @Autowired FakeMercadoPago mp;
    @Autowired JdbcTemplate db;

    String ella, el, ellaId, pairId;

    @BeforeEach
    void vinculadosConTodo() throws Exception {
        String a = json(post("/api/devices"));
        ella = JsonPath.read(a, "$.token");
        ellaId = JsonPath.read(a, "$.deviceId");
        el = JsonPath.read(json(post("/api/devices")), "$.token");
        String invite = json(as(ella, post("/api/pairs")));
        pairId = JsonPath.read(invite, "$.pairId");
        mvc.perform(as(el, post("/api/pairs/join")).content("{\"code\":\"" + JsonPath.read(invite, "$.inviteCode") + "\"}"))
                .andExpect(status().isOk());
        mvc.perform(as(ella, put("/api/pairs/" + pairId + "/snapshot")).content(CIPHER)).andExpect(status().is2xxSuccessful());
        mvc.perform(as(el, post("/api/pairs/" + pairId + "/messages")).content(CIPHER)).andExpect(status().is2xxSuccessful());
        mvc.perform(as(ella, put("/api/pairs/" + pairId + "/profile")).content(CIPHER)).andExpect(status().is2xxSuccessful());
        mvc.perform(as(ella, put("/api/push/subscription")).content(subscription())).andExpect(status().is2xxSuccessful());
        mvc.perform(as(ella, put("/api/push/schedule"))
                .content("{\"items\":[{\"sendAt\":\"2026-12-03T10:00:00Z\"," + CIPHER.substring(1) + "]}"))
                .andExpect(status().is2xxSuccessful());
    }

    private MockHttpServletRequestBuilder as(String token, MockHttpServletRequestBuilder req) {
        return req.header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON);
    }

    private String json(MockHttpServletRequestBuilder req) throws Exception {
        return mvc.perform(req).andReturn().getResponse().getContentAsString();
    }

    private static String subscription() {
        String p256dh = EcKeys.b64url(EcKeys.encodePublic((ECPublicKey) EcKeys.generate().getPublic()));
        return "{\"endpoint\":\"https://web.push.apple.com/x\",\"keys\":{\"p256dh\":\"" + p256dh + "\",\"auth\":\"" + EcKeys.b64url(new byte[16]) + "\"}}";
    }

    /** Filas de ESTE test (la base se comparte con otros tests). */
    private int count(String table) {
        String where = switch (table) {
            case "pairs" -> "id = ?::uuid";
            case "snapshots", "messages", "pair_profiles" -> "pair_id = ?::uuid";
            default -> "device_id = ?::uuid";
        };
        String id = where.startsWith("device_id") ? ellaId : pairId;
        return db.queryForObject("select count(*) from " + table + " where " + where, Integer.class, id);
    }

    private String premium() throws Exception {
        String url = JsonPath.read(json(as(ella, post("/api/billing/checkout")).content("{\"period\":\"MONTHLY\",\"email\":\"ana@example.com\"}")), "$.checkoutUrl");
        String id = url.substring(url.indexOf("preapproval_id=") + "preapproval_id=".length());
        mp.set(id, MercadoPago.AUTHORIZED, Instant.parse("2026-12-09T12:00:00Z"));
        return id;
    }

    @Test
    void borra_el_vinculo_lo_compartido_las_notificaciones_y_el_dispositivo() throws Exception {
        String id = premium();

        mvc.perform(as(ella, delete("/api/devices/me"))).andExpect(status().is2xxSuccessful());

        assertThat(mp.get(id).status()).isEqualTo(MercadoPago.CANCELLED); // no se le cobra más
        for (String table : new String[] {"pairs", "snapshots", "messages", "pair_profiles", "push_subscriptions", "scheduled_pushes", "subscriptions"}) {
            assertThat(count(table)).as(table).isZero();
        }
        assertThat(db.queryForObject("select count(*) from pair_profiles where device_id = ?::uuid", Integer.class, ellaId)).isZero();
        assertThat(db.queryForObject("select count(*) from devices where id = ?::uuid", Integer.class, ellaId)).isZero();
        // su token ya no sirve, y a él la app le muestra que se desvinculó
        mvc.perform(as(ella, get("/api/pairs/me"))).andExpect(status().isUnauthorized());
        mvc.perform(as(el, get("/api/pairs/" + pairId + "/snapshot"))).andExpect(status().is4xxClientError());
    }

    @Test
    void si_mercado_pago_no_responde_no_borra_nada() throws Exception {
        premium();
        assertThat(count("messages")).isEqualTo(1);
        mp.down = true;

        mvc.perform(as(ella, delete("/api/devices/me"))).andExpect(status().isBadGateway());

        assertThat(count("pairs")).isEqualTo(1);
        assertThat(count("subscriptions")).isEqualTo(1);
        mvc.perform(as(ella, get("/api/pairs/me"))).andExpect(status().isOk());
    }

    @Test
    void sin_token_no_se_puede_borrar() throws Exception {
        mvc.perform(delete("/api/devices/me")).andExpect(status().isUnauthorized());
        assertThat(count("pairs")).isEqualTo(1);
    }
}
