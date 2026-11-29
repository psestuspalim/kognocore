import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { client } from '@/api/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderTree, Search, Upload, BookOpen, Loader2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';
import AdminShell from '../components/admin/AdminShell';
import AdminPageHeader from '../components/admin/AdminPageHeader';
import FileExplorer from '../components/explorer/FileExplorer';
import { buildContainers } from '../components/utils/contentTree';
import { moveItemsInBackend } from '../components/utils/moveItems';
import { filterContentTree } from '@/lib/content-organization';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';

const entityNames = { course: 'Course', folder: 'Folder', subject: 'Subject', quiz: 'Quiz' };

export default function AdminContent() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedItems, setSelectedItems] = useState(new Set());
  const [deleteItems, setDeleteItems] = useState([]);
  const [deleting, setDeleting] = useState(false);
  const user = useQuery({ queryKey: ['current-user'], queryFn: () => client.auth.me() });
  const enabled = user.data?.role === 'admin';
  const coursesQuery = useQuery({ queryKey: ['courses'], queryFn: () => client.entities.Course.list('order'), enabled });
  const foldersQuery = useQuery({ queryKey: ['folders'], queryFn: () => client.entities.Folder.list('order'), enabled });
  const subjectsQuery = useQuery({ queryKey: ['subjects'], queryFn: () => client.entities.Subject.list('order'), enabled });
  const quizzesQuery = useQuery({ queryKey: ['quizzes'], queryFn: () => client.entities.Quiz.list('-created_date'), enabled });
  const courses = coursesQuery.data || [];
  const folders = foldersQuery.data || [];
  const subjects = subjectsQuery.data || [];
  const quizzes = quizzesQuery.data || [];
  const containers = useMemo(() => buildContainers(courses, folders, subjects), [courses, folders, subjects]);
  const filtered = useMemo(() => filterContentTree(containers, quizzes, searchTerm), [containers, quizzes, searchTerm]);
  const invalidate = () => Promise.all(['courses', 'folders', 'subjects', 'quizzes', 'import-catalog', 'all-quizzes', 'deleted-items'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
  const handleMoveItems = async (items, targetId, targetType) => {
    try {
      await moveItemsInBackend(items, targetId, targetType, {
        updateFolder: ({ id, data }) => client.entities.Folder.update(id, data),
        updateSubject: ({ id, data }) => client.entities.Subject.update(id, data),
        updateQuiz: ({ id, data }) => client.entities.Quiz.update(id, data),
        containers, quizzes
      });
    } finally { await invalidate(); }
  };
  const requestDelete = (items) => {
    const nonEmpty = items.some((item) => item.type !== 'quiz' && (
      containers.some((entry) => String(entry.parent_id) === String(item.id)) ||
      quizzes.some((entry) => String(entry.folder_id || entry.subject_id || entry.course_id) === String(item.id))
    ));
    if (nonEmpty) {
      toast.error('La selección incluye contenedores con contenido. Mueve o elimina primero sus elementos para no dejar quizzes sin ubicación.');
      return;
    }
    setDeleteItems(items);
  };
  const confirmDelete = async (event) => {
    event.preventDefault();
    if (deleting) return;
    setDeleting(true);
    let deleted = 0;
    try {
      for (const item of deleteItems) {
        const source = item.type === 'quiz' ? quizzes : containers;
        const original = source.find((entry) => String(entry.id) === String(item.id) && (item.type === 'quiz' || entry.type === item.type));
        if (!original || !entityNames[item.type]) throw new Error('El contenido cambió. Actualiza la lista e inténtalo de nuevo.');
        const { type, container_id, ...data } = original;
        // Preserve raw relationships: normalized parent_id is only used for rendering.
        const raw = item.type === 'course' ? courses.find((entry) => entry.id === original.id) : item.type === 'folder' ? folders.find((entry) => entry.id === original.id) : item.type === 'subject' ? subjects.find((entry) => entry.id === original.id) : data;
        const archive = await client.entities.DeletedItem.create({ item_type: item.type, item_id: item.id, item_data: raw, deleted_by: user.data.email, deleted_at: new Date().toISOString() });
        try { await client.entities[entityNames[item.type]].delete(item.id); }
        catch (error) {
          await client.entities.DeletedItem.delete(archive.id).catch(() => {});
          throw error;
        }
        deleted++;
      }
      toast.success(deleted + ' elementos movidos a la papelera');
      setDeleteItems([]);
    } catch (error) {
      toast.error((deleted ? deleted + ' elementos eliminados. ' : '') + (error.message || 'No se pudo completar la eliminación.'));
      setDeleteItems([]);
    } finally {
      setSelectedItems(new Set());
      await invalidate();
      setDeleting(false);
    }
  };
  const loading = user.isPending || (enabled && [coursesQuery, foldersQuery, subjectsQuery, quizzesQuery].some((query) => query.isPending));
  const error = user.isError || [coursesQuery, foldersQuery, subjectsQuery, quizzesQuery].some((query) => query.isError);
  return <AdminShell>
    <AdminPageHeader icon={FolderTree} title="Organizar contenido" subtitle="Explora la estructura del curso y coloca cada quiz en su materia o carpeta." actions={<><Button asChild variant="outline"><Link to="/CourseManagement"><BookOpen className="mr-2 h-4 w-4" />Gestionar cursos</Link></Button><Button asChild><Link to="/AdminJsonManager"><Upload className="mr-2 h-4 w-4" />Importar quizzes</Link></Button></>} />
    {error ? <Card><CardContent className="space-y-3 p-6"><p role="alert">No se pudo cargar el contenido.</p><Button variant="outline" onClick={() => { user.refetch(); invalidate(); }}>Reintentar</Button></CardContent></Card> : loading ? <div role="status" className="flex items-center justify-center gap-2 p-12"><Loader2 className="h-5 w-5 animate-spin" />Cargando contenido…</div> : !enabled ? <p>Acceso reservado a administradores.</p> : <Card><CardContent className="space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-2"><Badge variant="secondary">{courses.length} cursos</Badge><Badge variant="secondary">{subjects.length} materias</Badge><Badge variant="secondary">{folders.length} carpetas</Badge><Badge variant="secondary">{quizzes.length} quizzes</Badge></div>
      <div className="relative"><Search aria-hidden="true" className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Buscar cursos, materias, carpetas y quizzes" placeholder="Buscar por título o ubicación…" value={searchTerm} onChange={(event) => { setSearchTerm(event.target.value); setSelectedItems(new Set()); }} className="pl-10" /></div>
      {searchTerm.trim() && <p role="status" className="text-sm text-muted-foreground">Se conservan las carpetas de origen para mostrar dónde está cada resultado.</p>}
      <FileExplorer containers={filtered.containers} quizzes={filtered.quizzes} isAdmin expandAll={Boolean(searchTerm.trim())} onMoveItems={searchTerm.trim() ? undefined : handleMoveItems} onItemClick={(type, item) => type === 'quiz' && navigate('/Quizzes?editQuiz=' + encodeURIComponent(item.id))} onImportQuiz={(type, item) => navigate('/AdminJsonManager?destination=' + encodeURIComponent(type + '-' + item.id))} onDeleteItems={requestDelete} selectedItems={selectedItems} onSelectionChange={setSelectedItems} />
      {searchTerm.trim() && <p className="text-sm text-muted-foreground">Limpia la búsqueda para mover contenido entre todos los destinos.</p>}
    </CardContent></Card>}
    <AlertDialog open={deleteItems.length > 0} onOpenChange={(open) => !open && !deleting && setDeleteItems([])}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Mover a la papelera</AlertDialogTitle><AlertDialogDescription>Se moverán {deleteItems.length} elementos a la papelera. Puedes restaurarlos desde Administración.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel><AlertDialogAction onClick={confirmDelete} disabled={deleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">{deleting ? 'Moviendo…' : 'Mover a la papelera'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </AdminShell>;
}
