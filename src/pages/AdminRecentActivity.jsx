import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Activity, Users, LogIn, ClipboardCheck, BookOpen, Percent, Search, RefreshCw, Eye, ChevronDown, ChevronUp, Clock } from 'lucide-react';
import { client } from '@/api/client';
import { useAuth } from '@/lib/AuthContext';
import { buildRecentActivity } from '@/lib/recent-activity';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import AdminShell from '@/components/admin/AdminShell';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import AdminKpiCard from '@/components/admin/AdminKpiCard';
import AttemptQuizReviewer from '@/components/quiz/AttemptQuizReviewer';

const WINDOWS = [24, 48, 72];

const formatDate = (ts) => new Date(ts).toLocaleString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function relativeTime(ts, now) {
  const minutes = Math.max(0, Math.round((now - ts) / 60000));
  if (minutes < 1) return 'hace un momento';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return `hace ${days} d ${hours % 24} h`;
}

function gradeClass(pct) {
  if (pct === null || pct === undefined) return 'bg-slate-100 text-slate-600';
  if (pct >= 80) return 'bg-emerald-100 text-emerald-800';
  if (pct >= 60) return 'bg-amber-100 text-amber-800';
  return 'bg-rose-100 text-rose-800';
}

function Grade({ value, label }) {
  return <span className={`inline-flex min-w-12 justify-center rounded-full px-2.5 py-1 text-xs font-bold ${gradeClass(value)}`}>{value === null || value === undefined ? (label || '—') : `${value}%`}</span>;
}

const STATUS_LABEL = { completed: 'Terminado', in_progress: 'En curso', started: 'Abierto sin responder' };

function SubjectChip({ subject }) {
  return <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700">
    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: subject.color || '#94a3b8' }} aria-hidden="true" />{subject.name}
  </span>;
}

function AttemptRow({ row, now, onReview, showStudent }) {
  return <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
    <div className="min-w-0 flex-1">
      {showStudent && <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{showStudent}</p>}
      <p className="break-words font-semibold text-slate-900">{row.quizTitle}</p>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
        <SubjectChip subject={row.subject} />
        <span>{STATUS_LABEL[row.status]}</span>
        <span>· {row.status === 'completed' ? `${row.score}/${row.total} aciertos` : `${row.answered}/${row.total} respondidas · ${row.score} aciertos`}</span>
        <time dateTime={new Date(row.timestamp).toISOString()} title={formatDate(row.timestamp)}>· {relativeTime(row.timestamp, now)}</time>
      </div>
    </div>
    <div className="flex items-center gap-2">
      <Grade value={row.status === 'completed' ? row.percentage : null} label={row.status === 'completed' ? '—' : 'En curso'} />
      <Button variant="outline" size="sm" className="gap-1.5" onClick={() => onReview(row)}><Eye className="h-4 w-4" />Ver intento</Button>
    </div>
  </li>;
}

