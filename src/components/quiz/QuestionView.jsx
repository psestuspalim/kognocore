import { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Lightbulb, ChevronRight, ChevronLeft, Bookmark, ZoomIn } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { client } from '@/api/client';
import MathText from './MathText';
import ImageQuestionView from './ImageQuestionView';
import OpenEndedQuestionView from './OpenEndedQuestionView';
import QuizReviewBar from './QuizReviewBar';
import { OPEN_ENDED_TYPES, normalizeQuestionType } from '@/lib/quiz-normalization';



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
  const feedbackContainerMobileRef = useRef(null);
  const questionTitleRef = useRef(null);

  // Auto-scroll gently to feedback on mobile
  useEffect(() => {
    if (showFeedback && typeof window !== 'undefined' && window.innerWidth < 1024) {
      const timer = setTimeout(() => {
        feedbackContainerMobileRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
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
  const correctOption = options.find(o => o.isCorrect) || null;

  const getJustificationText = () => {
    return (
      question?.justificacion ||
      question?.justificación ||
      question?.feedback ||
      question?.explanation ||
      correctOption?.rationale ||
      "El archivo no incluye una justificación general para esta pregunta."
    );
  };

  const handleNext = useCallback(() => {
    if (!showFeedback) return;
    if (onNext) onNext();
    else onAnswer(Boolean(selectedOption?.isCorrect), selectedOption, question);
  }, [showFeedback, onNext, onAnswer, selectedOption, question]);

  const handleToggleMark = () => {
    const nextState = !isMarked;
    setIsMarked(nextState);
    if (onMarkForReview) {
      onMarkForReview(question, nextState);
    }
  };

  // Soporte para atajos de teclado (A, B, C, D, 1, 2, 3, 4, Enter, Espacio, Flecha)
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
  }, [showFeedback, isReviewMode, handleSelectAnswer, handleNext, onNext, onPrev, isImageZoomed]);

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
    const option = options[index];
    const isCorrect = option?.isCorrect;
    const isRevealed = showFeedback;

    const isCorrectlySelected = isRevealed && isSelected && isCorrect;
    const isIncorrectlySelected = isRevealed && isSelected && !isCorrect;
    const isMissedCorrect = isRevealed && !isSelected && isCorrect;

    const baseStyle = "group relative p-3 sm:p-3.5 rounded-xl border text-left transition-colors duration-150 motion-reduce:transition-none cursor-pointer select-none flex items-start gap-3 w-full min-h-[48px] touch-manipulation active:scale-[0.99]";

    if (isCorrectlySelected) {
      return `${baseStyle} border-emerald-400 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-400`;
    }
    if (isIncorrectlySelected) {
      return `${baseStyle} border-rose-300 bg-rose-50 text-rose-950 ring-2 ring-rose-300`;
    }
    if (isMissedCorrect) {
      return `${baseStyle} border-emerald-400 bg-emerald-50/60 text-emerald-950 ring-1 ring-emerald-300`;
    }
    if (isSelected && !isRevealed) {
      return `${baseStyle} border-slate-900 bg-slate-50 text-slate-900 ring-2 ring-slate-900`;
    }

    return `${baseStyle} border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50 text-slate-900`;
  };

  const getLetterPrefix = (index) => {
    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    return letters[index] || String(index + 1);
  };

  const getLetterBadge = (index) => {
    const isSelected = selectedAnswer === index;
    const option = options[index];
    const isCorrect = option?.isCorrect;
    const isRevealed = showFeedback;

    let badgeClass = "text-slate-500 bg-slate-100 group-hover:bg-slate-200 group-hover:text-slate-700 border border-slate-200/60";

    if (isRevealed) {
      if (isCorrect) {
        badgeClass = "text-white bg-emerald-500 border-emerald-500 font-bold";
      } else if (isSelected && !isCorrect) {
        badgeClass = "text-white bg-rose-500 border-rose-500 font-bold";
      }
    } else if (isSelected) {
      badgeClass = "text-white bg-slate-900 border-slate-900 font-bold";
    }

    return (
      <span className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs sm:text-sm font-bold shrink-0 transition-colors ${badgeClass}`}>
        {getLetterPrefix(index)}
      </span>
    );
  };

  const answeredCount = correctAnswers + wrongAnswers;
  const progressPercent = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;
  const isLastQuestion = questionNumber === totalQuestions;

  return (
    <div className="quiz-screen fixed inset-0 z-50 flex h-dvh flex-col overflow-hidden bg-slate-100 font-sans">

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
        <header className="z-20 shrink-0 border-b border-slate-300/80 bg-white px-3 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] sm:px-6">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
            <button
              onClick={onBack}
              className="flex items-center gap-1.5 px-3 py-2.5 min-h-[44px] rounded-lg text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors shrink-0 cursor-pointer"
              title="Salir del cuestionario"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Salir</span>
            </button>

            <div className="min-w-0 flex-1 max-w-sm">
              {quizTitle && <p className="mb-1 truncate text-center text-sm font-medium text-slate-600" title={quizTitle}>{quizTitle}</p>}
              <div className="flex items-center justify-center gap-3 mb-1.5">
                <span className="text-base sm:text-lg font-bold text-slate-800 truncate">
                  {questionNumber} de {totalQuestions}
                </span>
                <div className="hidden items-center gap-2 text-sm sm:flex">
                  <span className="text-emerald-700 font-semibold">{correctAnswers} aciertos</span>
                  <span className="text-rose-700 font-semibold">{wrongAnswers} errores</span>
                </div>
              </div>
              <div role="progressbar" aria-label="Preguntas contestadas" aria-valuenow={answeredCount} aria-valuemin={0} aria-valuemax={totalQuestions} className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            <button
              onClick={handleToggleMark}
              title={isMarked ? 'Marcada para revisión' : 'Marcar para revisión'}
              aria-label={isMarked ? 'Quitar marca de revisión' : 'Marcar para revisión'}
              aria-pressed={isMarked}
              className={`p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border transition-colors shrink-0 ${
                isMarked
                  ? 'border-amber-300 bg-amber-50 text-amber-600'
                  : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Bookmark className={`w-6 h-6 ${isMarked ? 'fill-amber-400' : ''}`} />
            </button>
          </div>
        </header>
      )}

      {/* Content */}
      <main
        className="min-h-0 flex-1 w-full max-w-6xl mx-auto flex flex-col lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] overflow-hidden"
      >
        <div ref={scrollContainerRef} className="mx-auto w-full max-w-3xl min-h-0 flex-1 overflow-y-auto scrollbar-gutter-stable px-3 py-3 sm:px-5 pb-6">

          {/* Question card */}
          <div className="space-y-2">

            {question?.serie && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200/60">
                Serie: {question.serie}
              </span>
            )}

            {/* Question text */}
            <div ref={questionTitleRef} tabIndex={-1} role="heading" aria-level={1} className="rounded-xl bg-white p-4 text-base font-medium leading-relaxed text-slate-900 outline-none">
              <MathText text={question?.question || question?.text} />
            </div>

            {/* Clinical image */}
            {question?.imageUrl && (
              <div className="relative group rounded-xl overflow-hidden border border-slate-200 bg-slate-50 max-h-[18dvh] flex items-center justify-center p-2">
                <img
                  src={question.imageUrl}
                  alt="Imagen clínica"
                  className="max-h-[16dvh] w-auto object-contain mx-auto rounded-lg cursor-pointer"
                  onClick={() => setIsImageZoomed(true)}
                />
                <button
                  type="button"
                  onClick={() => setIsImageZoomed(true)}
                  className="absolute bottom-3 right-3 bg-slate-900/80 hover:bg-slate-900 text-white text-xs px-2.5 py-1 rounded-lg backdrop-blur-xs flex items-center gap-1 shadow-xs"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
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
                    className="max-h-[75dvh] w-auto object-contain mx-auto rounded-xl"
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
                  className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-amber-800 hover:text-amber-900 transition-colors"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>{showHint ? 'Ocultar pista' : 'Ver pista'}</span>
                </button>
                {showHint && (
                  <div className="mt-2 p-3.5 bg-amber-50/80 border border-amber-200/60 rounded-xl text-sm text-amber-900 leading-relaxed">
                    <MathText text={question.hint} />
                  </div>
                )}
              </div>
            )}

            {/* Answer options */}
            <div className="space-y-2 pt-1">
              {options.map((option, index) => (
                <button
                  key={index}
                  onClick={() => handleSelectAnswer(index)}
                  disabled={showFeedback}
                  className={getOptionStyle(index)}
                >
                  {getLetterBadge(index)}
                  <div className="pt-0.5 min-w-0 flex-1 text-base font-normal leading-relaxed text-slate-800">
                    <MathText text={option.text} />
                  </div>
                </button>
              ))}
            </div>

            {/* Mobile Feedback Section: visible directly below options on mobile screens */}
            {showFeedback && (
              <div ref={feedbackContainerMobileRef} aria-live="polite" className="block lg:hidden mt-4 pt-3 border-t border-slate-200">
                <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-xs space-y-3 text-sm leading-snug">
                  <h2 className={`font-bold text-base ${selectedOption?.isCorrect ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {selectedOption?.isCorrect ? '¡Respuesta correcta!' : 'Por qué tu respuesta es incorrecta'}
                  </h2>
                  {!selectedOption?.isCorrect && (
                    <div className="text-slate-700 text-sm">
                      <MathText text={selectedOption?.rationale || selectedOption?.r || 'El archivo no incluye una explicación específica para esta opción.'} />
                    </div>
                  )}
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200/70 p-3.5 text-emerald-950">
                    <p className="font-semibold text-xs text-emerald-800 uppercase tracking-wider mb-1">Respuesta correcta</p>
                    <div className="font-medium text-sm">
                      <MathText text={correctOption?.text || ''} />
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-100 text-slate-700 text-sm leading-relaxed">
                    <p className="font-semibold text-slate-900 mb-1">Fundamento / Justificación:</p>
                    <MathText text={getJustificationText()} />
                  </div>
                </div>
              </div>
            )}

          </div>
        </div>
          <section ref={feedbackContainerRef} aria-label="Explicación de la respuesta" aria-live="polite" className="hidden lg:flex lg:flex-col min-h-0 overflow-y-auto scrollbar-gutter-stable border-l border-slate-200 bg-white p-5">
            {showFeedback ? (
            <div className="mx-auto max-w-3xl space-y-3 text-sm leading-snug">
              <h2 className={`font-bold ${selectedOption?.isCorrect ? 'text-emerald-700' : 'text-rose-700'}`}>
                {selectedOption?.isCorrect ? 'Respuesta correcta' : 'Por qué tu respuesta es incorrecta'}
              </h2>
              {!selectedOption?.isCorrect && <MathText text={selectedOption?.rationale || selectedOption?.r || 'El archivo no incluye una explicación específica para esta opción.'} />}
              <div className="rounded-lg bg-emerald-50 p-3 text-emerald-950">
                <p className="font-semibold mb-1">Respuesta correcta</p>
                <MathText text={correctOption?.text || ''} />
              </div>
              <MathText text={getJustificationText()} />
            </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-slate-400">
                <Lightbulb className="h-5 w-5" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-500">Elige tu respuesta</p>
                <p className="max-w-xs text-xs leading-relaxed">Aquí verás la explicación al contestar.</p>
              </div>
            )}
          </section>
      </main>

      {/* Footer - single source of truth for navigation */}
      <footer className="quiz-actions z-20 shrink-0 border-t border-slate-300/80 bg-white px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          {onPrev ? (
            <Button
              variant="outline"
              onClick={onPrev}
              className="h-11 px-5 rounded-xl border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 mr-1.5" />
              <span>Anterior</span>
            </Button>
          ) : (
            <div className="text-xs text-slate-400 hidden md:block">
              {showFeedback ? (
                <span>[Enter] siguiente</span>
              ) : (
                <span>[A-D] seleccionar</span>
              )}
            </div>
          )}

          <Button
            onClick={onNext || handleNext}
            disabled={!showFeedback && !isReviewMode}
            className="ml-auto h-11 w-full rounded-xl bg-slate-900 px-8 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 disabled:pointer-events-none disabled:opacity-30 sm:w-auto cursor-pointer"
          >
            <span>{isLastQuestion ? (isReviewMode ? 'Volver' : 'Ver resultados') : 'Siguiente'}</span>
            <ChevronRight className="w-4 h-4 ml-1.5" />
          </Button>
        </div>
      </footer>
    </div>
  );
}
