import { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Lightbulb, ChevronLeft, Bookmark, ZoomIn, Check, X, Target } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { client } from '@/api/client';
import MathText from './MathText';
import ImageQuestionView from './ImageQuestionView';
import OpenEndedQuestionView from './OpenEndedQuestionView';
import QuizReviewBar from './QuizReviewBar';
import QuestionFeedback from './QuestionFeedback';
import { OPEN_ENDED_TYPES, normalizeQuestionType } from '@/lib/quiz-normalization';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const getLetterPrefix = (index) => LETTERS[index] || String(index + 1);

function Kbd({ children, className = '' }) {
  return (
    <kbd className={`inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-md border border-b-2 border-slate-300 bg-white px-1.5 font-mono text-xs font-medium text-slate-700 ${className}`}>
      {children}
    </kbd>
  );
}

export default function QuestionView({
  question,
  questionNumber,
  totalQuestions,
  correctAnswers = 0,
  wrongAnswers = 0,
  onAnswer,
  onCorrectAnswer,
  onNext,
  onPrev = null,
  savedAnswer,
  answerLog = [],
  onBack,
  onMarkForReview,
  previousAttempts = [],
  quizId,
  userEmail,
  settings = {},
  quizTitle = '',
  subjectId = null,
  sessionId = null,
  initialIsMarked = false,
  isReviewMode = false,
  reviewDetails = null
}) {
  const showHintSetting = settings.show_hint !== false;
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [isMarked, setIsMarked] = useState(initialIsMarked);
  const [isImageZoomed, setIsImageZoomed] = useState(false);
  const answerLock = useRef(false);
  const scrollContainerRef = useRef(null);
  const feedbackContainerRef = useRef(null);
  const questionTitleRef = useRef(null);

  // Auto-scroll gently to feedback on mobile
  useEffect(() => {
    if (showFeedback && typeof window !== 'undefined' && window.innerWidth < 1024) {
      const timer = setTimeout(() => {
        feedbackContainerRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [showFeedback]);

  // Restoring an answer must not move the question or collapse its hint.
  useEffect(() => {
    const opts = question?.answerOptions || question?.options || [];
    const targetText = String(savedAnswer?.selected_answer || savedAnswer?.rawSelectedAnswer || '').trim().toLowerCase();
    const targetLabel = String(savedAnswer?.selected_label || savedAnswer?.label || '').trim().toLowerCase();

    let savedIndex = opts.findIndex(o => {
      const oText = String(o.text || '').trim().toLowerCase();
      const oLabel = String(o.label || '').trim().toLowerCase();
      if (targetText && oText === targetText) return true;
      if (targetLabel && (oLabel === targetLabel || oText.startsWith(targetLabel + ')'))) return true;
      return false;
    });

    setSelectedAnswer(savedIndex >= 0 ? savedIndex : null);
    setShowFeedback(isReviewMode || savedIndex >= 0);
    answerLock.current = isReviewMode || savedIndex >= 0;
  }, [questionNumber, question, savedAnswer, isReviewMode]);

  useEffect(() => {
    setIsMarked(initialIsMarked);
  }, [initialIsMarked, questionNumber]);

  useEffect(() => {
    setShowHint(false);
    setIsImageZoomed(false);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'instant' });
    feedbackContainerRef.current?.scrollTo({ top: 0, behavior: 'instant' });
    questionTitleRef.current?.focus({ preventScroll: true });
  }, [questionNumber, question]);

  // Actualizar sesión en vivo
  useEffect(() => {
    const updateSession = async () => {
      if (sessionId) {
        try {
          await client.entities.QuizSession.update(sessionId, {
            current_question: questionNumber,
            score: correctAnswers,
            wrong_count: wrongAnswers,
            last_activity: new Date().toISOString()
          });
        } catch (error) {
          console.error('Error updating session:', error);
        }
      }
    };
    updateSession();
  }, [sessionId, questionNumber, correctAnswers, wrongAnswers]);

  // Normalize options
  const options = question?.answerOptions || question?.options || [];

  const handleSelectAnswer = useCallback((index) => {
    if (answerLock.current || showFeedback || index < 0 || index >= options.length) return;
    answerLock.current = true;
    setSelectedAnswer(index);
    setShowFeedback(true);
    if (onNext) onAnswer(Boolean(options[index].isCorrect), options[index], question);
  }, [showFeedback, options, onAnswer, onNext, question]);

  const selectedOption = selectedAnswer !== null ? options[selectedAnswer] : null;
  const correctIndex = options.findIndex(o => o.isCorrect);
  const correctOption = correctIndex >= 0 ? options[correctIndex] : null;

  const handleNext = useCallback(() => {
    if (!showFeedback) return;
    if (onNext) onNext();
    else if (onAnswer) onAnswer(Boolean(selectedOption?.isCorrect), selectedOption, question);
    else if (onBack) onBack();
  }, [showFeedback, onNext, onAnswer, onBack, selectedOption, question]);

  const handleToggleMark = useCallback(() => {
    setIsMarked(prev => {
      const nextState = !prev;
      if (onMarkForReview) onMarkForReview(question, nextState);
      return nextState;
    });
  }, [onMarkForReview, question]);

  // Soporte para atajos de teclado (A, B, C, D, 1, 2, 3, 4, M, Enter, Espacio, Flecha)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || isImageZoomed ||
        e.target.closest('button, a, input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;

      const key = e.key.toLowerCase();

      if (key === 'arrowleft' && onPrev) {
        e.preventDefault();
        onPrev();
        return;
      }

      if (key === 'm' && !isReviewMode) {
        e.preventDefault();
        handleToggleMark();
        return;
      }

      if (!showFeedback && !isReviewMode) {
        if (key === 'a' || key === '1') handleSelectAnswer(0);
        else if (key === 'b' || key === '2') handleSelectAnswer(1);
        else if (key === 'c' || key === '3') handleSelectAnswer(2);
        else if (key === 'd' || key === '4') handleSelectAnswer(3);
        else if (key === 'e' || key === '5') handleSelectAnswer(4);
      } else {
        if (key === 'enter' || key === ' ' || key === 'arrowright') {
          e.preventDefault();
          if (onNext) onNext();
          else handleNext();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showFeedback, isReviewMode, handleSelectAnswer, handleNext, handleToggleMark, onNext, onPrev, isImageZoomed]);

  const qType = normalizeQuestionType(question?.tipo || question?.type || '');
  const isOpenEnded = OPEN_ENDED_TYPES.has(qType) || (options.length === 0 && Boolean(question?.respuesta || question?.blancos));
  if (isOpenEnded) {
    return (
      <OpenEndedQuestionView
        question={question}
        questionNumber={questionNumber}
        totalQuestions={totalQuestions}
        correctAnswers={correctAnswers}
        wrongAnswers={wrongAnswers}
        onNext={onNext}
        onPrev={onPrev}
        onAnswer={onAnswer}
        savedAnswer={savedAnswer}
        onCorrectAnswer={onCorrectAnswer}
        onBack={onBack}
        onMarkForReview={onMarkForReview}
        initialIsMarked={initialIsMarked}
        isReviewMode={isReviewMode}
        reviewDetails={reviewDetails}
      />
    );
  }

  if (question?.type === 'image' && options.length === 0) {
    return (
      <ImageQuestionView
        question={question}
        questionNumber={questionNumber}
        totalQuestions={totalQuestions}
        correctAnswers={correctAnswers}
        wrongAnswers={wrongAnswers}
        onNext={onNext}
        onAnswer={(isCorrect, details) => onAnswer(isCorrect, details, question)}
        onBack={onBack}
        onMarkForReview={onMarkForReview}
        initialIsMarked={initialIsMarked}
      />
    );
  }

  const getOptionStyle = (index) => {
    const isSelected = selectedAnswer === index;
    const isCorrect = Boolean(options[index]?.isCorrect);
    const isRevealed = showFeedback;

    const baseStyle = "group flex min-h-14 w-full items-center gap-3.5 rounded-xl border px-3.5 py-2.5 text-left transition-colors duration-150 motion-reduce:transition-none touch-manipulation focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2";

    if (isRevealed && isCorrect) {
      return `${baseStyle} border-[1.5px] border-emerald-400 bg-emerald-50 text-emerald-950`;
    }
    if (isRevealed && isSelected) {
      return `${baseStyle} border-[1.5px] border-rose-400 bg-rose-50 text-rose-950`;
    }
    if (isRevealed) {
      return `${baseStyle} border-slate-200/70 bg-white text-slate-500`;
    }
    if (isSelected) {
      return `${baseStyle} border-slate-900 bg-slate-50 text-slate-900 ring-2 ring-slate-900`;
    }
    return `${baseStyle} border-slate-200 bg-white text-slate-900 cursor-pointer hover:border-slate-400 hover:bg-slate-50`;
  };

  const getLetterBadge = (index) => {
    const isSelected = selectedAnswer === index;
    const isCorrect = Boolean(options[index]?.isCorrect);
    const isRevealed = showFeedback;

    if (isRevealed && isCorrect) {
      return (
        <span aria-hidden="true" className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-700 text-white">
          <Check className="h-4 w-4" strokeWidth={3} />
        </span>
      );
    }
    if (isRevealed && isSelected) {
      return (
        <span aria-hidden="true" className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-700 text-white">
          <X className="h-4 w-4" strokeWidth={3} />
        </span>
      );
    }

    const badgeClass = isRevealed
      ? 'bg-slate-100 text-slate-500'
      : isSelected
        ? 'bg-slate-900 text-white'
        : 'bg-slate-100 text-slate-700 group-hover:bg-slate-200';

    return (
      <span aria-hidden="true" className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[13px] font-semibold transition-colors ${badgeClass}`}>
        {getLetterPrefix(index)}
      </span>
    );
  };

  const getOptionTag = (index) => {
    if (!showFeedback) return null;
    const isSelected = selectedAnswer === index;
    const isCorrect = Boolean(options[index]?.isCorrect);
    if (isCorrect) return { text: isSelected ? 'Tu respuesta · correcta' : 'Correcta', className: 'text-emerald-700' };
    if (isSelected) return { text: 'Tu respuesta', className: 'text-rose-700' };
    return null;
  };

  const answeredCount = correctAnswers + wrongAnswers;
  const progressPercent = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;
  const accuracyPercent = answeredCount > 0 ? Math.round((correctAnswers / answeredCount) * 100) : 0;
  const isLastQuestion = questionNumber === totalQuestions;
  const nextLabel = isLastQuestion ? (isReviewMode ? 'Volver' : 'Ver resultados') : 'Siguiente pregunta';

  // Segmented progress: one tick per question, colored by its result.
  const useSegments = totalQuestions > 0 && totalQuestions <= 120;
  const answeredByIndex = new Map(
    (answerLog || []).map((entry, index) => [
      Number.isInteger(entry?.answer_index) ? entry.answer_index : index,
      Boolean(entry?.is_correct)
    ])
  );
  const segmentClass = (index) => {
    if (index === questionNumber - 1) {
      if (showFeedback && selectedOption) return selectedOption.isCorrect ? 'bg-emerald-600' : 'bg-rose-600';
      return 'bg-slate-900';
    }
    if (!answeredByIndex.has(index)) return 'bg-slate-200';
    return answeredByIndex.get(index) ? 'bg-emerald-600' : 'bg-rose-600';
  };

  return (
    <div className="quiz-screen fixed inset-0 z-50 flex h-dvh flex-col overflow-hidden bg-slate-50 font-sans">

      {/* Header */}
      {isReviewMode && reviewDetails ? (
        <QuizReviewBar
          questionNumber={questionNumber}
          totalQuestions={totalQuestions}
          correctAnswers={correctAnswers}
          wrongAnswers={wrongAnswers}
          onBack={onBack}
          reviewDetails={reviewDetails}
        />
      ) : (
        <header className="z-20 shrink-0 border-b border-slate-200 bg-white px-3 pb-3 pt-[max(0.625rem,env(safe-area-inset-top))] sm:px-6">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <button
              onClick={onBack}
              className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-[10px] border border-slate-200 bg-white pl-2.5 pr-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100"
              title="Salir del cuestionario"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Salir</span>
            </button>

            <div className="order-last w-full min-w-0 text-left sm:order-none sm:w-auto sm:flex-1 sm:text-center">
              {quizTitle && <p className="truncate text-xs font-medium tracking-wide text-slate-500" title={quizTitle}>{quizTitle}</p>}
              <p className="mt-0.5 text-[15px] font-semibold text-slate-900">
                Pregunta {questionNumber} <span className="font-medium text-slate-500">de {totalQuestions}</span>
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span title="Aciertos" className="inline-flex h-7 items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 text-[13px] font-semibold text-emerald-700">
                <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                {correctAnswers}<span className="sr-only"> aciertos</span>
              </span>
              <span title="Errores" className="inline-flex h-7 items-center gap-1.5 rounded-full bg-rose-50 px-2.5 text-[13px] font-semibold text-rose-700">
                <X className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                {wrongAnswers}<span className="sr-only"> errores</span>
              </span>
              {answeredCount > 0 && (
                <span title="Porcentaje de aciertos" className="inline-flex h-7 items-center rounded-full bg-slate-100 px-2.5 text-[13px] font-semibold text-slate-700">
                  {accuracyPercent} %
                </span>
              )}
              <button
                onClick={handleToggleMark}
                title={isMarked ? 'Marcada para revisión' : 'Marcar para revisión'}
                aria-label={isMarked ? 'Quitar marca de revisión' : 'Marcar para revisión'}
                aria-pressed={isMarked}
                className={`ml-1 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border transition-colors ${
                  isMarked
                    ? 'border-amber-300 bg-amber-50 text-amber-600'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Bookmark className={`h-[18px] w-[18px] ${isMarked ? 'fill-amber-400' : ''}`} />
              </button>
            </div>
          </div>

          {totalQuestions > 0 && (
            <div
              role="progressbar"
              aria-label="Preguntas contestadas"
              aria-valuenow={answeredCount}
              aria-valuemin={0}
              aria-valuemax={totalQuestions}
              className="mx-auto mt-2.5 max-w-[1200px]"
            >
              {useSegments ? (
                <div aria-hidden="true" className="flex h-1.5 gap-px sm:gap-0.5">
                  {Array.from({ length: totalQuestions }, (_, index) => (
                    <div key={index} className={`flex-1 rounded-sm ${segmentClass(index)}`} />
                  ))}
                </div>
              ) : (
                <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full rounded-full bg-slate-900" style={{ width: `${progressPercent}%` }} />
                </div>
              )}
            </div>
          )}
        </header>
      )}

      {/* Content */}
      <main
        ref={scrollContainerRef}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-7"
      >
        <div className="mx-auto grid w-full max-w-[1200px] items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(21rem,1fr)] lg:gap-6">
          <section aria-label="Pregunta y opciones" className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-8">
            <div className="space-y-6">

              {/* Question text */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500">Pregunta {questionNumber}</p>
                  {question?.serie && (
                    <span className="inline-flex items-center rounded-md border border-amber-200/60 bg-amber-50 px-2.5 py-1 text-sm font-medium text-amber-800">
                      Serie: {question.serie}
                    </span>
                  )}
                </div>
                <h1 ref={questionTitleRef} tabIndex={-1} className="text-pretty text-lg font-medium leading-[1.55] text-slate-900 outline-none sm:text-[21px]">
                  <MathText text={question?.question || question?.text} />
                </h1>
              </div>

              {/* Clinical image */}
              {question?.imageUrl && (
                <div className="group relative flex max-h-[18dvh] items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
                  <img
                    src={question.imageUrl}
                    alt="Imagen clínica"
                    className="mx-auto max-h-[16dvh] w-auto cursor-pointer rounded-lg object-contain"
                    onClick={() => setIsImageZoomed(true)}
                  />
                  <button
                    type="button"
                    onClick={() => setIsImageZoomed(true)}
                    className="absolute bottom-3 right-3 flex items-center gap-1 rounded-lg bg-slate-900/80 px-2.5 py-1 text-xs text-white backdrop-blur-xs hover:bg-slate-900"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                    <span>Ampliar</span>
                  </button>
                </div>
              )}

              {/* Image zoom modal */}
              {question?.imageUrl && (
                <Dialog open={isImageZoomed} onOpenChange={setIsImageZoomed}>
                  <DialogContent className="z-[60] max-w-4xl bg-white" aria-describedby={undefined}>
                    <DialogHeader><DialogTitle>Imagen de la pregunta {questionNumber}</DialogTitle></DialogHeader>
                    <img
                      src={question.imageUrl}
                      alt="Imagen ampliada"
                      className="mx-auto max-h-[75dvh] w-auto rounded-xl object-contain"
                    />
                  </DialogContent>
                </Dialog>
              )}

              {/* Hint */}
              {question?.hint && showHintSetting && (
                <div>
                  <button
                    onClick={() => setShowHint(!showHint)}
                    aria-expanded={showHint}
                    className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-amber-800 transition-colors hover:text-amber-900"
                  >
                    <Lightbulb className="h-3.5 w-3.5" />
                    <span>{showHint ? 'Ocultar pista' : 'Ver pista'}</span>
                  </button>
                  {showHint && (
                    <div className="mt-2 rounded-xl border border-amber-200/60 bg-amber-50/80 p-3.5 text-sm leading-relaxed text-amber-900">
                      <MathText text={question.hint} />
                    </div>
                  )}
                </div>
              )}

              {/* Answer options */}
              <div className="space-y-2">
                {options.map((option, index) => {
                  const tag = getOptionTag(index);
                  const isSelected = selectedAnswer === index;
                  const isCorrect = Boolean(option.isCorrect);
                  return (
                    <button
                      key={index}
                      type="button"
                      onClick={() => handleSelectAnswer(index)}
                      aria-label={`Opción ${getLetterPrefix(index)}: ${option.text}${showFeedback && isSelected ? '. Tu respuesta' : ''}${showFeedback && isCorrect ? '. Correcta' : ''}`}
                      disabled={showFeedback}
                      className={getOptionStyle(index)}
                    >
                      {getLetterBadge(index)}
                      <span className={`min-w-0 flex-1 text-base leading-snug ${
                        showFeedback && isCorrect
                          ? 'font-semibold'
                          : showFeedback && isSelected
                            ? 'font-medium line-through decoration-rose-400'
                            : 'font-normal'
                      }`}>
                        <MathText text={option.text} />
                      </span>
                      {tag && <span className={`shrink-0 text-xs font-semibold ${tag.className}`}>{tag.text}</span>}
                    </button>
                  );
                })}
              </div>

              {/* Keyboard shortcuts */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-4 text-[13px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Kbd>A</Kbd>–<Kbd>{getLetterPrefix(Math.max(options.length - 1, 0))}</Kbd>
                  <span className="ml-1">responder</span>
                </span>
                <span className="inline-flex items-center gap-1.5"><Kbd>⏎</Kbd>siguiente</span>
                {!isReviewMode && <span className="inline-flex items-center gap-1.5"><Kbd>M</Kbd>marcar</span>}
              </div>
            </div>
          </section>

          <aside
            ref={feedbackContainerRef}
            aria-label="Explicación de la respuesta"
            aria-live="polite"
            className={`${showFeedback ? 'flex' : 'hidden lg:flex'} min-w-0 scroll-mt-4 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white lg:sticky lg:top-0`}
          >
            {showFeedback ? (
              <QuestionFeedback
                question={question}
                selectedOption={selectedOption}
                correctOption={correctOption}
                selectedLabel={selectedAnswer !== null ? getLetterPrefix(selectedAnswer) : ''}
                correctLabel={correctIndex >= 0 ? getLetterPrefix(correctIndex) : ''}
              />
            ) : (
              <div className="flex flex-col items-center gap-2.5 px-6 pb-7 pt-10 text-center">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                  <Target className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="text-[15px] font-semibold text-slate-900">Elige una respuesta</p>
                <p className="max-w-[17rem] text-sm leading-relaxed text-slate-500">La retroalimentación aparecerá aquí, sin mover el resto de la pantalla.</p>
              </div>
            )}

            <div className="mt-auto flex gap-2 px-5 pb-6 pt-1 sm:px-6">
              {onPrev && (
                <Button
                  variant="outline"
                  onClick={onPrev}
                  className="h-12 shrink-0 rounded-xl border-slate-200 bg-white px-4 text-slate-700 shadow-none hover:bg-slate-100"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Anterior</span>
                </Button>
              )}
              <Button
                onClick={onNext || handleNext}
                disabled={!showFeedback && !isReviewMode}
                className="h-12 flex-1 rounded-xl bg-slate-900 text-[15px] font-semibold text-white shadow-none hover:bg-slate-800 disabled:bg-slate-100 disabled:text-slate-500 disabled:opacity-100"
              >
                <span>{nextLabel}</span>
                {(showFeedback || isReviewMode) && <Kbd className="border-slate-600 bg-slate-800 text-slate-300">⏎</Kbd>}
              </Button>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
