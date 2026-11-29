import { useState, useMemo, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { X, Trash2, FolderInput } from 'lucide-react';
import { DragDropContext, Droppable } from '@hello-pangea/dnd';
import { toast } from 'sonner';
import { contentPath, indexContentTree, parseContentKey, validateContentMove } from '@/lib/content-organization';
import ExplorerNode from './ExplorerNode';

export default function FileExplorer({ containers = [], quizzes = [], quizProgressById = {}, onMoveItems, onItemClick, onImportQuiz, onDeleteItems, isAdmin = false, selectedItems: externalSelectedItems, onSelectionChange, expandAll = false }) {
  const [internalSelectedKeys, setInternalSelectedKeys] = useState(new Set());
  const selectedKeys = externalSelectedItems ?? internalSelectedKeys;
  const setSelectedKeys = onSelectionChange || setInternalSelectedKeys;
  const [expandedContainers, setExpandedContainers] = useState(new Set());
  const [dragOverContainer, setDragOverContainer] = useState(null);
  const [moveTarget, setMoveTarget] = useState('');
  const [isMoving, setIsMoving] = useState(false);
  const indices = useMemo(() => indexContentTree(containers, quizzes), [containers, quizzes]);
  const toggleSelect = useCallback((key) => setSelectedKeys((previous) => {
    const next = new Set(previous);
    next.has(key) ? next.delete(key) : next.add(key);
    return next;
  }), [setSelectedKeys]);
  const clearSelection = () => { setSelectedKeys(new Set()); setMoveTarget(''); };
  const toggleExpand = (id) => setExpandedContainers((previous) => {
    const next = new Set(previous);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });
  const moveItems = async (items, targetId, targetType) => {
    if (!onMoveItems || isMoving) return;
    try {
      validateContentMove(items, targetId, targetType, containers);
      setIsMoving(true);
      await onMoveItems(items, targetId, targetType);
      clearSelection();
      toast.success('Contenido movido correctamente');
    } catch (error) {
      toast.error(error.message || 'No se pudo mover el contenido');
    } finally { setIsMoving(false); }
  };
  const handleDragEnd = ({ draggableId, destination, source }) => {
    setDragOverContainer(null);
    if (!destination || destination.droppableId === source.droppableId) return;
    const target = parseContentKey(destination.droppableId);
    const items = selectedKeys.has(draggableId) ? [...selectedKeys].map(parseContentKey) : [parseContentKey(draggableId)];
    return moveItems(items, target.id, target.type === 'root' ? null : target.type);
  };
  const renderNode = (item, type, index) => {
    const childContainers = indices.childrenByParent.get(String(item.id)) || [];
    const childQuizzes = type === 'quiz' ? [] : indices.quizzesBySubject.get(String(item.id)) || [];
    const expanded = expandAll || expandedContainers.has(item.id);
    return <ExplorerNode key={type + '-' + item.id} item={item} type={type} index={index}
      isAdmin={isAdmin} canMove={Boolean(onMoveItems) && !isMoving} isSelected={selectedKeys.has(type + '-' + item.id)} isExpanded={expanded}
      isDragOver={dragOverContainer === item.id} hasChildren={childContainers.length + childQuizzes.length > 0}
      quizCount={indices.quizCountByContainer.get(String(item.id)) || 0} quizProgress={quizProgressById[item.id]}
      onToggleSelect={toggleSelect} onToggleExpand={toggleExpand} onItemClick={onItemClick} onImportQuiz={onImportQuiz}>
      {expanded && <>{childContainers.map((child, i) => renderNode(child, child.type, i))}{childQuizzes.map((child, i) => renderNode(child, 'quiz', childContainers.length + i))}</>}
    </ExplorerNode>;
  };
  return <DragDropContext onDragEnd={handleDragEnd} onDragUpdate={({ destination }) => setDragOverContainer(destination ? parseContentKey(destination.droppableId).id : null)}>
    <div className="space-y-4" aria-busy={isMoving}>
      {isAdmin && <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-muted/40 p-3">
        {selectedKeys.size > 0 ? <>
          <Badge variant="secondary">{selectedKeys.size} seleccionados</Badge>
          {onMoveItems && <div className="flex min-w-0 flex-1 flex-wrap gap-2">
            <Select value={moveTarget} onValueChange={setMoveTarget} disabled={isMoving}>
              <SelectTrigger aria-label="Destino para mover la selección" className="w-full sm:w-72"><SelectValue placeholder="Mover a…" /></SelectTrigger>
              <SelectContent><SelectItem value="root">Directorio general</SelectItem>{containers.filter((entry) => !selectedKeys.has(entry.type + '-' + entry.id)).map((entry) => <SelectItem key={entry.type + '-' + entry.id} value={entry.type + '-' + entry.id}>{contentPath(entry, containers)}</SelectItem>)}</SelectContent>
            </Select>
            <Button size="sm" variant="outline" disabled={!moveTarget || isMoving} onClick={() => {
              const target = parseContentKey(moveTarget);
              moveItems([...selectedKeys].map(parseContentKey), target.id, target.type === 'root' ? null : target.type);
            }}><FolderInput className="mr-2 h-4 w-4" />{isMoving ? 'Moviendo…' : 'Mover'}</Button>
          </div>}
          {onDeleteItems && <Button variant="destructive" size="sm" disabled={isMoving} onClick={() => onDeleteItems([...selectedKeys].map(parseContentKey))}><Trash2 className="mr-2 h-4 w-4" />Eliminar</Button>}
          <Button variant="ghost" size="sm" onClick={clearSelection} disabled={isMoving}><X className="mr-2 h-4 w-4" />Limpiar</Button>
        </> : <p className="text-sm text-muted-foreground">Abre una carpeta para explorarla. Selecciona contenido para moverlo o usa el asa de arrastre.</p>}
        <Button variant="ghost" size="sm" onClick={() => setExpandedContainers(new Set(containers.map((entry) => entry.id)))}>Expandir todo</Button>
        <Button variant="ghost" size="sm" onClick={() => setExpandedContainers(new Set())} disabled={expandAll}>Contraer</Button>
      </div>}
      <Droppable droppableId="root" type="ITEM" isDropDisabled={!isAdmin || !onMoveItems || isMoving}>{(provided, snapshot) => <div ref={provided.innerRef} {...provided.droppableProps} className={'min-h-48 space-y-2 rounded-xl border p-2 sm:p-4 ' + (snapshot.isDraggingOver ? 'border-primary bg-primary/5' : 'border-border')}>
        {indices.rootContainers.length + indices.rootQuizzes.length === 0 ? <div className="py-12 text-center text-muted-foreground">No hay contenido que mostrar.</div> : <>{indices.rootContainers.map((item, i) => renderNode(item, item.type, i))}{indices.rootQuizzes.map((item, i) => renderNode(item, 'quiz', indices.rootContainers.length + i))}</>}
        {provided.placeholder}
      </div>}</Droppable>
    </div>
  </DragDropContext>;
}
