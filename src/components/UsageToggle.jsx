import { useStore } from '../state/store.jsx';
import { API_URL } from '../lib/config.js';
import Toggle from './Toggle.jsx';

/** Ajustes: prender o apagar las métricas anónimas de uso (src/lib/usage.js). */
export default function UsageToggle() {
  const { state, updateSettings } = useStore();
  if (!API_URL) return null;
  return (
    <div className="usage-toggle">
      <div className="grow">
        <strong id="usage-title">Estadísticas anónimas de uso</strong>
        <p className="muted small" id="usage-help">
          Nos ayudan a saber cuántas personas usan la app y miran Premium. No llevan nada tuyo: ni tu ciclo, ni tu teléfono, ni tu nombre.
        </p>
      </div>
      <Toggle id="usage-stats" checked={state.settings.usageStats !== false}
        onChange={(on) => updateSettings({ usageStats: on })} label="Estadísticas anónimas de uso" />
    </div>
  );
}
