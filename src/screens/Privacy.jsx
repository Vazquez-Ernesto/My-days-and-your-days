import Header from '../components/Header.jsx';

export const LEGAL_UPDATED = '4 de diciembre de 2026';

/** Condiciones de Premium: se muestran acá y en la pantalla de planes, antes de pagar. */
export function SubscriptionTerms() {
  return (
    <ul>
      <li>Premium cuesta USD 2,99 por mes o USD 19,99 por año, cobrados en pesos por Mercado Pago al valor del día de la contratación.</li>
      <li>Los primeros 7 días son de prueba sin cargo (una sola vez por teléfono).</li>
      <li>Se renueva sola hasta que la canceles. Podés cancelarla cuando quieras desde Ajustes; Premium sigue hasta el final del período ya pagado.</li>
      <li>Tenés 10 días corridos desde la contratación para arrepentirte y pedir la devolución (Ley 24.240 de Defensa del Consumidor).</li>
    </ul>
  );
}

/**
 * Cada sección es un <details> nativo (guía `search-hidden-content`): se abre con teclado,
 * lo anuncian los lectores de pantalla y la búsqueda del navegador encuentra el texto aunque esté cerrado.
 */
function Section({ title, open = false, children }) {
  return (
    <details className="legal-section" open={open}>
      <summary><h2>{title}</h2></summary>
      <div className="legal-section__body">{children}</div>
    </details>
  );
}

export default function Privacy({ onBack }) {
  return (
    <section className="screen">
      <Header title="Privacidad y términos" onBack={onBack} />

      <div className="card stack">
        <p><strong>En corto:</strong> tus datos viven en tu teléfono. Lo que compartís con tu pareja viaja cifrado y ni nosotros lo podemos leer.
          No hay cuenta, no pedimos tu nombre real y no vendemos ni usamos tus datos para publicidad.</p>
        <p className="muted small">Última actualización: {LEGAL_UPDATED}.</p>
      </div>

      <div className="legal stack">
        <Section title="Qué datos guarda la app" open>
          <p>Tus períodos, registros diarios (flujo, síntomas, ánimo, relaciones, peso, temperatura, píldora), notas y ajustes se guardan{' '}
            <strong>solo en este teléfono</strong>. No salen de él salvo que vos lo decidas (modo pareja o copia de seguridad).</p>
          <p>No usamos herramientas de analítica, rastreadores ni publicidad de terceros.</p>
        </Section>

        <Section title="Modo pareja">
          <p>Compartís solo lo que elegís en «Qué ve tu pareja». Eso se cifra en tu teléfono (AES-GCM de 256 bits) con una clave que
            tienen únicamente los dos teléfonos vinculados: el servidor guarda datos cifrados que no puede leer.</p>
          <p>Tu nota privada y la píldora nunca se comparten. Si no compartís la fertilidad, tu pareja no ve nada sobre ella.</p>
          <p>Los mensajes (respuestas, notas, momentos y el cuestionario) se borran solos del servidor a los 90 días: cada teléfono ya los guardó.
            Al desvincular, se borra del servidor todo lo que compartieron.</p>
        </Section>

        <Section title="Notificaciones">
          <p>Si activás las notificaciones, el servidor guarda la dirección que da tu navegador (de Apple o Google) para mandarte avisos,
            y los avisos de los próximos 7 días, cifrados. Los desactivás cuando quieras desde Recordatorios.</p>
        </Section>

        <Section title="Pagos">
          <p>Los pagos los procesa <strong>Mercado Pago</strong>: nunca vemos tu tarjeta. Guardamos solo el estado de la suscripción
            (plan, monto, próxima fecha de cobro y su número en Mercado Pago). El mail que escribís al pagar se lo pasamos a Mercado Pago y no lo guardamos.</p>
        </Section>

        <Section title="Quién nos ayuda a dar el servicio">
          <ul>
            <li><strong>GitHub Pages</strong>: publica la app.</li>
            <li><strong>Render</strong> (servidor) y <strong>Neon</strong> (base de datos), en Estados Unidos: guardan lo cifrado del modo pareja,
              las notificaciones y el estado de la suscripción.</li>
            <li><strong>Mercado Pago</strong>: cobra Premium.</li>
          </ul>
        </Section>

        <Section title="Tus derechos">
          <p>Por la Ley 25.326 de Protección de Datos Personales podés acceder a tus datos, corregirlos y borrarlos, y lo podés hacer vos desde la app:</p>
          <ul>
            <li><strong>Acceder y llevártelos</strong>: Ajustes → Copia de seguridad.</li>
            <li><strong>Corregirlos</strong>: editá cualquier día desde el calendario.</li>
            <li><strong>Borrarlos</strong>: Ajustes → Borrar todo. Se borra este teléfono y todo lo que hay en el servidor
              (el vínculo, lo compartido, las notificaciones) y se cancela la suscripción si tenías una.</li>
          </ul>
          <p className="muted small">La Agencia de Acceso a la Información Pública es la autoridad de control de la Ley 25.326 y atiende
            las denuncias por incumplimiento.</p>
        </Section>

        <Section title="Términos de uso">
          <p><strong>My Days no es un dispositivo médico.</strong> Las predicciones son estimaciones a partir de lo que registrás:
            no sirven como método anticonceptivo ni reemplazan la consulta con tu médica/o.</p>
          <p>Usá la app para vos y con tu consentimiento: no la uses para registrar o mirar los datos de otra persona sin que lo sepa.</p>
          <h3>Premium</h3>
          <SubscriptionTerms />
        </Section>
      </div>
    </section>
  );
}
