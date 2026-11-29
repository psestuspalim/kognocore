import { Button } from '@/components/ui/button';
import { FolderOpen, Trash2, Pencil, EyeOff, MoreHorizontal } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

export default function FolderCard({ folder, itemCount = 0, progress, isAdmin, onDelete, onEdit, onClick }) {
  return (
    <article className="relative flex h-full items-start gap-2 overflow-hidden rounded-2xl border border-slate-200 bg-white transition-colors hover:border-indigo-300">
      <div className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: folder.color || '#6366f1' }} aria-hidden="true" />
      <button type="button" onClick={onClick} className="flex min-w-0 flex-1 items-start gap-4 rounded-2xl p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700"><FolderOpen className="h-6 w-6" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1 space-y-2">
          <span className="block text-sm font-medium text-slate-500">Carpeta del curso</span>
          <span className="block text-base font-semibold leading-snug text-slate-900 [overflow-wrap:anywhere]">{folder.name}</span>
          {folder.description && <span className="block line-clamp-2 text-sm leading-relaxed text-slate-600">{folder.description}</span>}
          <span className="block text-sm text-slate-600">{itemCount} {itemCount === 1 ? 'cuestionario' : 'cuestionarios'}{progress?.completed > 0 ? ` · ${progress.completed} completados` : ''}</span>
          {folder.is_hidden && <span className="inline-flex items-center gap-1 text-sm text-amber-800"><EyeOff className="h-4 w-4" /> Oculta para estudiantes</span>}
          <span className="block text-sm font-semibold text-indigo-700">Explorar carpeta</span>
        </span>
      </button>
      {isAdmin && <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="mr-2 mt-2 h-11 w-11 shrink-0" aria-label={`Administrar carpeta ${folder.name}`}><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {onEdit && <DropdownMenuItem onClick={() => onEdit(folder)}><Pencil className="mr-2 h-4 w-4" />Editar carpeta</DropdownMenuItem>}
          {onDelete && <DropdownMenuItem className="text-red-700 focus:text-red-700" onClick={() => onDelete(folder.id)}><Trash2 className="mr-2 h-4 w-4" />Enviar a la papelera</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>}
    </article>
  );
}
