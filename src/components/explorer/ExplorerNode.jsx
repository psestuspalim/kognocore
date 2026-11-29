import { memo } from 'react';
import QuizProgressIndicator from '../quiz/QuizProgressIndicator';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Draggable, Droppable } from '@hello-pangea/dnd';
import { Folder, BookOpen, FileText, Book, ChevronDown, Upload, GripVertical } from 'lucide-react';

const icons = { course: Book, folder: Folder, subject: BookOpen, quiz: FileText };
const labels = { course: 'Curso', folder: 'Carpeta', subject: 'Materia', quiz: 'Quiz' };

export default memo(function ExplorerNode({ item, type, index, isAdmin, canMove, isSelected, isExpanded, isDragOver, hasChildren, quizCount, quizProgress, children, onToggleSelect, onToggleExpand, onItemClick, onImportQuiz }) {
  const Icon = icons[type] || FileText;
  const key = type + '-' + item.id;
  const name = item.name || item.title || 'Sin título';
  return <Draggable draggableId={key} index={index} isDragDisabled={!isAdmin || !canMove || type === 'course'}>{(provided, snapshot) => <div ref={provided.innerRef} {...provided.draggableProps}>
    <div className={'flex flex-wrap items-center gap-2 rounded-xl border p-3 transition-colors ' + (isSelected ? 'border-primary bg-primary/5' : isDragOver ? 'border-amber-500 bg-amber-50' : 'border-border bg-card') + (snapshot.isDragging ? ' shadow-xl' : '')}>
      {isAdmin && canMove && type !== 'course' && <span {...provided.dragHandleProps} aria-label={'Arrastrar ' + name} className="rounded p-1 text-muted-foreground focus-visible:outline focus-visible:outline-2"><GripVertical className="h-4 w-4" /></span>}
      {isAdmin && <Checkbox checked={isSelected} onCheckedChange={() => onToggleSelect(key)} aria-label={'Seleccionar ' + name} />}
      {type !== 'quiz' && <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-expanded={isExpanded} aria-label={(isExpanded ? 'Contraer ' : 'Expandir ') + name} onClick={() => onToggleExpand(item.id)}><ChevronDown className={'h-4 w-4 transition-transform ' + (isExpanded ? '' : '-rotate-90')} /></Button>}
      <button type="button" className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" onClick={() => {
        if (type !== 'quiz') onToggleExpand(item.id);
        else onItemClick?.(type, item);
      }}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10"><Icon className="h-5 w-5 text-primary" /></span>
        <span className="min-w-0 flex-1"><span className="block break-words font-medium text-foreground">{name}</span><span className="block text-sm text-muted-foreground">{labels[type]} · {type === 'quiz' ? (item.questions?.length ?? item.total_questions ?? 0) + ' preguntas' : quizCount + (quizCount === 1 ? ' quiz' : ' quizzes')}</span>{item.description && <span className="mt-1 block line-clamp-2 text-sm text-muted-foreground">{item.description}</span>}{type === 'quiz' && quizProgress && <QuizProgressIndicator progress={quizProgress} />}</span>
      </button>
      {item.is_hidden && <Badge variant="secondary">Oculto</Badge>}
      {isAdmin && type !== 'quiz' && onImportQuiz && <Button variant="outline" size="sm" aria-label={'Importar quizzes en ' + name} onClick={() => onImportQuiz(type, item)}><Upload className="h-4 w-4 sm:mr-2" /><span className="hidden sm:inline">Importar</span></Button>}
    </div>
    {isExpanded && type !== 'quiz' && <div className="ml-3 mt-2 border-l pl-2 sm:ml-6 sm:pl-3"><Droppable droppableId={key} type="ITEM" isDropDisabled={!isAdmin || !canMove}>{(childProvided, childSnapshot) => <div ref={childProvided.innerRef} {...childProvided.droppableProps} className={'min-h-14 space-y-2 rounded-lg p-1 ' + (childSnapshot.isDraggingOver ? 'bg-primary/5 ring-1 ring-primary' : '')}>
      {children}{childProvided.placeholder}{!hasChildren && <p className="p-3 text-sm text-muted-foreground">Esta sección todavía no tiene contenido.</p>}
    </div>}</Droppable></div>}
  </div>}</Draggable>;
});
