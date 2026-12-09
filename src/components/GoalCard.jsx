import { useId, useState } from 'react';
import { useStore } from '../state/store.jsx';
import { PremiumBadge } from './Premium.jsx';
import { GOALS, validLmp, dueDateFromLmp, lmpFromDueDate } from '../lib/pregnancy.js';

/**
 * Ajustes → Tu objetivo (guía `forms`): tres opciones visibles como radios en un <fieldset>.
 * "Buscando embarazo" y "Estoy embarazada" son Premium: en el plan gratis abren Premium y no cambian nada.
 */
export default function GoalCard({ onUpgrade }) {
  const { state, today, periods, can, updateSettings } = useStore();
  const { settings } = state;
  const premium = can('pregnancyModes');
  const goal = premium ? settings.goal : 'cycle';
  const lmp = settings.pregnancyLmp;
  const [draftError, setDraftError] = useState(null);
  const id = useId();
  const badge = premium ? null : <PremiumBadge />;

  const choose = (next) => {
    if (next !== 'cycle' && !premium) return onUpgrade();
    if (next === goal) return undefined;
    const patch = { goal: next };
    if (next === 'conceive') patch.conceiveSince = today;
    if (next === 'pregnant' && !validLmp(lmp, today)) {
      const last = periods.at(-1)?.start;
      patch.pregnancyLmp = validLmp(last, today) ? last : null;
    }
    return updateSettings(patch);
  };

  const setLmp = (value) => {
    if (!validLmp(value, today)) {
      setDraftError('Revisá la fecha: tiene que ser de las últimas 44 semanas y no puede ser futura.');
      return;
    }
    setDraftError(null);
    updateSettings({ pregnancyLmp: value });
  };

  return (
    <div className="card goal-card">
      <fieldset className="periods">
        <legend><h3>Tu objetivo</h3></legend>
        <label className="period">
          <input type="radio" name="goal" value="cycle" checked={goal === 'cycle'} onChange={() => choose('cycle')} />
          <span className="period__body"><strong>Llevar mi ciclo</strong><small className="muted">{GOALS.cycle.help}</small></span>
        </label>
        <label className="period">
          <input type="radio" name="goal" value="conceive" checked={goal === 'conceive'} onChange={() => choose('conceive')} />
          <span className="period__body"><strong>Buscando embarazo {badge}</strong><small className="muted">{GOALS.conceive.help}</small></span>
        </label>
        <label className="period">
          <input type="radio" name="goal" value="pregnant" checked={goal === 'pregnant'} onChange={() => choose('pregnant')} />
          <span className="period__body"><strong>Estoy embarazada {badge}</strong><small className="muted">{GOALS.pregnant.help}</small></span>
        </label>
      </fieldset>

      {goal === 'pregnant' && (
        <div className="stack goal-card__dates">
          <div className="field">
            <label htmlFor={`${id}-lmp`}>Primer día de tu última menstruación</label>
            <input id={`${id}-lmp`} type="date" className="input" max={today} value={lmp ?? ''}
              aria-describedby={`${id}-help`} onChange={(e) => setLmp(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor={`${id}-due`}>O la fecha probable de parto</label>
            <input id={`${id}-due`} type="date" className="input" value={lmp ? dueDateFromLmp(lmp) : ''}
              aria-describedby={`${id}-help`} onChange={(e) => e.target.value && setLmp(lmpFromDueDate(e.target.value))} />
          </div>
          <small id={`${id}-help`} className="muted">Cargá una de las dos: la otra se calcula sola. Si tu obstetra te dio otra fecha, usá esa.</small>
          {draftError && <p className="notice notice--error" role="alert">{draftError}</p>}
          <p className="muted small">Mientras estés en modo embarazo no te avisamos del período ni de la ventana fértil. Tu pareja no ve el embarazo en la app: eso lo contás vos 💗</p>
        </div>
      )}
    </div>
  );
}
