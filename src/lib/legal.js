// Privacidad y términos: UNA sola fuente para la pantalla de la app (src/screens/Privacy.jsx)
// y para la página pública /privacidad/ que se genera al compilar (vite.config.js), que es la que
// piden Google Play y Mercado Pago. Así las dos versiones nunca se desfasan.
//
// Formato de cada bloque: un texto es un párrafo; { list: [...] } una lista; { h3 } un subtítulo;
// { note } una aclaración en letra chica; { email } un link para escribirnos
// ({ email, subjectLink: true }: el mail ya armado para pedir el arrepentimiento).
// Dentro de un texto, **así** va en negrita.

export const LEGAL_UPDATED = '8 de diciembre de 2026';

/** Mail de contacto: va en la política, en la presentación y en la ficha de Google Play. */
export const CONTACT_EMAIL = 'ernestoalexisvazquez@gmail.com';

export const LEGAL_SUMMARY = '**En corto:** tus datos viven en tu teléfono. Lo que compartís con tu pareja viaja cifrado y ni nosotros lo podemos leer. '
  + 'No hay cuenta, no pedimos tu nombre real y no vendemos ni usamos tus datos para publicidad.';

/** Condiciones de Premium: van en "Términos de uso" y en la pantalla de planes, antes de pagar. */
export const SUBSCRIPTION_TERMS = [
  'Premium cuesta USD 2,99 por mes o USD 19,99 por año, cobrados en pesos por Mercado Pago al dólar oficial (Banco Nación, venta) del día de la contratación.',
  'Los primeros 7 días son de prueba sin cargo (una sola vez por teléfono).',
  'Se renueva sola hasta que la canceles. Podés cancelarla cuando quieras desde Ajustes; Premium sigue hasta el final del período ya pagado.',
  'Si cambiás de teléfono, la pasás al nuevo con un código de recuperación (Premium → Si cambiás de teléfono), sin crear una cuenta.',
  'Tenés 10 días corridos desde la contratación para arrepentirte con el botón de arrepentimiento (en Hoy, Ajustes o Premium): '
    + 'se cancela la suscripción, termina Premium y te devolvemos todo lo cobrado (Ley 24.240, art. 34).',
];

/** Condiciones de Premium en la app de Google Play: ahí cobra Google, con su precio en la moneda de cada país. */
export const PLAY_SUBSCRIPTION_TERMS = [
  'En la app de Google Play, Premium se cobra con **Google Play**, con el medio de pago de tu cuenta de Google y al precio que muestra Google Play antes de pagar.',
  'Se renueva sola hasta que la canceles. Podés cancelarla cuando quieras desde Ajustes o desde Google Play (Pagos y suscripciones); Premium sigue hasta el final del período ya pagado.',
  'Si cambiás de teléfono o reinstalás la app, entrá con la misma cuenta de Google y tocá “Ya compré, restaurar”.',
  'Tenés 10 días corridos desde la contratación para arrepentirte con el botón de arrepentimiento (en Hoy, Ajustes o Premium): '
    + 'se cancela la suscripción, termina Premium y Google Play te devuelve todo lo cobrado (Ley 24.240, art. 34).',
];

