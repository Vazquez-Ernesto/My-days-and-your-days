import Header from '../components/Header.jsx';
import { LEGAL_SECTIONS, LEGAL_SUMMARY, LEGAL_UPDATED, SUBSCRIPTION_TERMS, PLAY_SUBSCRIPTION_TERMS, inlineParts, withdrawalMailto } from '../lib/legal.js';

/** Texto con **negritas** (ver src/lib/legal.js). */
function Inline({ text }) {
  return inlineParts(text).map((p) => (p.bold ? <strong key={`b:${p.text}`}>{p.text}</strong> : <span key={`t:${p.text}`}>{p.text}</span>));
}

function Block({ block }) {
  if (typeof block === 'string') return <p><Inline text={block} /></p>;
  if (block.list) return <ul>{block.list.map((li) => <li key={li}><Inline text={li} /></li>)}</ul>;
  if (block.h3) return <h3>{block.h3}</h3>;
  if (block.note) return <p className="muted small"><Inline text={block.note} /></p>;
  if (block.email && block.subjectLink) return <p><a href={withdrawalMailto(block.email)}>Pedir el arrepentimiento por mail</a></p>;
  if (block.email) return <p><a href={`mailto:${block.email}`}>{block.email}</a></p>;
  return null;
}

const blockKey = (b) => (typeof b === 'string' ? b : b.h3 ?? b.note ?? b.email ?? b.list.join('|'));

/** Condiciones de Premium: se muestran en Términos y en la pantalla de planes, antes de pagar. */
export function SubscriptionTerms({ play = false }) {
  const terms = play ? PLAY_SUBSCRIPTION_TERMS : SUBSCRIPTION_TERMS;
  return <ul>{terms.map((t) => <li key={t}><Inline text={t} /></li>)}</ul>;
}

/**
 * Cada sección es un <details> nativo (guía `search-hidden-content`): se abre con teclado,
 * lo anuncian los lectores de pantalla y la búsqueda del navegador encuentra el texto aunque esté cerrado.
 * El texto vive en src/lib/legal.js (el mismo que la página pública /privacidad/).
 */
export default function Privacy({ onBack }) {
  return (
    <section className="screen">
      <Header title="Privacidad y términos" onBack={onBack} />

      <div className="card stack">
        <p><Inline text={LEGAL_SUMMARY} /></p>
        <p className="muted small">Última actualización: {LEGAL_UPDATED}.</p>
      </div>

      <div className="legal stack">
        {LEGAL_SECTIONS.map((s, i) => (
          <details key={s.id} className="legal-section" open={i === 0}>
            <summary><h2>{s.title}</h2></summary>
            <div className="legal-section__body">
              {s.blocks.map((b) => <Block key={blockKey(b)} block={b} />)}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
