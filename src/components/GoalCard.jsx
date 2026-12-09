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
        {Object.entries(GOALS).map(([key, g]) => (
          <label className="period" key={key}>
            <input type="radio" name="goal" value={key} checked={goal === key} onChange={() => choose(key)} />
            <span className="period__body">
              <strong>{g.label}{key !== 'cycle' && !premium && <> <PremiumBadge /></>}</strong>
              <small className="muted">{g.help}</small>
            </span>
          </label>
        ))}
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