/** Mail para pedir el arrepentimiento sin el teléfono de la compra (Res. 424/2020: sin registrarse). */
export function withdrawalMailto(email = CONTACT_EMAIL) {
  const subject = 'Botón de arrepentimiento - My Days Premium';
  const body = 'Hola, quiero arrepentirme de la compra de My Days Premium.\n\n'
    + 'Mail de mi cuenta de Mercado Pago o de Google Play: \n'
    + 'Fecha aproximada de la compra: \n\n'
    + 'Gracias.';
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export const LEGAL_SECTIONS = [
  {
    id: 'datos', title: 'Qué datos guarda la app',
    blocks: [
      'Tus períodos, registros diarios (flujo, síntomas, ánimo, relaciones, peso, temperatura, píldora), notas, ajustes y, si usás el modo embarazo, '
        + 'la fecha de tu última menstruación o del parto se guardan '
        + '**solo en este teléfono**. No salen de él salvo que vos lo decidas (modo pareja o copia de seguridad).',
      'No usamos herramientas de analítica de terceros, rastreadores ni publicidad.',
      '**Estadísticas anónimas**: para saber si la app crece, el teléfono le avisa al servidor, sin ningún identificador, '
        + 'cuando se usa la app ese día, cuando terminás la bienvenida y cuando abrís Premium. El servidor solo suma totales por día: '
        + 'no guarda tu IP ni nada que te identifique, y no lleva datos de tu ciclo. Las apagás en Ajustes → Estadísticas anónimas de uso.',
    ],
  },
  {
    id: 'pareja', title: 'Modo pareja',
    blocks: [
      'Compartís solo lo que elegís en «Qué ve tu pareja». Eso se cifra en tu teléfono (AES-GCM de 256 bits) con una clave que '
        + 'tienen únicamente los dos teléfonos vinculados: el servidor guarda datos cifrados que no puede leer. '
        + 'Si no hay internet, lo que compartís espera en tu teléfono, ya cifrado, y se envía solo cuando vuelve la conexión.',
      'Tu nota privada y la píldora nunca se comparten. Si no compartís la fertilidad, tu pareja no ve nada sobre ella. '
        + 'El embarazo tampoco se comparte salvo que actives «Mi embarazo» (entonces viaja, cifrada, solo la fecha de tu última menstruación).',
      'Los mensajes (respuestas, notas, momentos y el cuestionario) se borran solos del servidor a los 90 días: cada teléfono ya los guardó. '
        + 'Al desvincular, se borra del servidor todo lo que compartieron.',
    ],
  },
  {
    id: 'notificaciones', title: 'Notificaciones',
    blocks: [
      'Si activás las notificaciones, el servidor guarda la dirección que da tu navegador (de Apple o Google) para mandarte avisos, '
        + 'y los avisos de los próximos 7 días, cifrados. Los desactivás cuando quieras desde Recordatorios.',
    ],
  },
  {
    id: 'pagos', title: 'Pagos',
    blocks: [
      'Los pagos los procesa **Mercado Pago**: nunca vemos tu tarjeta. Guardamos solo el estado de la suscripción '
        + '(plan, monto, próxima fecha de cobro y su número en Mercado Pago). El mail que escribís al pagar se lo pasamos a Mercado Pago y no lo guardamos.',
      'En la app de Google Play, los pagos los procesa **Google Play**: nunca vemos tu tarjeta ni tu cuenta de Google. Guardamos solo el estado '
        + 'de la suscripción (plan, próxima fecha de cobro y el comprobante de compra que da Google Play), para confirmarla con Google.',
      'Si creás un **código para recuperar Premium** en otro teléfono, guardamos solo una huella del código (no el código): '
        + 'con ella reconocemos el código cuando lo escribís y no sirve para saber cuál es. Sirve una sola vez.',
    ],
  },
  {
    id: 'arrepentimiento', title: 'Botón de arrepentimiento',
    blocks: [
      'Si contrataste Premium, tenés **10 días corridos** para arrepentirte, sin dar explicaciones y sin costo '
        + '(Ley 24.240, art. 34, y Resolución 424/2020).',
      { list: [
        '**Desde la app**: Ajustes → Botón de arrepentimiento (también está en Hoy y en Premium). Se cancela la suscripción en '
          + 'Mercado Pago o en Google Play, termina Premium en el momento, se te devuelve todo lo cobrado y te damos un código de trámite.',
        '**Sin el teléfono de la compra**: escribinos desde este link con el mail de tu cuenta de Mercado Pago o de Google Play. '
          + 'Te respondemos con el código de trámite dentro de las 24 horas.',
      ] },
      { email: CONTACT_EMAIL, subjectLink: true },
      { note: 'La devolución la hace Mercado Pago o Google Play (según dónde contrataste) al mismo medio de pago; puede tardar lo que tarde tu banco o tarjeta en reflejarla. '
        + 'Guardamos el pedido (código de trámite, fecha y número de suscripción) para poder terminar la devolución.' },
    ],
  },
  {
    id: 'proveedores', title: 'Quién nos ayuda a dar el servicio',
    blocks: [
      { list: [
        '**GitHub Pages**: publica la app.',
        '**Render** (servidor) y **Neon** (base de datos), en Estados Unidos: guardan lo cifrado del modo pareja, '
          + 'las notificaciones y el estado de la suscripción.',
        '**Mercado Pago**: cobra Premium en la web.',
        '**Google Play**: cobra Premium en la app de Google Play.',
      ] },
    ],
  },
  {
    id: 'derechos', title: 'Tus derechos',
    blocks: [
      'Por la Ley 25.326 de Protección de Datos Personales podés acceder a tus datos, corregirlos y borrarlos, y lo podés hacer vos desde la app:',
      { list: [
        '**Acceder y llevártelos**: Ajustes → Copia de seguridad.',
        '**Corregirlos**: editá cualquier día desde el calendario.',
        '**Borrarlos**: Ajustes → Borrar todo. Se borra este teléfono y todo lo que hay en el servidor '
          + '(el vínculo, lo compartido, las notificaciones) y se cancela la suscripción si tenías una.',
      ] },
      'Si algo no te funciona o querés que lo hagamos por vos, escribinos:',
      { email: CONTACT_EMAIL },
      { note: 'La Agencia de Acceso a la Información Pública es la autoridad de control de la Ley 25.326 y atiende '
        + 'las denuncias por incumplimiento.' },
    ],
  },
  {
    id: 'terminos', title: 'Términos de uso',
    blocks: [
      '**My Days no es un dispositivo médico.** Las predicciones son estimaciones a partir de lo que registrás: '
        + 'no sirven como método anticonceptivo ni reemplazan la consulta con tu médica/o.',
      'Usá la app para vos y con tu consentimiento: no la uses para registrar o mirar los datos de otra persona sin que lo sepa.',
      { h3: 'Premium' },
      { list: SUBSCRIPTION_TERMS },
      { h3: 'Premium en la app de Google Play' },
      { list: PLAY_SUBSCRIPTION_TERMS },
    ],
  },
  {
    id: 'contacto', title: 'Contacto',
    blocks: [
      'Para consultas, problemas, devoluciones o cualquier pedido sobre tus datos, escribinos. Respondemos en español.',
      { email: CONTACT_EMAIL },
    ],
  },
];

/** Parte un texto en trozos { text, bold } según los **…**. */
export function inlineParts(text) {
  return text.split('**').map((t, i) => ({ text: t, bold: i % 2 === 1 })).filter((p) => p.text);
}

const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const strong = (text) => `<strong>${escape(text)}</strong>`;
const inlineHtml = (text) => inlineParts(text).map((p) => (p.bold ? strong(p.text) : escape(p.text))).join('');
const listItem = (text) => `<li>${inlineHtml(text)}</li>`;

/** HTML de un bloque (para la página pública). */
export function blockHtml(b) {
  if (typeof b === 'string') return `<p>${inlineHtml(b)}</p>`;
  if (b.list) return `<ul>${b.list.map(listItem).join('')}</ul>`;
  if (b.h3) return `<h3>${escape(b.h3)}</h3>`;
  if (b.note) return `<p class="note">${inlineHtml(b.note)}</p>`;
  if (b.email && b.subjectLink) return `<p><a href="${escape(withdrawalMailto(b.email))}">Pedir el arrepentimiento por mail</a></p>`;
  if (b.email) return `<p><a href="mailto:${escape(b.email)}">${escape(b.email)}</a></p>`;
  return '';
}

function sectionHtml(s) {
  const body = s.blocks.map(blockHtml).join('');
  return `<section id="${s.id}"><h2>${escape(s.title)}</h2>${body}</section>`;
}

/** Cuerpo de la página pública /privacidad/ (el resto de la página lo arma vite.config.js). */
export function legalPageBody() {
  const sections = LEGAL_SECTIONS.map(sectionHtml).join('\n');
  return `<p class="summary">${inlineHtml(LEGAL_SUMMARY)}</p>\n<p class="note">Última actualización: ${escape(LEGAL_UPDATED)}.</p>\n${sections}`;
}
