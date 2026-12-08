package com.mydays.billing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.matchesPattern;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.mydays.support.MutableClock;
import java.math.BigDecimal;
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
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Suscripción a Premium de punta a punta, con un Mercado Pago falso (no se cobra nada). */
@SpringBootTest(properties = {"app.billing.usd-rate=1500", "app.push.scheduler-enabled=false"})
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class BillingFlowIT {

    @TestConfiguration
    static class Fakes {
        @Bean @Primary
        MutableClock testClock() { return new MutableClock(Instant.parse("2026-11-22T12:00:00Z")); }

        @Bean @Primary
        FakeMercadoPago fakeMercadoPago() { return new FakeMercadoPago(); }

        /** "dolarapi" de mentira: devuelve lo que ponga el test en {@code dolar}. */
        @Bean @Primary
        RateSource fakeRateSource() { return () -> java.util.Optional.ofNullable(dolar.get()); }
    }

    static final java.util.concurrent.atomic.AtomicReference<BigDecimal> dolar = new java.util.concurrent.atomic.AtomicReference<>();

    /** Un token cualquiera (no es una credencial real): solo para que los pagos figuren como habilitados. */
    @DynamicPropertySource
    static void billing(DynamicPropertyRegistry registry) {
        registry.add("app.billing.access-token", () -> UUID.randomUUID().toString());
        registry.add("app.metrics.admin-token", () -> ADMIN);
    }

    static final String ADMIN = UUID.randomUUID().toString(); // un valor al azar, no una credencial real

    @Autowired MockMvc mvc;
    @Autowired MutableClock clock;
    @Autowired FakeMercadoPago mp;
    @Autowired ExchangeRates rates;

    String ella;

    @BeforeEach
    void registrar() throws Exception {
        ella = JsonPath.read(mvc.perform(post("/api/devices")).andReturn().getResponse().getContentAsString(), "$.token");
    }

    private MockHttpServletRequestBuilder as(String token, MockHttpServletRequestBuilder req) {
        return req.header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON);
    }

    private String nuevoTelefono() throws Exception {
        return JsonPath.read(mvc.perform(post("/api/devices")).andReturn().getResponse().getContentAsString(), "$.token");
    }

    /** Ella paga y queda Premium (como en la prueba de arriba). Devuelve el id de Mercado Pago. */
    private String premium(String token) throws Exception {
        String id = checkout(token, "MONTHLY");
        mp.set(id, MercadoPago.AUTHORIZED, Instant.parse("2026-11-29T12:00:00Z"));
        mvc.perform(as(token, get("/api/billing/me"))).andExpect(jsonPath("$.plan").value("premium"));
        return id;
    }

    private String codigo(String token) throws Exception {
        String body = mvc.perform(as(token, post("/api/billing/recovery-code")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(matchesPattern("([A-HJKMNP-TV-Z2-9]{4}-){4}[A-HJKMNP-TV-Z2-9]{4}")))
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.code");
    }

    private org.springframework.test.web.servlet.ResultActions recuperar(String token, String code) throws Exception {
        return mvc.perform(as(token, post("/api/billing/recover")).content("{\"code\":\"" + code + "\"}"));
    }

    private String checkout(String period) throws Exception {
        return checkout(ella, period);
    }

    private String checkout(String token, String period) throws Exception {
        String body = mvc.perform(as(token, post("/api/billing/checkout"))
                        .content("{\"period\":\"" + period + "\",\"email\":\"ana@example.com\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.checkoutUrl").value(startsWith("https://www.mercadopago.com.ar/")))
                .andReturn().getResponse().getContentAsString();
        String url = JsonPath.read(body, "$.checkoutUrl");
        return url.substring(url.indexOf("preapproval_id=") + "preapproval_id=".length());
    }

    @Test
    void precios_publicos_en_dolares_y_en_pesos() throws Exception {
        mvc.perform(get("/api/billing/prices"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.trialDays").value(7))
                .andExpect(jsonPath("$.monthly.usd").value(2.99))
                .andExpect(jsonPath("$.monthly.ars").value(4485))   // 2,99 × 1500
                .andExpect(jsonPath("$.yearly.ars").value(29985))  // 19,99 × 1500
                .andExpect(jsonPath("$.rate.arsPerUsd").value(1500))
                .andExpect(jsonPath("$.rate.source").value("manual"));
    }

    @Test
    void la_cotizacion_se_actualiza_sola_y_una_suscripcion_ya_hecha_mantiene_su_precio() throws Exception {
        String vieja = checkout("MONTHLY");
        dolar.set(new BigDecimal("1600"));
        try {
            rates.refresh();
        } finally {
            dolar.set(null);
        }
        mvc.perform(get("/api/billing/prices"))
                .andExpect(jsonPath("$.monthly.ars").value(4784))  // 2,99 × 1600
                .andExpect(jsonPath("$.rate.source").value("oficial"))
                .andExpect(jsonPath("$.rate.updatedAt").value("2026-11-22T12:00:00Z"));

        String nuevo = nuevoTelefono();
        checkout(nuevo, "MONTHLY");
        assertThat(mp.created.get(1).amountArs()).isEqualByComparingTo("4784");
        mp.set(vieja, MercadoPago.AUTHORIZED, Instant.parse("2026-12-22T12:00:00Z"));
        mvc.perform(as(ella, get("/api/billing/me"))).andExpect(jsonPath("$.amountArs").value(4485)); // la de antes, igual
    }

    @Test
    void suscribirse_pagar_y_quedar_premium() throws Exception {
        String id = checkout("YEARLY");

        MercadoPago.NewPreapproval pedido = mp.created.get(0);
        assertThat(pedido.frequencyMonths()).isEqualTo(12);
        assertThat(pedido.amountArs()).isEqualByComparingTo(new BigDecimal("29985"));
        assertThat(pedido.trialDays()).isEqualTo(7);
        assertThat(pedido.payerEmail()).isEqualTo("ana@example.com");

        // todavía no pagó: sigue en gratis
        mvc.perform(as(ella, get("/api/billing/me")))
                .andExpect(jsonPath("$.plan").value("free"))
                .andExpect(jsonPath("$.status").value("pending"));

        // pagó en Mercado Pago y llega el aviso
        mp.set(id, MercadoPago.AUTHORIZED, Instant.parse("2026-11-29T12:00:00Z"));
        mvc.perform(post("/api/billing/webhook").param("type", "subscription_preapproval").param("data.id", id))
                .andExpect(status().isOk());

        mvc.perform(as(ella, get("/api/billing/me")))
                .andExpect(jsonPath("$.plan").value("premium"))
                .andExpect(jsonPath("$.status").value("authorized"))
                .andExpect(jsonPath("$.period").value("YEARLY"))
                .andExpect(jsonPath("$.nextPaymentAt").value("2026-11-29T12:00:00Z"));
    }

    @Test
    void sin_webhook_igual_se_entera_al_volver_de_mercado_pago() throws Exception {
        String id = checkout("MONTHLY");
        mp.set(id, MercadoPago.AUTHORIZED, Instant.parse("2026-11-29T12:00:00Z"));
        mvc.perform(as(ella, get("/api/billing/me"))).andExpect(jsonPath("$.plan").value("premium"));
    }

    @Test
    void un_aviso_falso_no_activa_premium() throws Exception {
        String id = checkout("MONTHLY");
        // alguien manda un webhook diciendo "authorized": lo ignoramos y le preguntamos a Mercado Pago
        mvc.perform(post("/api/billing/webhook").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"subscription_preapproval\",\"data\":{\"id\":\"" + id + "\"},\"status\":\"authorized\"}"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/billing/webhook").param("type", "subscription_preapproval").param("data.id", "no-existe"))
                .andExpect(status().isOk());
        mvc.perform(as(ella, get("/api/billing/me"))).andExpect(jsonPath("$.plan").value("free"));
    }

    @Test
    void cancelar_mantiene_premium_hasta_el_fin_del_periodo_y_no_repite_la_prueba_gratis() throws Exception {
        String id = checkout("MONTHLY");
        mp.set(id, MercadoPago.AUTHORIZED, Instant.parse("2026-12-22T12:00:00Z"));
        mvc.perform(as(ella, get("/api/billing/me"))).andExpect(jsonPath("$.plan").value("premium"));

        // no puede suscribirse dos veces
        mvc.perform(as(ella, post("/api/billing/checkout")).content("{\"period\":\"MONTHLY\",\"email\":\"ana@example.com\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ALREADY_PREMIUM"));

        mvc.perform(as(ella, post("/api/billing/cancel")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("cancelled"))
                .andExpect(jsonPath("$.plan").value("premium")); // ya pagó este mes

        clock.advance(Duration.ofDays(31));
        mvc.perform(as(ella, get("/api/billing/me"))).andExpect(jsonPath("$.plan").value("free"));

        checkout("MONTHLY");
        assertThat(mp.created.get(1).trialDays()).isZero(); // la prueba gratis es una sola vez
    }

    @Test
    void si_mercado_pago_esta_caido_usa_el_ultimo_estado_conocido() throws Exception {
        String id = checkout("MONTHLY");
        mp.set(id, MercadoPago.AUTHORIZED, Instant.parse("2026-12-22T12:00:00Z"));
        mvc.perform(as(ella, get("/api/billing/me"))).andExpect(jsonPath("$.plan").value("premium"));
        mp.down = true;
        clock.advance(Duration.ofHours(7)); // toca re-consultar, pero no responde
        mvc.perform(as(ella, get("/api/billing/me"))).andExpect(jsonPath("$.plan").value("premium"));
    }

    @Test
    void validaciones_y_autenticacion() throws Exception {
        mvc.perform(as(ella, post("/api/billing/checkout")).content("{\"period\":\"MONTHLY\",\"email\":\"no-es-mail\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        mvc.perform(get("/api/billing/me")).andExpect(status().isUnauthorized());
        mvc.perform(as(ella, post("/api/billing/cancel")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NO_SUBSCRIPTION"));
    }

    @Test
    void recuperar_premium_en_otro_telefono_sin_cuenta() throws Exception {
        premium(ella);
        String code = codigo(ella);

        // cambió de teléfono: escribe el código como sea (minúsculas, sin guiones, con espacios)
        String nuevo = nuevoTelefono();
        mvc.perform(as(nuevo, get("/api/billing/me"))).andExpect(jsonPath("$.plan").value("free"));
        recuperar(nuevo, " " + code.toLowerCase().replace("-", "") + " ")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plan").value("premium"))
                .andExpect(jsonPath("$.status").value("authorized"));
        mvc.perform(as(nuevo, get("/api/billing/me"))).andExpect(jsonPath("$.plan").value("premium"));

        // el teléfono viejo vuelve a gratis y ya no puede generar códigos
        mvc.perform(as(ella, get("/api/billing/me"))).andExpect(jsonPath("$.plan").value("free"));
        mvc.perform(as(ella, post("/api/billing/recovery-code"))).andExpect(status().isNotFound());

        // el código sirve una sola vez
        recuperar(nuevoTelefono(), code).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("RECOVERY_CODE_INVALID"));

        // y desde el teléfono nuevo la puede cancelar (Mercado Pago deja de cobrar)
        mvc.perform(as(nuevo, post("/api/billing/cancel"))).andExpect(jsonPath("$.status").value("cancelled"));
    }

    @Test
    void un_codigo_nuevo_invalida_el_anterior() throws Exception {
        premium(ella);
        String viejo = codigo(ella);
        String actual = codigo(ella);
        recuperar(nuevoTelefono(), viejo).andExpect(status().isNotFound());
        recuperar(nuevoTelefono(), actual).andExpect(jsonPath("$.plan").value("premium"));
    }

    @Test
    void un_pago_a_medio_hacer_en_el_telefono_nuevo_no_tapa_la_suscripcion_recuperada() throws Exception {
        premium(ella);
        String code = codigo(ella);
        String nuevo = nuevoTelefono();
        clock.advance(Duration.ofHours(1));
        checkout(nuevo, "YEARLY"); // empezó a pagar de nuevo y no terminó (queda "pending", más reciente)
        recuperar(nuevo, code).andExpect(jsonPath("$.plan").value("premium"));
        mvc.perform(as(nuevo, get("/api/billing/me")))
                .andExpect(jsonPath("$.plan").value("premium"))
                .andExpect(jsonPath("$.period").value("MONTHLY"));
    }

    @Test
    void si_la_suscripcion_ya_termino_o_el_telefono_ya_es_premium_no_se_recupera() throws Exception {
        String id = premium(ella);
        String code = codigo(ella);

        String otraPremium = nuevoTelefono();
        premium(otraPremium);
        recuperar(otraPremium, code).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ALREADY_PREMIUM"));

        // la canceló desde Mercado Pago y ya pasó el período pagado: el código no da Premium
        mp.set(id, MercadoPago.CANCELLED, Instant.parse("2026-11-29T12:00:00Z"));
        clock.advance(Duration.ofDays(10));
        recuperar(nuevoTelefono(), code).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("RECOVERY_CODE_INVALID"));
    }

    @Test
    void codigos_invalidos_y_sin_suscripcion() throws Exception {
        mvc.perform(as(ella, post("/api/billing/recovery-code")))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NO_SUBSCRIPTION"));
        for (String basura : new String[] {"ABCD", "AAAA-AAAA-AAAA-AAAA-AAA0", "' OR 1=1 --"}) {
            recuperar(ella, basura).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("RECOVERY_CODE_INVALID"));
        }
        recuperar(ella, "").andExpect(status().isBadRequest());
        mvc.perform(post("/api/billing/recover").contentType(MediaType.APPLICATION_JSON).content("{\"code\":\"x\"}"))
                .andExpect(status().isUnauthorized());
    }

    private org.springframework.test.web.servlet.ResultActions arrepentirse(String token) throws Exception {
        return mvc.perform(as(token, post("/api/billing/withdraw")));
    }

    @Test
    void arrepentirse_en_la_prueba_gratis_termina_premium_ya_y_da_un_codigo_de_tramite() throws Exception {
        premium(ella);
        mvc.perform(as(ella, get("/api/billing/me")))
                .andExpect(jsonPath("$.withdrawUntil").value("2026-12-02T12:00:00Z")) // 10 días corridos
                .andExpect(jsonPath("$.withdrawn").value(false));

        String body = arrepentirse(ella)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(matchesPattern("ARR-[A-HJKMNP-TV-Z2-9]{4}-[A-HJKMNP-TV-Z2-9]{4}")))
                .andExpect(jsonPath("$.refund").value("NOTHING_CHARGED"))
                .andExpect(jsonPath("$.subscription.plan").value("free"))
                .andExpect(jsonPath("$.subscription.status").value("cancelled"))
                .andExpect(jsonPath("$.subscription.withdrawn").value(true))
                .andReturn().getResponse().getContentAsString();

        // aunque Mercado Pago diga que el período sigue, Premium terminó
        mvc.perform(as(ella, get("/api/billing/me")))
                .andExpect(jsonPath("$.plan").value("free"))
                .andExpect(jsonPath("$.withdrawUntil").doesNotExist());
        // pedirlo de nuevo devuelve el mismo trámite
        arrepentirse(ella).andExpect(jsonPath("$.code").value(JsonPath.<String>read(body, "$.code")));
        // y si vuelve a suscribirse, ya no tiene prueba gratis
        checkout("MONTHLY");
        assertThat(mp.created.get(1).trialDays()).isZero();
    }

    @Test
    void arrepentirse_despues_del_primer_cobro_devuelve_todo() throws Exception {
        String id = premium(ella);
        clock.advance(Duration.ofDays(8)); // terminó la prueba y Mercado Pago cobró
        String pago = mp.charge(id, new BigDecimal("4485"));

        arrepentirse(ella)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.refund").value("REFUNDED"))
                .andExpect(jsonPath("$.refundedArs").value(4485));
        assertThat(mp.refunded).containsExactly(pago);
    }

    @Test
    void tambien_se_puede_arrepentir_despues_de_cancelar_pero_no_pasados_10_dias() throws Exception {
        premium(ella);
        mvc.perform(as(ella, post("/api/billing/cancel"))).andExpect(jsonPath("$.plan").value("premium"));
        arrepentirse(ella).andExpect(status().isOk()).andExpect(jsonPath("$.subscription.plan").value("free"));

        String otra = nuevoTelefono();
        premium(otra);
        clock.advance(Duration.ofDays(10));
        mvc.perform(as(otra, get("/api/billing/me"))).andExpect(jsonPath("$.withdrawUntil").doesNotExist());
        arrepentirse(otra).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("WITHDRAWAL_EXPIRED"));
    }

    @Test
    void si_mercado_pago_no_deja_devolver_queda_pendiente_para_hacerlo_a_mano() throws Exception {
        String id = premium(ella);
        mp.charge(id, new BigDecimal("4485"));
        mp.refundsDown = true;

        String code = JsonPath.read(arrepentirse(ella)
                .andExpect(jsonPath("$.refund").value("PENDING"))
                .andExpect(jsonPath("$.subscription.plan").value("free")) // igual se cancela y no se cobra más
                .andReturn().getResponse().getContentAsString(), "$.code");

        mvc.perform(get("/api/admin/withdrawals")).andExpect(status().isUnauthorized());
        mvc.perform(as(ADMIN, get("/api/admin/withdrawals")))
                .andExpect(jsonPath("$[0].code").value(code))
                .andExpect(jsonPath("$[0].mpPreapprovalId").value(id));
        mvc.perform(as(ADMIN, post("/api/admin/withdrawals/" + code + "/refunded")))
                .andExpect(jsonPath("$.refund").value("REFUNDED"));
        mvc.perform(as(ADMIN, get("/api/admin/withdrawals"))).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void si_mercado_pago_no_responde_no_cambia_nada() throws Exception {
        premium(ella);
        mp.down = true;
        arrepentirse(ella).andExpect(status().isBadGateway());
        mp.down = false;
        mvc.perform(as(ella, get("/api/billing/me"))).andExpect(jsonPath("$.plan").value("premium"));
    }

    @Test
    void sin_compra_no_hay_de_que_arrepentirse() throws Exception {
        arrepentirse(ella).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NO_SUBSCRIPTION"));
        checkout("MONTHLY"); // empezó a pagar y no terminó: no hay compra
        arrepentirse(ella).andExpect(status().isNotFound());
        mvc.perform(post("/api/billing/withdraw")).andExpect(status().isUnauthorized());
    }
}
