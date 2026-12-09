import { useMemo, useState } from 'react';
import { useStore } from '../state/store.jsx';
import Header from '../components/Header.jsx';
import { buildReport, reportCsv } from '../lib/report.js';
import { PHASES } from '../lib/stats.js';
import { formatLong } from '../lib/dates.js';
import { weeksText } from '../lib/pregnancy.js';

const TRIMESTERS = [[1, '1.er trimestre'], [2, '2.º trimestre'], [3, '3.er trimestre']];

const RANGES = [3, 6, 12];
/** dd/mm/aaaa: el formato que usan en la consulta (y sin dudas si el informe cruza de año). */
const fmt = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—');
const num = (n, digits) => Number(n).toLocaleString('es-AR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const fmtYear = (iso) => (iso ? `${formatLong(iso)} de ${iso.slice(0, 4)}` : '—');

function download(text, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Una fila por fecha con temperatura y/o peso. */
function measureRows(r) {
  const rows = {};
  for (const t of r.temps) rows[t.date] = { ...rows[t.date], date: t.date, ga: t.ga, temp: t.value };
  for (const w of r.weights) rows[w.date] = { ...rows[w.date], date: w.date, ga: w.ga, weight: w.value };
  return Object.values(rows).sort((a, b) => a.date.localeCompare(b.date));
}

/** Largo del ciclo: días, "En curso" o "Embarazo" (el ciclo de la FUM). */
function cycleLengthText(c) {
  if (c.length) return `${c.length} días`;
  return c.pregnancy ? 'Embarazo' : 'En curso';
}

const REG_TEXT = {
  regular: (r) => `Regular (${r.min}–${r.max} días en los últimos ${r.count} ciclos)`,
  irregular: (r) => `Irregular (${r.min}–${r.max} días en los últimos ${r.count} ciclos)`,
  few: () => 'Sin datos suficientes (menos de 3 ciclos completos)',
};

/**
 * Informe para la médica/o: se arma en el teléfono y se guarda como PDF con "Imprimir" del sistema
 * (sin librerías ni servidores: los datos de salud no salen del teléfono).
 */
export default function Report({ onBack }) {
  const { state, today } = useStore();
  const [months, setMonths] = useState(6);
  const [includeNotes, setIncludeNotes] = useState(false);
  const [includeSex, setIncludeSex] = useState(false);
  const opts = { months, includeNotes, includeSex };
  const r = useMemo(() => buildReport(state, today, opts), [state, today, months, includeNotes, includeSex]); // eslint-disable-line react-hooks/exhaustive-deps
  const preg = r.pregnancy;

  return (
    <section className="screen">
      <div className="no-print">
        <Header title="Informe para tu médica/o" onBack={onBack} />
        <form className="card stack report-options" onSubmit={(e) => { e.preventDefault(); window.print(); }}>
          <fieldset className="report-options__group">
            <legend>Período</legend>
            {RANGES.map((m) => (
              <label key={m} className="chip-radio">
                <input type="radio" name="months" value={m} checked={months === m} onChange={() => setMonths(m)} />
                <span>Últimos {m} meses</span>
              </label>
            ))}
          </fieldset>
          <fieldset className="report-options__group report-options__group--col">
            <legend>Qué incluir además</legend>
            <label className="check">
              <input type="checkbox" checked={includeNotes} onChange={(e) => setIncludeNotes(e.target.checked)} aria-describedby="notes-help" />
              <span>Mis notas privadas</span>
            </label>
            <small id="notes-help" className="muted">Por defecto no van: son tuyas. Sumalas si querés comentarlas en la consulta.</small>
            <label className="check">
              <input type="checkbox" checked={includeSex} onChange={(e) => setIncludeSex(e.target.checked)} aria-describedby="sex-help" />
              <span>Relaciones sexuales</span>
            </label>
            <small id="sex-help" className="muted">Puede servir si buscás un embarazo o usás un método anticonceptivo.</small>
          </fieldset>
          <p className="muted small">🔒 El informe se arma en tu teléfono y no se envía a ningún lado.</p>
          <button type="submit" className="btn btn--primary btn--block">Guardar como PDF o imprimir</button>
          <button type="button" className="btn btn--soft btn--block" onClick={() => download(reportCsv(state, today, opts), `my-days-${today}.csv`)}>
            Descargar planilla (CSV)
          </button>
          <p className="muted small">En iPhone: tocá “Guardar como PDF o imprimir” y después el botón Compartir para mandarlo o guardarlo en Archivos.</p>
        </form>
        <h2 className="section-title">Vista previa</h2>
      </div>

      <article className="report" aria-labelledby="report-title">
        <header className="report__head">
          <h1 id="report-title">{preg ? 'Informe del embarazo y del ciclo menstrual' : 'Informe del ciclo menstrual'}</h1>
          <p>
            {r.name && <><strong>{r.name}</strong> · </>}
            Generado el {fmtYear(r.generatedOn)} · Período: {fmtYear(r.from)} al {fmtYear(r.generatedOn)}
          </p>
        </header>

        <section>
          <h2>Resumen</h2>
          <dl className="report__summary">
            <div><dt>Fecha de última menstruación (FUM)</dt><dd>{fmtYear(r.lastPeriodStart)}</dd></div>
            {preg && (
              <>
                <div><dt>Edad gestacional (por FUM)</dt><dd>{preg.ga} semanas ({weeksText(preg)})</dd></div>
                <div><dt>Trimestre</dt><dd>{TRIMESTERS[preg.trimester - 1][1]}</dd></div>
                <div><dt>Fecha probable de parto (FPP)</dt><dd>{fmtYear(preg.dueDate)}</dd></div>
              </>
            )}
            <div><dt>Ciclo promedio</dt><dd>{r.summary ? `${r.summary.cycleLength} días` : '—'}</dd></div>
            <div><dt>Duración promedio del sangrado</dt><dd>{r.summary ? `${r.summary.periodLength} días` : '—'}</dd></div>
            <div><dt>Regularidad</dt><dd>{REG_TEXT[r.regularity.status](r.regularity)}</dd></div>
            {!preg && (
              <div>
                <dt>Próximo período estimado</dt>
                <dd>{r.summary ? fmtYear(r.summary.nextPeriod) : '—'}{r.summary?.daysLate ? ` (${r.summary.daysLate} días de atraso)` : ''}</dd>
              </div>
            )}
            {r.pill && <div><dt>Píldora anticonceptiva</dt><dd>Marcada {r.pill.taken} de {r.pill.days} días</dd></div>}
          </dl>
        </section>

        <section>
          <h2>Ciclos</h2>
          {r.cycles.length === 0 ? <p>No hay períodos registrados en este período.</p> : (
            <table>
              <caption className="visually-hidden">Ciclos registrados</caption>
              <thead><tr><th scope="col">Inicio</th><th scope="col">Días de sangrado</th><th scope="col">Flujo máximo</th><th scope="col">Largo del ciclo</th></tr></thead>
              <tbody>
                {r.cycles.map((c) => (
                  <tr key={c.start}>
                    <th scope="row">{fmt(c.start)}</th>
                    <td>{c.bleedingDays}</td>
                    <td>{c.flow ?? '—'}</td>
                    <td>{cycleLengthText(c)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {r.symptoms.length > 0 && (
          <section>
            <h2>{preg ? 'Síntomas antes del embarazo' : 'Síntomas'}</h2>
            <table>
              <caption className="visually-hidden">Síntomas y fase del ciclo en que aparecen</caption>
              <thead>
                <tr><th scope="col">Síntoma</th><th scope="col">Veces</th>{PHASES.map((p) => <th key={p.id} scope="col">{p.label}</th>)}</tr>
              </thead>
              <tbody>
                {r.symptoms.map((s) => (
                  <tr key={s.symptom}>
                    <th scope="row">{s.symptom}</th>
                    <td>{s.total}</td>
                    {PHASES.map((p) => <td key={p.id}>{s.pct[p.id] ? `${s.pct[p.id]}%` : '—'}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {r.pregnancySymptoms?.length > 0 && (
          <section>
            <h2>Síntomas durante el embarazo</h2>
            <table>
              <caption className="visually-hidden">Síntomas registrados desde la FUM, por trimestre</caption>
              <thead>
                <tr><th scope="col">Síntoma</th><th scope="col">Veces</th>{TRIMESTERS.map(([t, label]) => <th key={t} scope="col">{label}</th>)}</tr>
              </thead>
              <tbody>
                {r.pregnancySymptoms.map((s) => (
                  <tr key={s.symptom}>
                    <th scope="row">{s.symptom}</th>
                    <td>{s.total}</td>
                    {TRIMESTERS.map(([t]) => <td key={t}>{s.byTrimester[t] || '—'}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {r.moods.length > 0 && (
          <section>
            <h2>Estado de ánimo</h2>
            <p>{r.moods.map((m) => `${m.label}: ${m.count}`).join(' · ')}</p>
          </section>
        )}

        {(r.temps.length > 0 || r.weights.length > 0) && (
          <section>
            <h2>Temperatura y peso</h2>
            <table>
              <caption className="visually-hidden">Temperatura basal y peso registrados</caption>
              <thead><tr><th scope="col">Fecha</th>{preg && <th scope="col">Semana</th>}<th scope="col">Temperatura</th><th scope="col">Peso</th></tr></thead>
              <tbody>
                {measureRows(r).map((m) => (
                  <tr key={m.date}>
                    <th scope="row">{fmt(m.date)}</th>
                    {preg && <td>{m.ga || '—'}</td>}
                    <td>{m.temp ? `${num(m.temp, 1)} °C` : '—'}</td>
                    <td>{m.weight ? `${num(m.weight, 1)} kg` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {r.sex && (
          <section>
            <h2>Relaciones sexuales</h2>
            <p>{r.sex.total} registradas en el período, {r.sex.unprotected} sin protección.</p>
          </section>
        )}

        {r.notes && r.notes.length > 0 && (
          <section>
            <h2>Notas</h2>
            <ul>{r.notes.map((n) => <li key={n.date}><strong>{fmt(n.date)}:</strong> {n.text}</li>)}</ul>
          </section>
        )}

        <footer className="report__foot">
          Generado con My Days a partir de lo que registró la usuaria. Las fechas futuras son estimaciones.{preg ? ' La edad gestacional y la FPP se calculan desde la FUM (regla de Naegele); si hay una ecografía que la corrige, vale esa.' : ''} No reemplaza una consulta médica.
        </footer>
      </article>
    </section>
  );
}
