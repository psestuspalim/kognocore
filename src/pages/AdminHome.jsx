import { useMemo, useState, lazy, Suspense } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { BookOpen, Users, FileJson, Wrench, FileDown, LayoutDashboard, Activity, UserPlus, Flag, KeyRound } from 'lucide-react';
import { client } from '@/api/client';
import { useAuth } from '@/lib/AuthContext';
import { buildStudentDirectory } from '@/lib/student-activity';
import { buildRecentActivity } from '@/lib/recent-activity';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import AdminShell from '@/components/admin/AdminShell';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import AdminKpiCard from '@/components/admin/AdminKpiCard';

const QuizExporter = lazy(() => import('@/components/admin/QuizExporter'));
const MaintenanceToolsModal = lazy(() => import('@/components/admin/MaintenanceToolsModal'));

const actions = [
  { href: '/AdminContent', icon: BookOpen, label: 'Organizar el curso', description: 'Materias, carpetas y quizzes en una sola estructura.' },
  { href: '/AdminJsonManager', icon: FileJson, label: 'Importar quizzes', description: 'Elige el destino, revisa las preguntas y guarda.' },
  { href: '/AdminStudents', icon: Users, label: 'Consultar estudiantes', description: 'Último uso, progreso y permisos de acceso.' },
  { href: '/AdminUserGenerator', icon: UserPlus, label: 'Crear cuentas', description: 'Prepara los accesos de un alumno o de un grupo.' },
];

