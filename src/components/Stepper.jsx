/** Selector de números: botones − / + y el valor anunciado al cambiar (aria-live). */
export function Stepper({ value, onChange, min, max, unit, label }) {
  return (
    <div className="stepper" role={label ? 'group' : undefined} aria-label={label}>
      <button type="button" className="icon-btn" onClick={() => onChange(Math.max(min, value - 1))} aria-label="Menos" disabled={value <= min}>−</button>
      <output aria-live="polite"><strong>{value}</strong> {unit}</output>
      <button type="button" className="icon-btn" onClick={() => onChange(Math.min(max, value + 1))} aria-label="Más" disabled={value >= max}>+</button>
    </div>
  );
}
