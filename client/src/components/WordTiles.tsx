export function WordTiles({ word, caption }: { word: (string | null)[]; caption?: string }) {
  const complete = word.every(Boolean);
  return (
    <div>
      <div className={'word' + (complete ? ' complete' : '')} aria-label={'Palabra final: ' + word.map((l) => l ?? 'oculta').join(', ')}>
        {word.map((l, i) => (
          <div key={i} className={'tile ' + (l ? 'on' : 'locked')} style={l ? { animationDelay: complete ? `${i * 0.18}s` : '0s' } : undefined}>
            {l ?? ''}
          </div>
        ))}
      </div>
      {caption && <div className="word-caption">{caption}</div>}
    </div>
  );
}
