import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { client } from '@/api/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FileJson, Download, Trash2, CheckCircle2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import AdminShell from '../components/admin/AdminShell';
import AdminPageHeader from '../components/admin/AdminPageHeader';
import FileUploader from '../components/quiz/FileUploader';
import QuizTemplatePanel from '../components/quiz/QuizTemplatePanel';
import { buildContainers } from '../components/utils/contentTree';
import { contentPath, parseContentKey, resolveContentDestination } from '@/lib/content-organization';
import { prepareQuizImport, processJsonData } from '@/lib/quiz-import';

export default function AdminJsonManager() {
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const [target, setTarget] = useState(params.get('destination') || '');
  const [hidden, setHidden] = useState(true);
  const [queue, setQueue] = useState([]);
  const [busy, setBusy] = useState(false);
  const catalog = useQuery({ queryKey: ['import-catalog'], queryFn: async () => {
    const [courses, folders, subjects] = await Promise.all([client.entities.Course.list('order'), client.entities.Folder.list('order'), client.entities.Subject.list('order')]);
    return buildContainers(courses, folders, subjects);
  } });
  const containers = catalog.data || [];
  const destination = useMemo(() => {
    if (!target) return null;
    if (target === 'root') return { course_id: null, subject_id: null, folder_id: null };
    const item = parseContentKey(target);
    try { return resolveContentDestination(item.id, item.type, containers); } catch { return null; }
  }, [target, containers]);
  const destinationLabel = target === 'root' ? 'Directorio general' : contentPath(containers.find((entry) => entry.type + '-' + entry.id === target) || {}, containers);
  const addQuiz = (quiz, name) => setQueue((previous) => [...previous, { key: crypto.randomUUID(), name: name || quiz.title, quiz, status: 'ready' }]);
  const pending = queue.filter((entry) => entry.quiz && entry.status !== 'saved');
  const readFiles = async (event) => {
    const files = [...event.target.files];
    event.target.value = '';
    setBusy(true);
    for (const file of files) {
      try {
        const data = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
        const bank = Array.isArray(data) && data.length > 0 && data.every((item) => Array.isArray(item.questions) || Array.isArray(item.items));
        for (const quiz of bank ? data : [data]) addQuiz(processJsonData(quiz, file.name), file.name);
      } catch (error) {
        setQueue((previous) => [...previous, { key: crypto.randomUUID(), name: file.name, status: 'invalid', error: error.message }]);
      }
    }
    setBusy(false);
  };
  const saveQuizzes = async () => {
    if (!destination || !pending.length || busy) return;
    setBusy(true);
    let count = 0;
    for (const entry of pending) {
      try {
        if (!entry.quiz.title.trim()) throw new Error('Escribe un título para este quiz.');
        await client.entities.Quiz.create(prepareQuizImport(entry.quiz, destination, hidden));
        setQueue((previous) => previous.map((item) => item.key === entry.key ? { ...item, status: 'saved', error: null } : item));
        count++;
      } catch (error) {
        setQueue((previous) => previous.map((item) => item.key === entry.key ? { ...item, status: 'error', error: error.message || 'No se pudo guardar' } : item));
      }
    }
    await Promise.all(['quizzes', 'all-quizzes'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
    setBusy(false);
    if (count) toast.success(count + ' quizzes guardados en ' + destinationLabel);
    if (count < pending.length) toast.error('Algunos quizzes no se guardaron. Revisa los mensajes y reintenta los pendientes.');
  };
  const downloadBank = async () => {
    try {
      const quizzes = await client.entities.Quiz.list();
      const url = URL.createObjectURL(new Blob([JSON.stringify(quizzes, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'kognocore_quizzes_' + new Date().toISOString().slice(0, 10) + '.json';
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) { toast.error('No se pudo exportar: ' + error.message); }
  };
  return <AdminShell>
    <AdminPageHeader icon={FileJson} title="Importar quizzes" subtitle="Elige un destino, revisa el contenido y guarda tus cuestionarios." actions={<Button variant="outline" onClick={downloadBank}><Download className="mr-2 h-4 w-4" />Exportar banco</Button>} />
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.8fr)]">
      <div className="space-y-6">
        <Card><CardHeader><CardTitle>Destino y publicación</CardTitle></CardHeader><CardContent className="space-y-4">
          <Label htmlFor="import-destination">Curso, materia o carpeta</Label>
          <Select value={target} onValueChange={setTarget} disabled={busy || catalog.isPending || catalog.isError}>
            <SelectTrigger id="import-destination"><SelectValue placeholder={catalog.isPending ? 'Cargando destinos…' : 'Selecciona dónde guardar los quizzes'} /></SelectTrigger>
            <SelectContent><SelectItem value="root">Directorio general · sin curso asignado</SelectItem>{containers.map((entry) => <SelectItem key={entry.type + '-' + entry.id} value={entry.type + '-' + entry.id}>{contentPath(entry, containers)}</SelectItem>)}</SelectContent>
          </Select>
          {catalog.isError && <div role="alert"><p className="text-sm text-destructive">No se pudieron cargar los destinos.</p><Button variant="outline" onClick={() => catalog.refetch()}>Reintentar</Button></div>}
          {target && !destination && !catalog.isPending && <p role="alert" className="text-sm text-destructive">El destino no está disponible. Selecciona otro.</p>}
          <div className="flex items-start justify-between gap-4 rounded-xl border p-4"><div><Label htmlFor="import-draft">Guardar como borradores</Label><p className="mt-1 text-sm text-muted-foreground">{hidden ? 'Quedarán ocultos para estudiantes hasta que los publiques.' : 'Quedarán visibles para los estudiantes con acceso al destino.'}</p></div><Switch id="import-draft" checked={hidden} onCheckedChange={setHidden} disabled={busy} /></div>
        </CardContent></Card>
        <Tabs defaultValue="single"><TabsList className="flex h-auto flex-wrap"><TabsTrigger value="single">Archivo o texto</TabsTrigger><TabsTrigger value="batch">Varios archivos</TabsTrigger><TabsTrigger value="template">Plantilla</TabsTrigger></TabsList>
          <TabsContent value="single"><FileUploader submitLabel="Añadir a la revisión" onUploadSuccess={async (quiz) => { addQuiz(quiz); toast.success('Quiz añadido a la revisión'); }} /></TabsContent>
          <TabsContent value="batch"><Card><CardContent className="space-y-4 p-6"><Label htmlFor="batch-import">Selecciona archivos JSON o TXT</Label><Input id="batch-import" type="file" accept=".json,.txt,application/json,text/plain" multiple disabled={busy} onChange={readFiles} /><p className="text-sm text-muted-foreground">También puedes cargar un banco exportado. Cada cuestionario se valida antes de guardarse; los errores se muestran en la revisión.</p></CardContent></Card></TabsContent>
          <TabsContent value="template"><QuizTemplatePanel /></TabsContent>
        </Tabs>
      </div>
      <Card className="h-fit"><CardHeader><CardTitle>Revisión antes de guardar</CardTitle><p className="text-sm text-muted-foreground">{pending.length} pendientes · {queue.filter((entry) => entry.status === 'saved').length} guardados</p></CardHeader><CardContent className="space-y-4">
        {queue.length === 0 && <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">Añade un archivo o pega tu JSON para revisar aquí el título y las preguntas.</p>}
        <div className="max-h-[36rem] space-y-3 overflow-y-auto" aria-live="polite">{queue.map((entry) => <div key={entry.key} className="space-y-3 rounded-xl border p-4">
          <div className="flex items-start gap-2"><p className="min-w-0 flex-1 break-words text-sm text-muted-foreground">{entry.name}</p><Button size="icon" variant="ghost" className="h-8 w-8" disabled={busy} aria-label={'Quitar ' + entry.name + ' de la revisión'} onClick={() => setQueue((previous) => previous.filter((item) => item.key !== entry.key))}><Trash2 className="h-4 w-4" /></Button></div>
          {entry.quiz && <><Label htmlFor={'title-' + entry.key}>Título del quiz</Label><Input id={'title-' + entry.key} value={entry.quiz.title} disabled={busy || entry.status === 'saved'} onChange={(event) => setQueue((previous) => previous.map((item) => item.key === entry.key ? { ...item, quiz: { ...item.quiz, title: event.target.value } } : item))} /><p className="text-sm">{entry.quiz.questions.length} preguntas · {new Set(entry.quiz.questions.map((question) => question.type)).size} tipos</p><details className="text-sm"><summary className="cursor-pointer font-medium">Ver preguntas</summary><ol className="mt-2 max-h-60 list-decimal space-y-2 overflow-auto pl-5">{entry.quiz.questions.map((question, index) => <li key={index}>{question.question}</li>)}</ol></details></>}
          {entry.error && <p role="alert" className="text-sm text-destructive">{entry.error}</p>}
          {entry.status === 'saved' && <p className="flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4" />Guardado</p>}
        </div>)}</div>
        {pending.length > 0 && <div className="space-y-3 border-t pt-4"><p className="text-sm text-muted-foreground">{destination ? 'Se guardarán en: ' + destinationLabel : 'Selecciona un destino para continuar.'}</p><Button className="w-full" disabled={!destination || busy} onClick={saveQuizzes}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{busy ? 'Guardando…' : 'Guardar ' + pending.length + (pending.length === 1 ? ' quiz' : ' quizzes')}</Button></div>}
      </CardContent></Card>
    </div>
  </AdminShell>;
}
