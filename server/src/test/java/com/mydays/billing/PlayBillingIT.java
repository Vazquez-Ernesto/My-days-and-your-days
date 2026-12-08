package com.mydays.billing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.mydays.support.MutableClock;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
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
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Suscripción comprada dentro de la app de Google Play, con un Google Play falso (no se cobra nada). */
@SpringBootTest(properties = {"app.push.scheduler-enabled=false", "app.play.package-name=io.github.prueba.twa"})
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class PlayBillingIT {
    static final String RTDN = UUID.randomUUID().toString(); // valores al azar, no credenciales reales
    static final Instant EXPIRA = Instant.parse("2026-12-22T12:00:00Z");

    @TestConfiguration
    static class Fakes {
        @Bean @Primary
        MutableClock testClock() { return new MutableClock(Instant.parse("2026-11-22T12:00:00Z")); }

        @Bean @Primary
        FakeGooglePlay fakeGooglePlay() { return new FakeGooglePlay(); }
    }

    @DynamicPropertySource
    static void play(DynamicPropertyRegistry registry) {
        registry.add("app.play.service-account-json", () -> "{\"client_email\":\"" + UUID.randomUUID() + "\"}");
        registry.add("app.play.rtdn-token", () -> RTDN);
    }

    @Autowired MockMvc mvc;
    @Autowired MutableClock clock;
    @Autowired FakeGooglePlay play;

    String ella;
    String compra; // distinto en cada test: la base en memoria se comparte entre tests

    @BeforeEach
    void registrar() throws Exception {
        ella = telefono();
        compra = "compra-" + UUID.randomUUID();
    }

    private String telefono() throws Exception {
        return JsonPath.read(mvc.perform(post("/api/devices")).andReturn().getResponse().getContentAsString(), "$.token");
    }

    private MockHttpServletRequestBuilder as(String token, MockHttpServletRequestBuilder req) {
        return req.header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON);
    }

    private ResultActions verificar(String token, String purchase) throws Exception {
        return mvc.perform(as(token, post("/api/billing/play/verify")).content("{\"purchaseToken\":\"" + purchase + "\"}"));
    }

    private ResultActions me(String token) throws Exception {
        return mvc.perform(as(token, get("/api/billing/me")));
    }

    private ResultActions avisoDeGoogle(String secreto, String purchase) throws Exception {
        String data = Base64.getEncoder().encodeToString(("{\"version\":\"1.0\",\"packageName\":\"io.github.prueba.twa\","
                + "\"subscriptionNotification\":{\"version\":\"1.0\",\"notificationType\":13,\"purchaseToken\":\"" + purchase + "\"}}")
                .getBytes(StandardCharsets.UTF_8));
        return mvc.perform(post("/api/billing/play/rtdn").param("token", secreto).contentType(MediaType.APPLICATION_JSON)
                .content("{\"message\":{\"data\":\"" + data + "\",\"messageId\":\"1\"},\"subscription\":\"projects/x/subscriptions/y\"}"));
    }

    @Test
    void comprar_en_play_verifica_con_google_confirma_la_compra_y_da_premium() throws Exception {
        mvc.perform(get("/api/billing/prices"))
                .andExpect(jsonPath("$.play.enabled").value(true))
                .andExpect(jsonPath("$.play.monthly").value("premium_mensual"))
                .andExpect(jsonPath("$.play.yearly").value("premium_anual"));

        play.set(compra, GooglePlay.ACTIVE, "premium_anual", EXPIRA, false);
        verificar(ella, compra)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plan").value("premium"))
                .andExpect(jsonPath("$.provider").value("play"))
                .andExpect(jsonPath("$.period").value("YEARLY"))
                .andExpect(jsonPath("$.nextPaymentAt").value("2026-12-22T12:00:00Z"))
                .andExpect(jsonPath("$.amountArs").doesNotExist()); // el precio lo pone Google, en la moneda del país
        assertThat(play.acknowledged).containsExactly(compra); // si no, Google la devuelve a los 3 días
        verificar(ella, compra); // repetir no duplica ni vuelve a confirmar
        assertThat(play.acknowledged).hasSize(1);
        me(ella).andExpect(jsonPath("$.plan").value("premium"));
    }

    @Test
    void un_comprobante_inventado_o_de_otro_producto_no_da_nada() throws Exception {
        verificar(ella, "inventado").andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("PURCHASE_NOT_FOUND"));
        play.set("otra-app", GooglePlay.ACTIVE, "monedas_x100", EXPIRA, false);
        verificar(ella, "otra-app").andExpect(status().isNotFound());
        play.set("pendiente", GooglePlay.PENDING, "premium_mensual", null, false);
        verificar(ella, "pendiente").andExpect(jsonPath("$.plan").value("free")).andExpect(jsonPath("$.status").value("pending"));
        assertThat(play.acknowledged).isEmpty();
        mvc.perform(post("/api/billing/play/verify").contentType(MediaType.APPLICATION_JSON).content("{\"purchaseToken\":\"x\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void en_otro_telefono_restaura_la_compra_y_el_anterior_queda_gratis() throws Exception {
        play.set(compra, GooglePlay.ACTIVE, "premium_mensual", EXPIRA, true);
        verificar(ella, compra);
        String nuevo = telefono();
        verificar(nuevo, compra).andExpect(jsonPath("$.plan").value("premium"));
        me(ella).andExpect(jsonPath("$.plan").value("free"));
    }

    @Test
    void cancelar_corta_la_renovacion_y_el_aviso_de_google_actualiza_el_estado() throws Exception {
        play.set(compra, GooglePlay.ACTIVE, "premium_mensual", EXPIRA, true);
        verificar(ella, compra);
        mvc.perform(as(ella, post("/api/billing/cancel")))
                .andExpect(jsonPath("$.status").value("cancelled"))
                .andExpect(jsonPath("$.plan").value("premium")); // hasta el fin del período pagado
        assertThat(play.canceled).containsExactly(compra);

        clock.advance(Duration.ofDays(31));
        play.set(compra, GooglePlay.EXPIRED, "premium_mensual", EXPIRA, true);
        avisoDeGoogle("secreto-falso", compra).andExpect(status().isUnauthorized());
        avisoDeGoogle(RTDN, compra).andExpect(status().isOk());
        avisoDeGoogle(RTDN, "desconocida").andExpect(status().isOk()); // se ignora
        me(ella).andExpect(jsonPath("$.plan").value("free"));
    }

    @Test
    void arrepentirse_devuelve_la_plata_con_google_y_si_falla_corta_la_renovacion() throws Exception {
        play.set(compra, GooglePlay.ACTIVE, "premium_mensual", EXPIRA, true);
        verificar(ella, compra);
        mvc.perform(as(ella, post("/api/billing/withdraw")))
                .andExpect(jsonPath("$.refund").value("REFUNDED"))
                .andExpect(jsonPath("$.subscription.plan").value("free"));
        assertThat(play.revoked).containsExactly(compra);

        String otra = telefono();
        play.set(compra + "-2", GooglePlay.ACTIVE, "premium_mensual", EXPIRA, true);
        verificar(otra, compra + "-2");
        play.revokeDown = true;
        mvc.perform(as(otra, post("/api/billing/withdraw"))).andExpect(jsonPath("$.refund").value("PENDING"));
        assertThat(play.canceled).containsExactly(compra + "-2");
    }

    @Test
    void borrar_todo_corta_la_renovacion_en_play() throws Exception {
        play.set(compra, GooglePlay.ACTIVE, "premium_mensual", EXPIRA, true);
        verificar(ella, compra);
        mvc.perform(as(ella, delete("/api/devices/me"))).andExpect(status().is2xxSuccessful());
        assertThat(play.canceled).containsExactly(compra);
    }
}
