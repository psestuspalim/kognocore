import { Button } from '@/components/ui/button';
import { BookOpen, Trash2, Pencil, EyeOff, MoreHorizontal, RotateCcw } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

export default function SubjectCard({ subject, quizCount = 0, stats, onClick, onDelete, onEdit, isAdmin, onReviewWrong }) {
  const { totalCorrect = 0, totalWrong = 0, totalAnswered = 0 } = stats || {};
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-colors hover:border-indigo-300">
      <div className="flex items-start gap-2">
        <button type="button" onClick={onClick} className="flex min-w-0 flex-1 items-start gap-4 rounded-2xl p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><BookOpen className="h-6 w-6" aria-hidden="true" /></span>
          <span className="min-w-0 flex-1 space-y-2">
            <span className="block text-sm font-medium text-slate-500">Materia</span>
            <span className="block text-base font-semibold leading-snug text-slate-900 [overflow-wrap:anywhere]">{subject.name}</span>
            {subject.description && <span className="block line-clamp-2 text-sm leading-relaxed text-slate-600">{subject.description}</span>}
            <span className="block text-sm text-slate-600">{quizCount} {quizCount === 1 ? 'cuestionario' : 'cuestionarios'}{totalAnswered > 0 ? ` · ${Math.round(totalCorrect / totalAnswered * 100)}% de aciertos` : ''}</span>
            {subject.is_hidden && <span className="inline-flex items-center gap-1 text-sm text-amber-800"><EyeOff className="h-4 w-4" /> Oculta para estudiantes</span>}
            <span className="block text-sm font-semibold text-indigo-700">Explorar materia</span>
          </span>
        </button>
        {isAdmin && <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="mr-2 mt-2 h-11 w-11 shrink-0" aria-label={`Administrar materia ${subject.name}`}><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {onEdit && <DropdownMenuItem onClick={() => onEdit(subject)}><Pencil className="mr-2 h-4 w-4" />Editar materia</DropdownMenuItem>}
            {onDelete && <DropdownMenuItem className="text-red-700 focus:text-red-700" onClick={() => onDelete(subject.id)}><Trash2 className="mr-2 h-4 w-4" />Enviar a la papelera</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>}
      </div>
      {totalWrong > 0 && onReviewWrong && <div className="mx-5 mb-4 border-t border-slate-100 pt-3">
        <Button variant="outline" className="min-h-11 w-full text-rose-700" onClick={() => onReviewWrong(subject.id)}><RotateCcw className="mr-2 h-4 w-4" />Repasar respuestas incorrectas</Button>
      </div>}
    </article>
  );
}
