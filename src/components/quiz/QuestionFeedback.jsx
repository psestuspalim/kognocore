import { BookOpen, Check, CircleHelp, MessageSquareWarning, X } from 'lucide-react';
import MathText from './MathText';
import { cleanQuizDisplayText } from '@/lib/quiz-display-text';

const firstText = (...values) => values
  .filter(value => typeof value === 'string')
  .map(cleanQuizDisplayText)
  .find(Boolean) || '';

export default function QuestionFeedback({ question, selectedOption, correctOption, selectedLabel = '', correctLabel = '' }) {
  const isCorrect = selectedOption?.isCorrect === true;
  const hasSelection = Boolean(selectedOption);
  const explanation = firstText(question?.justificacion, question?.justificación, question?.feedback, question?.explanation, correctOption?.rationale, correctOption?.r);
  const optionExplanation = firstText(selectedOption?.rationale, selectedOption?.r);
  const showOptionExplanation = hasSelection && !isCorrect && optionExplanation
    && optionExplanation.replace(/\s+/g, ' ').toLocaleLowerCase('es') !== explanation.replace(/\s+/g, ' ').toLocaleLowerCase('es');

  const StatusIcon = !hasSelection ? CircleHelp : isCorrect ? Check : X;
  const tileClass = !hasSelection ? 'bg-slate-100 text-slate-600' : isCorrect ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700';
  const titleClass = !hasSelection ? 'text-slate-900' : isCorrect ? 'text-emerald-700' : 'text-rose-700';
  const title = !hasSelection ? 'Solución' : isCorrect ? 'Correcta' : 'Incorrecta';
  const subtitle = !hasSelection
    ? (correctLabel ? `Sin responder · la correcta es ${correctLabel}` : 'Sin responder')
    : isCorrect
      ? `Elegiste ${selectedLabel}`
      : `Elegiste ${selectedLabel}${correctLabel ? ` · la correcta es ${correctLabel}` : ''}`;

  return (
    <>
      <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-5 sm:px-6">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${tileClass}`}>
          <StatusIcon className="h-[18px] w-[18px]" strokeWidth={2.5} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className={`text-base font-semibold leading-tight ${titleClass}`}>{title}</p>
          <p className="mt-0.5 text-[13px] text-slate-500">{subtitle}</p>
        </div>
      </div>

      <div className="space-y-5 px-5 py-5 sm:px-6">
        {showOptionExplanation && <section className="space-y-2.5">
          <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-slate-500">
            <MessageSquareWarning className="h-[15px] w-[15px]" aria-hidden="true" />Sobre tu elección
          </h3>
          <div className="text-pretty text-[15px] leading-relaxed text-slate-700"><MathText text={optionExplanation} /></div>
        </section>}

        {explanation ? (
          <section className={showOptionExplanation ? 'space-y-2.5 border-t border-slate-100 pt-5' : 'space-y-2.5'}>
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-slate-500">
              <BookOpen className="h-[15px] w-[15px]" aria-hidden="true" />Explicación
            </h3>
            <div className="text-pretty text-[15px] leading-relaxed text-slate-700"><MathText text={explanation} /></div>
          </section>
        ) : (
          !showOptionExplanation && <p className="text-[15px] leading-relaxed text-slate-500">Esta pregunta no tiene explicación registrada.</p>
        )}
      </div>
    </>
  );
}
