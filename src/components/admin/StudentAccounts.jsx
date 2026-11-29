import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { client } from '@/api/client';
import { getAuthorizationHeaders } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { Search, UserPlus, Clock, ChevronDown } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { createPageUrl } from '@/utils';
import { compareStudentActivity, isInternalStudentEmail, RECENT_ACTIVITY_DAYS } from '@/lib/student-activity';

const empty = () => ({ username: '', full_name: '', password: '', course_ids: [], is_active: true });

export default function StudentAccounts({ students = [], loading = false, error: loadError = null, onRetry }) {
  const cache = useQueryClient();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [activityFilter, setActivityFilter] = useState('all');
  const [accessFilter, setAccessFilter] = useState('all');
  const [sort, setSort] = useState('recent');
  const [page, setPage] = useState(1);
  const courses = useQuery({ queryKey: ['courses'], queryFn: () => client.entities.Course.list('order') });
  const open = student => { setError(''); setForm(student ? { ...student, course_ids: student.course_ids || [], password: '' } : empty()); };
  const update = (key, value) => setForm(previous => ({ ...previous, [key]: value }));
  const filtered = students.filter(student => {
    const query = search.trim().toLocaleLowerCase('es');
    return `${student.username || ''} ${student.full_name || ''} ${student.email || ''} ${student.course_names?.join(' ') || ''}`.toLocaleLowerCase('es').includes(query)
      && (activityFilter === 'all' || student.activityStatus === activityFilter)
      && (accessFilter === 'all' || (accessFilter === 'enabled' && student.managed_student && student.is_active === true) || (accessFilter === 'suspended' && student.managed_student && student.is_active === false) || (accessFilter === 'legacy' && !student.managed_student));
  }).sort(sort === 'name' ? (a, b) => (a.full_name || a.username).localeCompare(b.full_name || b.username, 'es', { sensitivity: 'base', numeric: true }) : compareStudentActivity);
  const pageCount = Math.max(1, Math.ceil(filtered.length / 25));
  const currentPage = Math.min(page, pageCount);
  const visibleStudents = filtered.slice((currentPage - 1) * 25, currentPage * 25);
  const selectClass = 'h-10 w-full appearance-none rounded-md border border-input bg-background py-2 pl-3 pr-9 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

  const save = async event => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      // Publish existing browser-only structure so another device can open assigned courses.
      await client.entities.Course.list();
      await client.entities.Subject.list();
      await client.entities.Folder.list();
      const response = await fetch('/api/students', {
        method: form.id ? 'PATCH' : 'POST',
        headers: { ...await getAuthorizationHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: form.id, username: form.username, full_name: form.full_name, password: form.password, course_ids: form.course_ids, is_active: form.is_active })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo guardar el alumno.');
      await cache.invalidateQueries({ predicate: query => query.queryKey.some(key => typeof key === 'string' && /users|enrollments|student/.test(key)) });
      toast.success(form.id ? 'Alumno actualizado' : 'Alumno registrado');
      setForm(null);
    } catch (failure) { setError(failure.message); }
    finally { setSaving(false); }
  };

  return <Card className="mb-6 overflow-hidden">
    <CardContent className="p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-lg font-semibold">Directorio de estudiantes</h2><p className="text-sm text-muted-foreground">Los accesos e intentos más recientes aparecen primero.</p></div>
        <Button onClick={() => open(null)}><UserPlus className="mr-2 h-4 w-4" />Registrar alumno</Button>
      </div>
      {!loading && !loadError && <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[['Total en directorio', students.length], [`Con actividad · ${RECENT_ACTIVITY_DAYS} días`, students.filter(student => student.isRecent).length], ['Sin uso registrado', students.filter(student => !student.hasUsed).length], ['Acceso suspendido', students.filter(student => student.managed_student && !student.is_active).length]].map(([label, count]) => <div key={label} className="rounded-xl border bg-muted/30 p-3"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{count}</p></div>)}
      </div>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="space-y-1"><Label htmlFor="student-search">Buscar estudiante</Label><div className="relative"><Search aria-hidden="true" className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input id="student-search" className="pl-9" placeholder="Nombre, usuario o correo" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} /></div></div>
        <div className="space-y-1"><Label htmlFor="student-activity">Actividad</Label><div className="relative"><select id="student-activity" className={selectClass} value={activityFilter} onChange={event => { setActivityFilter(event.target.value); setPage(1); }}><option value="all">Toda la actividad</option><option value="recent">Actividad en los últimos 30 días</option><option value="inactive">Sin actividad reciente</option><option value="unused">Sin uso registrado</option></select><ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-3 h-4 w-4" /></div></div>
        <div className="space-y-1"><Label htmlFor="student-access">Acceso</Label><div className="relative"><select id="student-access" className={selectClass} value={accessFilter} onChange={event => { setAccessFilter(event.target.value); setPage(1); }}><option value="all">Todos los accesos</option><option value="enabled">Cuenta habilitada</option><option value="suspended">Cuenta suspendida</option><option value="legacy">Acceso por código / histórico</option></select><ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-3 h-4 w-4" /></div></div>
        <div className="space-y-1"><Label htmlFor="student-sort">Ordenar por</Label><div className="relative"><select id="student-sort" className={selectClass} value={sort} onChange={event => { setSort(event.target.value); setPage(1); }}><option value="recent">Actividad más reciente</option><option value="name">Nombre A–Z</option></select><ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-3 h-4 w-4" /></div></div>
      </div>
      <p className="text-sm text-muted-foreground">Una cuenta habilitada permite ingresar. La actividad requiere un ingreso o un intento registrado; asignar un curso no cuenta como uso.</p>
      {loading && <p role="status" className="py-8 text-center">Cargando estudiantes y actividad…</p>}
      {loadError && <div role="alert" className="rounded-lg border border-destructive/30 p-4"><p>No se pudo cargar el directorio completo. Reintenta para consultar la actividad.</p><Button variant="outline" className="mt-3" onClick={onRetry}>Reintentar</Button></div>}
      {!loading && !loadError && <>
        <p role="status" className="text-sm text-muted-foreground">{filtered.length} de {students.length} estudiantes</p>
        {visibleStudents.length === 0 && <div className="py-10 text-center"><h3 className="font-semibold">No hay estudiantes en esta vista</h3><p className="mt-2 text-sm text-muted-foreground">{students.length ? 'Prueba con otro nombre o cambia los filtros.' : 'Registra un alumno para asignarle sus cursos.'}</p></div>}
        <ul className="divide-y">
          {visibleStudents.map(student => {
            const courseNames = [...new Set([...(student.course_ids || []).map(id => courses.data?.find(course => course.id === id)?.name).filter(Boolean), ...(student.course_names || [])])];
            const detailUrl = createPageUrl(`AdminStudentDetail?id=${encodeURIComponent(student.id || '')}&learner_id=${encodeURIComponent(student.learner_id || '')}&email=${encodeURIComponent(student.email || '')}`);
            return <li key={student.key} className="flex flex-col gap-4 py-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 space-y-2"><div className="flex flex-wrap items-center gap-2"><Link to={detailUrl} className="font-semibold text-base underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm">{student.full_name || student.username}</Link><Badge variant={student.isRecent ? 'secondary' : 'outline'}>{student.activityLabel}</Badge></div>
                <p className="break-words text-sm text-muted-foreground">{student.username}{student.email && !isInternalStudentEmail(student.email) ? ` · ${student.email}` : ''}</p>
                <p className="text-sm">{courseNames.join(' · ') || (student.course_ids?.length ? `${student.course_ids.length} cursos asignados` : 'Sin cursos asignados')}</p>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground"><span className="inline-flex items-center gap-1.5"><Clock aria-hidden="true" className="h-3.5 w-3.5" />{student.lastActivity ? `Último uso ${formatDistanceToNow(new Date(student.lastActivity), { addSuffix: true, locale: es })}` : student.hasUsed ? 'Actividad sin fecha disponible' : 'Aún sin ingreso ni intentos'}</span><span>{student.totalQuizzes} {student.totalQuizzes === 1 ? 'intento' : 'intentos'}</span></p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2"><Badge variant="outline">{student.managed_student ? (student.is_active ? 'Acceso habilitado' : 'Acceso suspendido') : 'Acceso por código / histórico'}</Badge><Button variant="outline" asChild><Link aria-label={`Ver progreso de ${student.full_name || student.username}`} to={detailUrl}>Ver progreso</Link></Button>{student.managed_student && <Button variant="secondary" onClick={() => open(student)} aria-label={`Administrar cuenta de ${student.full_name || student.username}`}>Administrar</Button>}</div>
            </li>;
          })}
        </ul>
        {pageCount > 1 && <nav aria-label="Paginación de estudiantes" className="flex items-center justify-between gap-3 border-t pt-4"><Button variant="outline" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Anterior</Button><span className="text-sm">Página {currentPage} de {pageCount}</span><Button variant="outline" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Siguiente</Button></nav>}
      </>}
      <Dialog open={Boolean(form)} onOpenChange={value => { if (!value && !saving) setForm(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{form?.id ? 'Administrar alumno' : 'Registrar alumno'}</DialogTitle><DialogDescription>Asigna los cursos que el alumno podrá consultar desde cualquier dispositivo.</DialogDescription></DialogHeader>
          {form && <form onSubmit={save} className="space-y-4">
            <div className="space-y-1"><Label htmlFor="student-username">Usuario</Label><Input id="student-username" value={form.username} onChange={event => update('username', event.target.value)} disabled={Boolean(form.id) || saving} required minLength={3} maxLength={40} pattern="[a-zA-Z0-9][a-zA-Z0-9._-]{2,39}" autoComplete="off" />{form.id && <p className="text-xs text-muted-foreground">El usuario de ingreso permanece fijo.</p>}</div>
            <div className="space-y-1"><Label htmlFor="student-name">Nombre</Label><Input id="student-name" value={form.full_name} onChange={event => update('full_name', event.target.value)} maxLength={120} disabled={saving} placeholder="Opcional al registrar; se usará el usuario" /></div>
            <div className="space-y-1"><Label htmlFor="student-password">{form.id ? 'Nueva contraseña (opcional)' : 'Contraseña'}</Label><Input id="student-password" type="password" autoComplete="new-password" value={form.password} onChange={event => update('password', event.target.value)} required={!form.id} minLength={8} maxLength={128} disabled={saving} /><p className="text-xs text-muted-foreground">Mínimo 8 caracteres. {form.id ? 'Déjala vacía para conservar la actual.' : 'Comparte las credenciales con el alumno.'}</p></div>
            <fieldset disabled={saving || courses.isPending} className="space-y-2"><legend className="text-sm font-medium mb-2">Cursos asignados</legend>
              {courses.error && <p role="alert" className="text-red-600">No se pudieron cargar los cursos.</p>}
              {courses.isPending && <p>Cargando cursos…</p>}
              {courses.data?.length === 0 && <p className="text-sm text-muted-foreground">Primero crea un curso en Contenido.</p>}
              {(courses.data || []).map(course => <label key={course.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.course_ids.includes(course.id)} onChange={event => update('course_ids', event.target.checked ? [...form.course_ids, course.id] : form.course_ids.filter(id => id !== course.id))} />{course.name}</label>)}
            </fieldset>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_active} onChange={event => update('is_active', event.target.checked)} disabled={saving} />Permitir acceso a la cuenta</label>
            {!form.is_active && <p className="text-sm text-muted-foreground">El alumno no podrá ingresar ni realizar nuevas solicitudes. Su historial se conserva.</p>}
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={saving} onClick={() => setForm(null)}>Cancelar</Button><Button type="submit" disabled={saving || courses.isPending || Boolean(courses.error)}>{saving ? 'Guardando…' : 'Guardar alumno'}</Button></div>
          </form>}
        </DialogContent>
      </Dialog>
    </CardContent>
  </Card>;
}
