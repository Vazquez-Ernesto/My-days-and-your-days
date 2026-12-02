/**
 * Selector de números: botones − / + y el valor anunciado al cambiar (aria-live).
 * Con `label` es un <fieldset> con leyenda oculta: los lectores de pantalla lo anuncian como grupo con nombre.
 */
export function Stepper({ value, onChange, min, max, unit, label }) {
  const controls = (
    <>
      <button type="button" className="icon-btn" onClick={() => onChange(Math.max(min, value - 1))} aria-label="Menos" disabled={value <= min}>−</button>
      <output aria-live="polite"><strong>{value}</strong> {unit}</output>
      <button type="button" className="icon-btn" onClick={() => onChange(Math.min(max, value + 1))} aria-label="Más" disabled={value >= max}>+</button>
    </>
  );
  if (!label) return <div className="stepper">{controls}</div>;
  return (
    <fieldset className="stepper">
      <legend className="visually-hidden">{label}</legend>
      {controls}
    </fieldset>
  );
}