export default function AdminHome() {
  const { user } = useAuth();
  const [showQuizExporter, setShowQuizExporter] = useState(false);
  const [showMaintenanceTools, setShowMaintenanceTools] = useState(false);
  const enabled = user?.role === 'admin';
  const coursesQuery = useQuery({ queryKey: ['courses'], queryFn: () => client.entities.Course.list('order'), enabled });
  const quizzesQuery = useQuery({ queryKey: ['quizzes'], queryFn: () => client.entities.Quiz.list('-created_date'), enabled });
  const usersQuery = useQuery({ queryKey: ['all-users'], queryFn: () => client.entities.User.list(), enabled });
  const attemptsQuery = useQuery({ queryKey: ['admin-home-attempts'], queryFn: () => client.entities.QuizAttempt.list('-created_date'), enabled });
  const enrollmentsQuery = useQuery({ queryKey: ['all-enrollments'], queryFn: () => client.entities.CourseEnrollment.list('-created_date'), enabled });
  const courses = coursesQuery.data || [];
  const quizzes = quizzesQuery.data || [];
  const enrollments = enrollmentsQuery.data || [];
  const students = useMemo(() => buildStudentDirectory(usersQuery.data, enrollmentsQuery.data, attemptsQuery.data), [usersQuery.data, enrollmentsQuery.data, attemptsQuery.data]);
  const subjectsQuery = useQuery({ queryKey: ['subjects'], queryFn: () => client.entities.Subject.list(), enabled });
  const recent = useMemo(() => buildRecentActivity({ users: usersQuery.data || [], enrollments: enrollmentsQuery.data || [], attempts: attemptsQuery.data || [], quizzes: quizzesQuery.data || [], subjects: subjectsQuery.data || [] }), [usersQuery.data, enrollmentsQuery.data, attemptsQuery.data, quizzesQuery.data, subjectsQuery.data]);
  const activityLoading = usersQuery.isPending || attemptsQuery.isPending || enrollmentsQuery.isPending;
  const activityError = usersQuery.isError || attemptsQuery.isError || enrollmentsQuery.isError;
  const queries = [coursesQuery, quizzesQuery, usersQuery, attemptsQuery, enrollmentsQuery];
  const hasError = queries.some(query => query.isError);
  const recentStudents = students.filter(student => student.isRecent);
  const unusedStudents = students.filter(student => !student.hasUsed);
  const pendingRequests = enrollments.filter(enrollment => enrollment.status === 'pending').length;

  return (
    <AdminShell>
      <AdminPageHeader icon={LayoutDashboard} title="Resumen" subtitle="Organiza tus cursos y acompaña el avance de tus estudiantes." actions={
        <Button asChild className="min-h-11 gap-2"><Link to="/AdminJsonManager"><FileJson className="h-4 w-4" />Importar quizzes</Link></Button>
      } />
      {hasError && <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <p>No se pudieron cargar todos los datos. Los indicadores incompletos se muestran sin cifra.</p>
        <Button variant="outline" onClick={() => queries.filter(query => query.isError).forEach(query => void query.refetch())}>Reintentar</Button>
      </div>}
      <div className="mb-3 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminKpiCard icon={BookOpen} label="Cursos" value={coursesQuery.isError ? '—' : courses.length} loading={coursesQuery.isPending} />
        <AdminKpiCard icon={FileJson} label="Quizzes disponibles" value={quizzesQuery.isError ? '—' : quizzes.filter(quiz => !quiz.is_hidden && !quiz.is_deleted).length} loading={quizzesQuery.isPending} />
        <AdminKpiCard icon={Activity} label="Con actividad en 30 días" value={activityError ? '—' : recentStudents.length} loading={activityLoading} />
        <AdminKpiCard icon={Users} label="Estudiantes sin uso" value={activityError ? '—' : unusedStudents.length} loading={activityLoading} />
      </div>
      <p className="mb-8 text-sm text-slate-600">La actividad se basa en accesos e intentos registrados. Crear una cuenta o inscribirla a un curso no cuenta como uso.</p>

      <section aria-labelledby="admin-actions" className="mb-8">
        <h2 id="admin-actions" className="mb-4 text-xl font-bold text-slate-900">Tu trabajo diario</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {actions.map(({ href, icon: Icon, label, description }) => <Link key={href} to={href} className="group rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            <Icon className="mb-4 h-6 w-6 text-primary" aria-hidden="true" />
            <h3 className="mb-2 text-base font-semibold text-slate-900">{label}</h3>
            <p className="text-sm leading-relaxed text-slate-600">{description}</p>
          </Link>)}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg">Actividad de las últimas 72 horas</CardTitle>
              {!activityLoading && !activityError && <p className="mt-1 text-sm text-slate-600">{recent.totals.activeStudents} estudiantes · {recent.totals.attempts} intentos · promedio {recent.totals.average === null ? '—' : `${recent.totals.average}%`}</p>}
            </div>
            <Button asChild variant="outline" size="sm"><Link to="/AdminRecentActivity">Analizar actividad</Link></Button>
          </CardHeader>
          <CardContent>
            {activityLoading ? <p role="status" className="py-6 text-sm text-slate-500">Cargando actividad…</p> : activityError ? <p className="py-6 text-sm text-slate-600">No se pudo completar el resumen de actividad.</p> : recent.students.length === 0 ? <p className="py-6 text-sm text-slate-600">No hubo ingresos ni intentos en las últimas 72 horas.</p> : <ul className="divide-y divide-slate-100">
              {recent.students.slice(0, 6).map(student => <li key={student.key} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="break-words font-semibold text-slate-900">{student.name}</p>
                  <p className="text-sm text-slate-600">{student.attempts.length === 0 ? 'Ingresó sin abrir quizzes' : `${student.attempts.length} intento(s) · ${student.subjects.map(s => s.name).join(', ')}`}{student.average !== null && ` · promedio ${student.average}%`}</p>
                </div>
                <time dateTime={new Date(student.lastActivity).toISOString()} className="text-sm text-slate-600">{new Date(student.lastActivity).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time>
              </li>)}
            </ul>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-lg">Seguimiento del curso</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Link to="/CourseManagement?tab=requests" className="flex min-h-14 items-center gap-3 rounded-xl border border-slate-200 p-3 hover:bg-slate-50"><KeyRound className="h-5 w-5 text-primary" /><span className="flex-1 text-sm font-semibold">Solicitudes de inscripción</span><span className="font-bold">{enrollmentsQuery.isPending || enrollmentsQuery.isError ? '—' : pendingRequests}</span></Link>
            <Link to="/AdminProgress" className="flex min-h-14 items-center gap-3 rounded-xl border border-slate-200 p-3 hover:bg-slate-50"><Activity className="h-5 w-5 text-primary" /><span className="text-sm font-semibold">Consultar progreso y revisar respuestas</span></Link>
            <Link to="/AdminQuestionReviews" className="flex min-h-14 items-center gap-3 rounded-xl border border-slate-200 p-3 hover:bg-slate-50"><Flag className="h-5 w-5 text-primary" /><span className="text-sm font-semibold">Resolver preguntas reportadas</span></Link>
          </CardContent>
        </Card>
      </div>

      <details className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
        <summary className="cursor-pointer text-base font-semibold text-slate-700">Exportación y mantenimiento</summary>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button variant="outline" className="min-h-11 gap-2" onClick={() => setShowQuizExporter(true)}><FileDown className="h-4 w-4" />Exportar quizzes</Button>
          <Button variant="outline" className="min-h-11 gap-2" onClick={() => setShowMaintenanceTools(true)}><Wrench className="h-4 w-4" />Herramientas de mantenimiento</Button>
        </div>
      </details>
      <Dialog open={showQuizExporter} onOpenChange={setShowQuizExporter}>
        <DialogContent className="max-w-4xl"><DialogHeader><DialogTitle>Exportar quizzes</DialogTitle><DialogDescription>Descarga una copia de tus cuestionarios.</DialogDescription></DialogHeader>
          {showQuizExporter && <Suspense fallback={<p role="status">Cargando exportación…</p>}><QuizExporter onClose={() => setShowQuizExporter(false)} /></Suspense>}
        </DialogContent>
      </Dialog>
      {showMaintenanceTools && <Suspense fallback={<p role="status">Cargando herramientas…</p>}><MaintenanceToolsModal open onOpenChange={setShowMaintenanceTools} /></Suspense>}
    </AdminShell>
  );
}
