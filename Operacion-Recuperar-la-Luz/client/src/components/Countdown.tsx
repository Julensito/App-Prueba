import type { TimerState } from '../../../shared/types';
import { formatHMS, useRemaining } from '../hooks';

export function Countdown({ timer, receivedAt, big }: { timer: TimerState | null | undefined; receivedAt: number; big?: boolean }) {
  const remaining = useRemaining(timer, receivedAt);
  const { h, m, s } = formatHMS(remaining);
  const st = timer?.status ?? 'idle';
  const cls = [
    'countdown',
    big ? 'big' : '',
    st,
    st === 'running' && remaining <= 60_000 ? 'critical' : st === 'running' && remaining <= 5 * 60_000 ? 'warning' : '',
  ].join(' ');
  const label =
    st === 'idle' ? 'MISIÓN EN ESPERA' : st === 'paused' ? 'CONTADOR EN PAUSA' : st === 'finished' ? 'MISIÓN FINALIZADA' : remaining <= 0 ? 'TIEMPO AGOTADO' : 'TIEMPO RESTANTE';
  const group = (v: string, unit: string) => (
    <div className="digit-group">
      <div className="digit-pair" aria-hidden="true">
        <span>{v[0]}</span>
        <span>{v[1]}</span>
      </div>
      <div className="digit-unit">{unit}</div>
    </div>
  );
  return (
    <div className={cls} role="timer" aria-label={`${label}: ${h} horas, ${m} minutos, ${s} segundos`}>
      <div className="countdown-label">{label}</div>
      <div className="digits">
        {group(h, 'HORAS')}
        <div className="digit-sep">:</div>
        {group(m, 'MINUTOS')}
        <div className="digit-sep">:</div>
        {group(s, 'SEGUNDOS')}
      </div>
    </div>
  );
}