function StudentCard({ student, now, onReview }) {
  const [open, setOpen] = useState(false);
  return <Card>
    <CardContent className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {student.isActiveNow && <span className="relative flex h-2.5 w-2.5" title="Activo en la última hora"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" /></span>}
            <p className="break-words text-base font-bold text-slate-900">{student.name}</p>
          </div>
          <p className="text-sm text-slate-600">{student.email || student.username}{student.courseNames.length > 0 && ` · ${student.courseNames.join(', ')}`}</p>
          <p className="mt-1 text-xs text-slate-500">
            Última actividad {relativeTime(student.lastActivity, now)} ({formatDate(student.lastActivity)})
            {student.signIn > 0 && ` · Ingresó ${relativeTime(student.signIn, now)}`}
          </p>
        </div>
        <div className="text-right">
          <Grade value={student.average} label="Sin calificación" />
          <p className="mt-1 text-xs text-slate-500">Promedio de terminados</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-700">
        <span className="rounded-lg bg-slate-100 px-2 py-1"><strong>{student.attempts.length}</strong> intentos</span>
        <span className="rounded-lg bg-slate-100 px-2 py-1"><strong>{student.completedCount}</strong> terminados</span>
        <span className="rounded-lg bg-slate-100 px-2 py-1"><strong>{student.inProgressCount}</strong> en curso</span>
        {student.subjects.map(subject => <SubjectChip key={subject.id} subject={subject} />)}
      </div>
      {student.attempts.length === 0
        ? <p className="mt-3 text-sm text-slate-500">Ingresó a la plataforma sin abrir quizzes en este periodo.</p>
        : <>
          <Button variant="ghost" size="sm" className="mt-2 gap-1 px-0 text-primary" onClick={() => setOpen(v => !v)} aria-expanded={open}>
            {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}{open ? 'Ocultar quizzes' : `Ver quizzes realizados (${student.attempts.length})`}
          </Button>
          {open && <ul className="divide-y divide-slate-100">{student.attempts.map(row => <AttemptRow key={row.id} row={row} now={now} onReview={onReview} />)}</ul>}
        </>}
    </CardContent>
  </Card>;
}

function SummaryTable({ items, nameOf, empty }) {
  if (!items.length) return <p className="py-6 text-sm text-slate-600">{empty}</p>;
  return <div className="overflow-x-auto">
    <table className="w-full min-w-[560px] text-left text-sm">
      <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
        <tr><th className="py-2 pr-3">Nombre</th><th className="px-3 py-2 text-right">Estudiantes</th><th className="px-3 py-2 text-right">Intentos</th><th className="px-3 py-2 text-right">Terminados</th><th className="px-3 py-2 text-center">Promedio</th><th className="px-3 py-2 text-center">Rango</th></tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {items.map((item, i) => <tr key={item.id || item.quizId || i}>
          <td className="py-2.5 pr-3 font-medium text-slate-900">{nameOf(item)}</td>
          <td className="px-3 py-2.5 text-right">{item.studentCount}</td>
          <td className="px-3 py-2.5 text-right">{item.attempts}</td>
          <td className="px-3 py-2.5 text-right">{item.completedCount}</td>
          <td className="px-3 py-2.5 text-center"><Grade value={item.average} /></td>
          <td className="px-3 py-2.5 text-center text-xs text-slate-600">{item.worst === null ? '—' : `${item.worst}% – ${item.best}%`}</td>
        </tr>)}
      </tbody>
    </table>
  </div>;
}

export default function AdminRecentActivity() {
  const { user } = useAuth();
  const enabled = user?.role === 'admin';
  const [hours, setHours] = useState(72);
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [review, setReview] = useState(null);

  const refetchInterval = 60_000;
  const usersQuery = useQuery({ queryKey: ['all-users'], queryFn: () => client.entities.User.list('-created_date', 1000), enabled, refetchInterval });
  const attemptsQuery = useQuery({ queryKey: ['quiz-attempts'], queryFn: () => client.entities.QuizAttempt.list('-created_date', 2000), enabled, refetchInterval });
  const enrollmentsQuery = useQuery({ queryKey: ['all-enrollments'], queryFn: () => client.entities.CourseEnrollment.list('-created_date'), enabled });
  const quizzesQuery = useQuery({ queryKey: ['quizzes'], queryFn: () => client.entities.Quiz.list(), enabled });
  const subjectsQuery = useQuery({ queryKey: ['subjects'], queryFn: () => client.entities.Subject.list(), enabled });
  const coursesQuery = useQuery({ queryKey: ['courses'], queryFn: () => client.entities.Course.list('order'), enabled });
  const foldersQuery = useQuery({ queryKey: ['folders'], queryFn: () => client.entities.Folder.list(), enabled });
  const queries = [usersQuery, attemptsQuery, enrollmentsQuery, quizzesQuery, subjectsQuery, coursesQuery, foldersQuery];
  const loading = usersQuery.isPending || attemptsQuery.isPending;
  const failed = queries.filter(q => q.isError);
  const updatedAt = Math.max(usersQuery.dataUpdatedAt || 0, attemptsQuery.dataUpdatedAt || 0);

  const activity = useMemo(() => buildRecentActivity({
    users: usersQuery.data || [], attempts: attemptsQuery.data || [], enrollments: enrollmentsQuery.data || [],
    quizzes: quizzesQuery.data || [], subjects: subjectsQuery.data || [], courses: coursesQuery.data || [], folders: foldersQuery.data || [],
    now: updatedAt || Date.now(), hours,
  }), [usersQuery.data, attemptsQuery.data, enrollmentsQuery.data, quizzesQuery.data, subjectsQuery.data, coursesQuery.data, foldersQuery.data, updatedAt, hours]);

  const term = search.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const matches = (text) => String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(term);
  const students = activity.students.filter(s =>
    (subjectFilter === 'all' || s.subjects.some(sub => sub.id === subjectFilter)) &&
    (!term || matches(s.name) || matches(s.email) || matches(s.username) || s.attempts.some(r => matches(r.quizTitle) || matches(r.subject.name))));
  const events = activity.events.filter(e =>
    (subjectFilter === 'all' || e.row?.subject.id === subjectFilter) &&
    (!term || matches(e.studentName) || matches(e.row?.quizTitle) || matches(e.row?.subject.name)));

  const openReview = (row) => setReview({ attempt: row.attempt, quizTitle: row.quizTitle });
  const { totals } = activity;

  return (
    <AdminShell>
      <AdminPageHeader icon={Activity} title="Actividad reciente" subtitle={`Quién ingresó, qué quizzes realizó, en qué materias y con qué calificación durante las últimas ${hours} horas.`} actions={<>
        <div role="group" aria-label="Periodo" className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          {WINDOWS.map(h => <button key={h} type="button" onClick={() => setHours(h)} aria-pressed={hours === h} className={`min-h-9 rounded-lg px-3 text-sm font-semibold transition-colors ${hours === h ? 'bg-primary text-primary-foreground' : 'text-slate-600 hover:bg-slate-100'}`}>{h} h</button>)}
        </div>
        <Button variant="outline" className="min-h-11 gap-2" onClick={() => queries.forEach(q => void q.refetch())}><RefreshCw className={`h-4 w-4 ${usersQuery.isFetching || attemptsQuery.isFetching ? 'animate-spin' : ''}`} />Actualizar</Button>
      </>} />

      {failed.length > 0 && <div role="alert" className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">No se pudieron cargar todos los datos; la actividad puede estar incompleta.</div>}

      <div className="mb-3 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <AdminKpiCard icon={Users} label="Estudiantes activos" value={totals.activeStudents} loading={loading} />
        <AdminKpiCard icon={LogIn} label="Ingresos registrados" value={totals.signIns} loading={loading} />
        <AdminKpiCard icon={ClipboardCheck} label={`Intentos (${totals.completed} terminados)`} value={totals.attempts} loading={loading} />
        <AdminKpiCard icon={BookOpen} label="Materias consultadas" value={totals.subjects} loading={loading} />
        <AdminKpiCard icon={Percent} label="Promedio general" value={totals.average === null ? '—' : `${totals.average}%`} loading={loading} />
      </div>
      <p className="mb-6 flex items-center gap-1.5 text-xs text-slate-500"><Clock className="h-3.5 w-3.5" />Desde {formatDate(activity.since)} · se actualiza cada minuto{updatedAt ? ` · última lectura ${new Date(updatedAt).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}` : ''}. El promedio solo considera quizzes terminados.</p>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar estudiante, quiz o materia" className="min-h-11 pl-9" aria-label="Buscar" />
        </div>
        <select value={subjectFilter} onChange={e => setSubjectFilter(e.target.value)} aria-label="Filtrar por materia" className="min-h-11 rounded-md border border-slate-300 bg-white px-3 text-sm">
          <option value="all">Todas las materias</option>
          {activity.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>

      {loading ? <p role="status" className="py-10 text-center text-sm text-slate-500">Cargando actividad…</p> : (
        <Tabs defaultValue="students">
          <TabsList className="mb-4 flex h-auto flex-wrap justify-start">
            <TabsTrigger value="students">Estudiantes ({students.length})</TabsTrigger>
            <TabsTrigger value="timeline">Cronología ({events.length})</TabsTrigger>
            <TabsTrigger value="subjects">Por materia ({activity.subjects.length})</TabsTrigger>
            <TabsTrigger value="quizzes">Por quiz ({activity.quizzes.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="students" className="space-y-3">
            {students.length === 0
              ? <Card><CardContent className="py-10 text-center text-sm text-slate-600">{activity.students.length === 0 ? `No hubo ingresos ni intentos en las últimas ${hours} horas.` : 'Ningún estudiante coincide con los filtros.'}</CardContent></Card>
              : students.map(student => <StudentCard key={student.key} student={student} now={activity.now} onReview={openReview} />)}
          </TabsContent>

          <TabsContent value="timeline">
            <Card><CardContent className="p-4 sm:p-5">
              {events.length === 0 ? <p className="py-6 text-sm text-slate-600">Sin eventos en este periodo.</p> :
                <ul className="divide-y divide-slate-100">
                  {events.map((e, i) => e.type === 'sign_in'
                    ? <li key={`s-${e.studentKey}-${i}`} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <span className="flex items-center gap-2"><LogIn className="h-4 w-4 text-primary" /><strong>{e.studentName}</strong> ingresó a la plataforma</span>
                      <time className="text-xs text-slate-500" dateTime={new Date(e.timestamp).toISOString()} title={formatDate(e.timestamp)}>{relativeTime(e.timestamp, activity.now)}</time>
                    </li>
                    : <AttemptRow key={`a-${e.row.id}-${i}`} row={e.row} now={activity.now} onReview={openReview} showStudent={e.studentName} />)}
                </ul>}
            </CardContent></Card>
          </TabsContent>

          <TabsContent value="subjects">
            <Card><CardHeader><CardTitle className="text-lg">Materias con actividad</CardTitle></CardHeader><CardContent>
              <SummaryTable items={activity.subjects} nameOf={s => <SubjectChip subject={s} />} empty="Ninguna materia tuvo intentos en este periodo." />
            </CardContent></Card>
          </TabsContent>

          <TabsContent value="quizzes">
            <Card><CardHeader><CardTitle className="text-lg">Quizzes realizados</CardTitle></CardHeader><CardContent>
              <SummaryTable items={activity.quizzes} nameOf={q => <span className="flex flex-col gap-1"><span>{q.title}</span><span><SubjectChip subject={q.subject} /></span></span>} empty="No se realizaron quizzes en este periodo." />
            </CardContent></Card>
          </TabsContent>
        </Tabs>
      )}

      <p className="mt-6 text-sm text-slate-600">Para el historial completo de cada alumno consulta <Link to="/AdminProgress" className="font-semibold text-primary underline-offset-2 hover:underline">Progreso y respuestas</Link>.</p>

      {review && <AttemptQuizReviewer attempt={review.attempt} quizTitle={review.quizTitle} quizzes={quizzesQuery.data || []} isAdmin={false} onClose={() => setReview(null)} />}
    </AdminShell>
  );
}
