import { useEffect } from 'react';
import { FINAL_WORD } from '../../../shared/types';

/** Pantalla luminosa final: animación de recuperación de la luz + señal para el profesor. */
export function LightRestored({ teamName, onReplay }: { teamName?: string; onReplay?: () => void }) {
  useEffect(() => {
    document.body.classList.add('light-on');
    return () => document.body.classList.remove('light-on');
  }, []);
  return (
    <div className="light-stage" role="alert">
      <div className="rays" />
      <div className="flash" />
      <div className="content">
        <div className="light-sub">MISIÓN COMPLETADA</div>
        <h1 className="light-title">LUZ RECUPERADA</h1>
        <div className="light-word" aria-label={FINAL_WORD}>
          {[...FINAL_WORD].map((l, i) => (
            <span key={i} style={{ animationDelay: `${1.6 + i * 0.25}s` }}>{l}</span>
          ))}
        </div>
        <p className="light-msg">
          ¡Enhorabuena, {teamName ? <b>{teamName}</b> : 'agentes'}! Habéis superado las siete pruebas y reactivado el sistema.
          La luz vuelve al aula gracias a vuestro conocimiento: <i>la luz vuelve cuando el conocimiento se comparte</i>.
        </p>
        <div className="signal"><span className="bulb" /> SEÑAL PARA EL PROFESOR: ENCENDED LAS LUCES DEL AULA</div>
        {onReplay && (
          <div style={{ marginTop: 20 }}>
            <button className="btn sm" style={{ color: '#1b1f3b', borderColor: '#1b1f3b' }} onClick={onReplay}>↺ Repetir animación</button>
          </div>
        )}
      </div>
    </div>
  );
}
