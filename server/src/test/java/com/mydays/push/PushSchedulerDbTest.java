package com.mydays.push;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.mydays.support.MutableClock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * El programador corre cada 30 s, pero NO debe consultar la base si todavía no es la hora del próximo aviso:
 * así Neon (plan gratis) se apaga solo cuando nadie usa la app y no se gastan sus horas de cómputo.
 */
class PushSchedulerDbTest {
    MutableClock clock = new MutableClock(Instant.parse("2026-12-02T12:00:00Z"));
    ScheduledPushRepository repo = mock(ScheduledPushRepository.class);
    PushService push;

    @BeforeEach
    void setUp() {
        when(repo.findBySendAtLessThanEqualOrderBySendAtAsc(any(), any())).thenReturn(List.of());
        when(repo.findFirstByOrderBySendAtAsc()).thenReturn(Optional.empty());
        push = new PushService(mock(PushSubscriptionRepository.class), repo, mock(PushSender.class), clock);
    }

    @Test
    void sinAvisosProgramados_consultaUnaVezYDespuesSoloCadaSeisHoras() {
        push.sendDue(); // al arrancar no sabe nada: consulta
        verify(repo, times(1)).findFirstByOrderBySendAtAsc();

        for (int i = 0; i < 100; i++) { // ~50 minutos de corridas cada 30 s
            clock.advance(Duration.ofSeconds(30));
            push.sendDue();
        }
        verify(repo, times(1)).findBySendAtLessThanEqualOrderBySendAtAsc(any(), any()); // ni una consulta más

        clock.advance(PushService.MAX_SLEEP);
        push.sendDue();
        verify(repo, times(2)).findBySendAtLessThanEqualOrderBySendAtAsc(any(), any()); // chequeo de seguridad
    }

    @Test
    void conUnAvisoProgramado_noConsultaHastaSuHora() {
        ScheduledPush pill = new ScheduledPush(UUID.randomUUID(), UUID.randomUUID(), Instant.parse("2026-12-02T21:00:00Z"), "Yw==", "AAECAwQFBgcICQoL");
        when(repo.findFirstByOrderBySendAtAsc()).thenReturn(Optional.of(pill));
        push.sendDue();

        clock.advance(Duration.ofHours(5)); // 17:00: todavía no
        assertThat(push.sendDue()).isZero();
        verify(repo, times(1)).findBySendAtLessThanEqualOrderBySendAtAsc(any(), any());

        clock.advance(Duration.ofHours(4)); // 21:00: ahora sí consulta
        push.sendDue();
        verify(repo, times(2)).findBySendAtLessThanEqualOrderBySendAtAsc(any(), any());
    }

    @Test
    void siSubenUnAvisoMasCercano_seAdelantaElChequeo() {
        push.sendDue(); // no hay nada: próximo chequeo en 6 h
        clock.advance(Duration.ofMinutes(1));
        push.replaceSchedule(UUID.randomUUID(), List.of(new PushService.Item(Instant.parse("2026-12-02T12:10:00Z"), "Yw==", "AAECAwQFBgcICQoL")));
        clock.advance(Duration.ofMinutes(5));
        push.sendDue(); // 12:06: todavía no
        verify(repo, times(1)).findBySendAtLessThanEqualOrderBySendAtAsc(any(), any());
        clock.advance(Duration.ofMinutes(5));
        push.sendDue(); // 12:11: le toca
        verify(repo, times(2)).findBySendAtLessThanEqualOrderBySendAtAsc(any(), any());
        verify(repo, never()).findByDeviceIdOrderBySendAtAsc(any());
    }
}
