import { summarizeQuizProgress } from '@/lib/quiz-progress';
import QuizProgressIndicator from './QuizProgressIndicator';
import { Button } from '@/components/ui/button';
import { BookOpen, MoreHorizontal, Pencil, Trash2, FolderInput, EyeOff, Play, RotateCcw } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

export default function QuizListItem({ quiz, attempts = [], progress, isAdmin, onStart, onEdit, onDelete, onMove, isSelected = false, onSelect }) {
  const totalQuestions = quiz.total_questions || quiz.questions?.length || quiz.q?.length || 0;
  const quizProgress = progress || summarizeQuizProgress(quiz, attempts);
  const actionLabel = quizProgress.status === 'in-progress' ? 'Continuar' : quizProgress.status === 'completed' ? 'Practicar de nuevo' : 'Comenzar';
  const ActionIcon = quizProgress.status === 'completed' ? RotateCcw : Play;
  const title = quiz.title || quiz.m?.t || 'Cuestionario';

  return (
    <article className={`group flex flex-wrap items-start gap-4 rounded-2xl border bg-white p-4 sm:p-5 transition-colors hover:border-indigo-300 ${isSelected ? 'ring-2 ring-primary border-primary/30' : 'border-slate-200'}`}>
      {isAdmin && onSelect && (
        <input type="checkbox" checked={isSelected} onChange={() => onSelect(quiz.id)}
          aria-label={`Seleccionar ${title}`} className="mt-3 h-5 w-5 shrink-0 rounded text-primary" />
      )}
      <div aria-hidden="true" className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700 sm:flex">
        <BookOpen className="h-6 w-6" />
      </div>
      <div className="min-w-0 flex-1 basis-48">
        <div className="mb-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
          <span>{totalQuestions} {totalQuestions === 1 ? 'pregunta' : 'preguntas'}</span>
          {isAdmin && quiz.is_hidden && <span className="inline-flex items-center gap-1 text-amber-800"><EyeOff className="h-4 w-4" /> Oculto</span>}
        </div>
        <h3 className="text-base font-semibold leading-snug text-slate-900 [overflow-wrap:anywhere]">{title}</h3>
        {quiz.description && <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-slate-600">{quiz.description}</p>}
        <QuizProgressIndicator progress={quizProgress} />
      </div>
      <div className="flex w-full items-center justify-end gap-2 sm:w-auto sm:self-center">
        <Button onClick={() => onStart(quiz, totalQuestions, 'all', attempts)} disabled={!totalQuestions}
          aria-label={`${actionLabel}: ${title}`} className="min-h-11 flex-1 rounded-xl px-4 sm:flex-none">
          <ActionIcon className="mr-2 h-4 w-4" aria-hidden="true" />{totalQuestions ? actionLabel : 'Sin preguntas'}
        </Button>
        {isAdmin && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="h-11 w-11 rounded-xl" aria-label={`Administrar ${title}`}>
                <MoreHorizontal className="h-5 w-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {onEdit && <DropdownMenuItem onClick={() => onEdit(quiz)}><Pencil className="mr-2 h-4 w-4" />Editar cuestionario</DropdownMenuItem>}
              {onMove && <DropdownMenuItem onClick={() => onMove(quiz)}><FolderInput className="mr-2 h-4 w-4" />Mover a otra carpeta</DropdownMenuItem>}
              {onDelete && <DropdownMenuItem className="text-red-700 focus:text-red-700" onClick={() => onDelete(quiz.id)}><Trash2 className="mr-2 h-4 w-4" />Enviar a la papelera</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </article>
  );
}
