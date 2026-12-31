import { useEffect, useRef, useState } from 'react';
import type { PresenceAnswer } from './presence';
import { PresenceBadge } from './PresenceBadge';
import { dayMonthLabel } from '../ui/screenDate';
import type { AssignmentStatus, Schedule } from './types';

export interface PresenceRowProps {
  roleName: string;
  schedule: Pick<Schedule, 'title' | 'date'>;
  status: AssignmentStatus;
  /** Falso quando a escala já passou: mostra só o selo. */
  canAnswer: boolean;
  /** Grava a resposta; rejeita se não gravou e ainda dá para tentar de novo. */
  onAnswer(answer: PresenceAnswer): Promise<void>;
}

const OFFLINE = 'Sem conexão. Conecte-se à internet para responder.';
const FALLBACK = 'Não foi possível salvar sua resposta. Tente de novo.';

/** Uma função da pessoa numa escala. Pendente tem os botões; ao tocar, eles dão lugar ao selo. */
export function PresenceRow({ roleName, schedule, status, canAnswer, onAnswer }: PresenceRowProps) {
  const [saving, setSaving] = useState<PresenceAnswer | null>(null);
  const [failure, setFailure] = useState<{ answer: PresenceAnswer; text: string } | null>(null);
  const badgeRef = useRef<HTMLSpanElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const absentRef = useRef<HTMLButtonElement>(null);

  // Os botões somem com o foco dentro: ele vai para o selo e, se a gravação falha, volta ao botão.
  useEffect(() => {
    if (saving) badgeRef.current?.focus();
  }, [saving]);
  useEffect(() => {
    if (failure) (failure.answer === 'confirmed' ? confirmRef : absentRef).current?.focus();
  }, [failure]);

  async function answer(value: PresenceAnswer) {
    if (!navigator.onLine) {
      setFailure({ answer: value, text: OFFLINE });
      return;
    }
    setFailure(null);
    setSaving(value);
    try {
      await onAnswer(value);
    } catch {
      setFailure({ answer: value, text: FALLBACK });
    } finally {
      setSaving(null);
    }
  }

  const open = canAnswer && status === 'pending' && saving === null;
  // Com a data: o mesmo título se repete toda semana, e a resposta não tem volta.
  const { day, month } = dayMonthLabel(schedule.date);
  const where = `${roleName}, ${schedule.title}, ${day} ${month}`;
  return (
    <div role="group" aria-label={`Sua presença em ${roleName}`} className="presenca">
      <div className="presenca-linha">
        <span className="presenca-funcao">{roleName}</span>
        <span ref={badgeRef} tabIndex={-1} className="presenca-selo">
          {saving && <span className="presenca-salvando">Salvando…</span>}
          <PresenceBadge status={saving ?? status} />
        </span>
      </div>
      {open && (
        <div className="presenca-acoes">
          <button
            ref={confirmRef}
            type="button"
            className="btn btn-primary"
            aria-label={`Confirmar presença em ${where}`}
            onClick={() => void answer('confirmed')}
          >
            Confirmar presença
          </button>
          <button
            ref={absentRef}
            type="button"
            className="btn"
            aria-label={`Marcar ausente em ${where}`}
            onClick={() => void answer('absent')}
          >
            Marcar ausente
          </button>
        </div>
      )}
      {failure && open && (
        <p role="alert" className="error-box">
          {failure.text}
        </p>
      )}
    </div>
  );
}

/** Por que a resposta não valeu. Fica fora da linha, que pode ter sumido, e recebe o foco dela. */
export function RefusedNotice({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <p ref={ref} tabIndex={-1} role="alert" className="error-box">
      {text}
    </p>
  );
}

/** A resposta não muda pela tela: diz a quem pedir. */
export function PresenceHint() {
  return (
    <p className="presenca-ajuda">
      Precisa mudar a resposta? Peça a um admin para remover e adicionar você de novo.
    </p>
  );
}
