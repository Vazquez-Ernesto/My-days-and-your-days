import { useStore } from '../../state/store.jsx';
import { MonthGrid, Legend } from '../../components/Calendar.jsx';
import Header from '../../components/Header.jsx';
import Icon from '../../components/Icons.jsx';
import { MONTHS, formatLong } from '../../lib/dates.js';
import { useMonthNav } from '../CalendarScreen.jsx';
import { useState } from 'react';
import { dayStatus, cycleDayOf } from '../../lib/cycle.js';
import { snapshotView, snapshotPregnancy } from '../../lib/partner.js';
import { weeksText } from '../../lib/pregnancy.js';
import SharedDay from '../../components/SharedDay.jsx';
import DayNoteEditor from '../../components/DayNoteEditor.jsx';

const STATUS_TEXT = { period: 'Tuvo su período', predicted: 'Período previsto', fertile: 'Ventana fértil', ovulation: 'Ovulación prevista' };

export default function PartnerCalendar({ onSettings }) {
  const { state, today } = useStore();
  const snap = state.partner.snapshot;
  const view = snapshotView(snap, today);
  const { view: ym, move, swipe } = useMonthNav(today);
  const [selected, setSelected] = useState(today);
  const hideFertile = !snap.shares?.fertile;

  if (!view) {
    const pregnancy = snapshotPregnancy(snap, today);
    return (
      <section className="screen">
        <Header title={`Calendario de ${snap.name}`} onSettings={onSettings} />
        <div className="card center">
          {pregnancy
            ? <p>{snap.name} está de {weeksText(pregnancy)}: su ciclo está en pausa. Fecha probable de parto: <strong>{formatLong(pregnancy.dueDate)} de {pregnancy.dueDate.slice(0, 4)}</strong>.</p>
            : <p className="muted">{snap.name} no comparte su ciclo por ahora.</p>}
        </div>
      </section>
    );
  }
  const data = { ...view, logs: snap.days ?? {}, dayNotes: state.partner.dayNotes };
  let status = dayStatus(selected, view);
  if (hideFertile && (status === 'fertile' || status === 'ovulation')) status = null;
  const cycleDay = cycleDayOf(selected, view.periods, view.predictions);

  return (
    <section className="screen">
      <Header title={`Calendario de ${snap.name}`} onSettings={onSettings} />
      <div className="card cal-card" {...swipe}>
        <div className="cal__head">
          <button className="icon-btn" onClick={() => move(-1)} aria-label="Anterior"><Icon name="back" /></button>
          <strong>{MONTHS[ym.m]} {ym.y}</strong>
          <button className="icon-btn" onClick={() => move(1)} aria-label="Siguiente"><Icon name="chevron" /></button>
        </div>
        <div key={`${ym.y}-${ym.m}`} className={`cal__slide cal__slide--${ym.dir > 0 ? 'next' : ym.dir < 0 ? 'prev' : 'none'}`}>
          <MonthGrid year={ym.y} month={ym.m} selected={selected} onSelect={setSelected} data={data} hideFertile={hideFertile} viewer="partner" />
        </div>
        <Legend hideFertile={hideFertile} viewer="partner" />
      </div>
      <div className="card day-detail">
        <div className="row row--between">
          <strong>{formatLong(selected)}</strong>
          {cycleDay && <span className="muted small">Día del ciclo: {cycleDay}</span>}
        </div>
        <p className="muted">{STATUS_TEXT[status] ?? 'Sin eventos'}</p>
        <SharedDay day={snap.days?.[selected]} name={snap.name} />
        {state.cloud.pairId && !snap.demo && <DayNoteEditor date={selected} name={snap.name} />}
      </div>
    </section>
  );
}
