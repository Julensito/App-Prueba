import type { ChallengeBlock } from '../../../shared/types';

function Sortable({ title, items, order, onChange }: { title: string; items: string[]; order: string[]; onChange: (o: string[]) => void }) {
  const list = order.length ? order : items;
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <div>
      <p className="table-title">{title}</p>
      <ol className="sortable">
        {list.map((it, i) => (
          <li key={it}>
            <span className="pos">{i + 1}</span>
            <span className="txt">{it}</span>
            <span className="arrows">
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Subir «${it}»`}>▲</button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label={`Bajar «${it}»`}>▼</button>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function DesignProposals() {
  return (
    <div className="proposals">
      <figure className="proposal" style={{ margin: 0 }}>
        <div className="proposal-label">PROPUESTA A</div>
        <div className="proposal-art pA">
          <div className="deco" /><div className="deco2" />
          <div className="n">Halo Robotics</div>
          <div className="s">¡¡Robots para aprender!!</div>
          <div className="b">La robótica educativa más innovadora, divertida, moderna y alucinante del mundo entero.</div>
          <div className="cta">¡¡Descúbrelo YA!!</div>
        </div>
      </figure>
      <figure className="proposal" style={{ margin: 0 }}>
        <div className="proposal-label">PROPUESTA B</div>
        <div className="proposal-art pB">
          <div className="logo" />
          <div className="n">halo robotics</div>
          <div className="s">robots_educativos</div>
          <div className="b">Kits de robótica educativa para colegios con formación para docentes y seguimiento del aprendizaje.</div>
          <div className="cta">más info</div>
        </div>
      </figure>
      <figure className="proposal" style={{ margin: 0 }}>
        <div className="proposal-label">PROPUESTA C</div>
        <div className="proposal-art pC">
          <div className="logo"><div className="ring" /><div className="n">HALO</div></div>
          <div className="s">Robótica educativa que se entiende</div>
          <div className="b">Kits y formación para colegios · Seguimiento del aprendizaje</div>
          <div className="cta">Solicitar demo</div>
        </div>
      </figure>
    </div>
  );
}

function StoreMock() {
  return (
    <div className="store" aria-label="Captura de la tienda NOCTUA">
      <div className="store-url"><span className="nosec">⚠ No seguro</span> http://noctua-lamparas.shop/producto/lampara-orbe</div>
      <div className="store-head"><span className="store-logo">NOCTUA</span><span style={{ fontSize: '0.7rem', fontFamily: 'system-ui' }}>Carrito (0)</span></div>
      <div className="store-body">
        <div className="store-img">[imagen sin descripción]</div>
        <div>
          <div className="store-title">Lámpara Orbe</div>
          <div className="store-price">149,00 €</div>
          <div className="store-desc">Lámpara de diseño en latón y vidrio soplado. Bombilla no incluida. Consulte condiciones. Sin reseñas todavía.</div>
          <span className="store-btn">añadir</span>
          <div className="store-note">Para comprar es obligatorio crear una cuenta.</div>
        </div>
      </div>
      <div className="store-steps">
        <div><b>Paso 3 de 4 · Envío:</b> gastos de envío <b>+12,90 €</b> (se muestran por primera vez aquí)</div>
        <div><b>Paso 4 de 4 · Pago:</b> solo transferencia bancaria. El pedido se envía al recibir el pago.</div>
        <div>Política de devoluciones: <i>no disponible</i></div>
      </div>
      <div className="store-popup"><b>¡SUSCRÍBETE!</b>Déjanos tu email para seguir navegando ✕</div>
    </div>
  );
}

export function ChallengeBlocks({
  blocks,
  sortOrders,
  onSort,
}: {
  blocks: ChallengeBlock[];
  sortOrders: Record<string, string[]>;
  onSort: (id: string, order: string[]) => void;
}) {
  return (
    <div className="stack">
      {blocks.map((b, i) => {
        switch (b.type) {
          case 'heading':
            return <h3 key={i}>{b.text}</h3>;
          case 'paragraph':
            return <p key={i} style={{ margin: 0 }}>{b.text}</p>;
          case 'list':
            return b.ordered ? (
              <ol key={i} className="instructions">{b.items.map((t) => <li key={t}>{t}</li>)}</ol>
            ) : (
              <ul key={i} className="plain">{b.items.map((t) => <li key={t}>{t}</li>)}</ul>
            );
          case 'callout':
            return (
              <div key={i} className={'alert ' + (b.tone === 'warning' ? 'warn' : b.tone)}>
                {b.title && <span className="alert-title">{b.title}</span>}
                {b.text}
              </div>
            );
          case 'table':
            return (
              <div key={i}>
                <p className="table-title">{b.title}</p>
                <div className="table-wrap">
                  <table className="data">
                    <thead><tr>{b.headers.map((h) => <th key={h}>{h}</th>)}</tr></thead>
                    <tbody>{b.rows.map((r, ri) => <tr key={ri}>{r.map((c, ci) => <td key={ci}>{c}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              </div>
            );
          case 'fragments':
            return (
              <div key={i}>
                <p className="table-title">{b.title}</p>
                <div className="fragments">
                  {b.items.map((f) => (
                    <div key={f.code} className="fragment"><span className="fragment-code">{f.code}</span><span>{f.text}</span></div>
                  ))}
                </div>
              </div>
            );
          case 'designProposals':
            return <DesignProposals key={i} />;
          case 'storeMock':
            return <StoreMock key={i} />;
          case 'sortable':
            return <Sortable key={i} title={b.title} items={b.items} order={sortOrders[b.id] ?? []} onChange={(o) => onSort(b.id, o)} />;
          case 'cipher':
            return (
              <div key={i}>
                <p className="table-title">{b.title}</p>
                <div className="cipher">{b.text}</div>
              </div>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
