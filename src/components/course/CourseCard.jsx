import { Button } from '@/components/ui/button';
import { Pencil, Trash2, GraduationCap, EyeOff, MoreHorizontal } from 'lucide-react';
import { Icon } from '@/components/ui/Icon';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

export default function CourseCard({ course, subjectCount = 0, quizCount = 0, isAdmin, onEdit, onDelete, onClick }) {
  return (
    <article className="relative flex h-full items-start gap-2 overflow-hidden rounded-2xl border border-slate-200 bg-white transition-colors hover:border-indigo-300">
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: course.color || '#6366f1' }} aria-hidden="true" />
      <button type="button" onClick={onClick} className="flex min-w-0 flex-1 items-start gap-4 rounded-2xl p-5 pt-6 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700" aria-hidden="true">
          {course.icon ? <Icon name={course.icon} className="h-6 w-6" /> : <GraduationCap className="h-6 w-6" />}
        </span>
        <span className="min-w-0 flex-1 space-y-2">
          <span className="block text-lg font-bold leading-snug text-slate-900 [overflow-wrap:anywhere]">{course.name}</span>
          {course.description && <span className="block line-clamp-2 text-sm leading-relaxed text-slate-600">{course.description}</span>}
          <span className="block text-sm text-slate-600">{subjectCount} {subjectCount === 1 ? 'materia' : 'materias'} · {quizCount} {quizCount === 1 ? 'cuestionario' : 'cuestionarios'}</span>
          {course.is_hidden && <span className="inline-flex items-center gap-1 text-sm text-amber-800"><EyeOff className="h-4 w-4" /> Oculto para estudiantes</span>}
          <span className="block pt-1 text-sm font-semibold text-indigo-700">Explorar curso</span>
        </span>
      </button>
      {isAdmin && <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="mr-2 mt-3 h-11 w-11 shrink-0" aria-label={`Administrar curso ${course.name}`}><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {onEdit && <DropdownMenuItem onClick={() => onEdit(course)}><Pencil className="mr-2 h-4 w-4" />Editar curso</DropdownMenuItem>}
          {onDelete && <DropdownMenuItem className="text-red-700 focus:text-red-700" onClick={() => onDelete(course.id)}><Trash2 className="mr-2 h-4 w-4" />Enviar a la papelera</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>}
    </article>
  );
}
