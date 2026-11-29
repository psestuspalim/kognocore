import { client } from '@/api/client';
import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  User, Mail, Calendar, BookOpen,
  TrendingUp, Activity, CheckCircle2, XCircle
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import AdminShell from '../components/admin/AdminShell';
import AdminPageHeader from '../components/admin/AdminPageHeader';
import { buildStudentDirectory, activityTimestamp, isInternalStudentEmail } from '@/lib/student-activity';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';

export default function AdminStudentDetail() {
  const urlParams = new URLSearchParams(window.location.search);
  const studentId = urlParams.get('id');
  const learnerIdParam = urlParams.get('learner_id');
  const emailParam = urlParams.get('email');

  const { data: student, isPending, error, refetch } = useQuery({
    queryKey: ['student', studentId, learnerIdParam, emailParam],
    queryFn: async () => {
      const [users, attempts, enrollments] = await Promise.all([
        client.entities.User.list(),
        client.entities.QuizAttempt.list('-created_date', 5000),
        client.entities.CourseEnrollment.list()
      ]);
      return buildStudentDirectory(users, enrollments, attempts).find(user =>
        user.id === studentId ||
        (learnerIdParam && user.learner_id === learnerIdParam) ||
        (emailParam && user.email?.toLowerCase() === emailParam.toLowerCase())
      ) || null;
    }
  });
  const { data: courses = [] } = useQuery({ queryKey: ['courses'], queryFn: () => client.entities.Course.list('order') });
  const enrollments = student?.managed_student
    ? student.course_ids.map(id => ({ id: `assigned:${id}`, course_id: id, course_name: courses.find(course => course.id === id)?.name || 'Curso asignado', status: 'approved' }))
    : student?.enrollments || [];
  const attempts = student?.attempts || [];

  if (isPending || error || !student) {
    return <AdminShell>
      <AdminPageHeader icon={User} title="Detalle del estudiante" subtitle="Consulta su acceso, cursos y actividad." />
      <Card><CardContent className="space-y-4 p-6">
        {isPending ? <p role="status">Cargando estudiante…</p> : error ? <><p role="alert">No se pudo cargar el estudiante.</p><Button onClick={() => refetch()}>Reintentar</Button></> : <p>No se encontró este estudiante.</p>}
        <Button variant="outline" asChild><Link to={createPageUrl('AdminStudents')}>Volver a estudiantes</Link></Button>
      </CardContent></Card>
    </AdminShell>;
  }

  const totalQuestions = student.totalQuestions;
  const totalCorrect = student.totalCorrect;
  const accuracy = totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;

  return (
    <AdminShell>
      <AdminPageHeader
        icon={User}
        title={student.username || student.full_name || 'Estudiante'}
        subtitle={isInternalStudentEmail(student.email) ? `Usuario: ${student.username}` : student.email}
        badge={<Badge variant="outline">{student.activityLabel}</Badge>}
        actions={<Button variant="outline" asChild><Link to={createPageUrl('AdminStudents')}>Volver a estudiantes</Link></Button>}
      />

      {/* Profile Card with KPIs */}
      <Card className="mb-8 rounded-2xl">
        <CardContent className="p-6">
          <div className="flex items-start gap-6 mb-6">
            <div className="w-20 h-20 rounded-2xl bg-linear-to-br from-primary to-primary/70 flex items-center justify-center text-primary-foreground font-bold text-3xl shrink-0">
              {(student.username || student.full_name || student.email || 'E')[0].toUpperCase()}
            </div>
            <div className="flex-1">
              <h2 className="text-xl font-semibold mb-2">
                {student.username || student.full_name || 'Sin nombre'}
              </h2>
              <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                {student.email && !isInternalStudentEmail(student.email) && <span className="flex items-center gap-1">
                  <Mail className="w-4 h-4" />
                  {student.email}
                </span>}
                <span>{student.lastActivity ? `Último uso ${formatDistanceToNow(new Date(student.lastActivity), { addSuffix: true, locale: es })}` : student.activityLabel}</span>
                {activityTimestamp(student.created_date) > 0 && (
                  <span className="flex items-center gap-1">
                    <Calendar className="w-4 h-4" />
                    Registrado {formatDistanceToNow(new Date(student.created_date), { addSuffix: true, locale: es })}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-muted rounded-xl p-4">
              <p className="text-xs text-muted-foreground mb-1">Cursos</p>
              <p className="text-2xl font-semibold">{student.course_ids.length}</p>
            </div>
            <div className="bg-muted rounded-xl p-4">
              <p className="text-xs text-muted-foreground mb-1">Intentos</p>
              <p className="text-2xl font-semibold">{attempts.length}</p>
            </div>
            <div className="bg-muted rounded-xl p-4">
              <p className="text-xs text-muted-foreground mb-1">Precisión</p>
              <p className="text-2xl font-semibold">{totalQuestions ? `${accuracy}%` : "—"}</p>
            </div>
            <div className="bg-muted rounded-xl p-4">
              <p className="text-sm text-muted-foreground mb-1">Completados</p>
              <p className="text-2xl font-semibold">{attempts.filter(attempt => attempt.is_completed).length}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs defaultValue="profile" className="w-full">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
          <TabsTrigger value="profile">
            <User className="w-4 h-4 mr-2" />
            Perfil
          </TabsTrigger>
          <TabsTrigger value="enrollments">
            <BookOpen className="w-4 h-4 mr-2" />
            Inscripciones
          </TabsTrigger>
          <TabsTrigger value="performance">
            <TrendingUp className="w-4 h-4 mr-2" />
            Desempeño
          </TabsTrigger>
          <TabsTrigger value="activity">
            <Activity className="w-4 h-4 mr-2" />
            Actividad
          </TabsTrigger>

        </TabsList>

        <TabsContent value="profile" className="mt-6">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-lg font-semibold">Información del Perfil</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Nombre completo</p>
                  <p className="font-medium">{student.full_name || 'No especificado'}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground mb-1">Usuario de ingreso</p>
                  <p className="font-medium">{student.username || 'No especificado'}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Email</p>
                  <p className="font-medium">{student.email}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground mb-1">Permiso de acceso</p>
                  <Badge>{student.managed_student ? student.is_active ? 'Acceso habilitado' : 'Acceso suspendido' : 'Acceso por código / histórico'}</Badge>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">ID</p>
                  <p className="font-mono text-xs">{student.id}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Fecha de registro</p>
                  <p className="font-medium">
                    {activityTimestamp(student.created_date) ? new Date(student.created_date).toLocaleDateString('es-ES') : 'N/A'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="enrollments" className="mt-6">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-lg font-semibold">Cursos Inscritos ({enrollments.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {enrollments.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">No hay inscripciones</p>
              ) : (
                <div className="space-y-2">
                  {enrollments.map((enrollment) => (
                    <div key={enrollment.id} className="flex items-center justify-between p-3 border-b last:border-0">
                      <div>
                        <p className="font-medium">{enrollment.course_name}</p>
                        {enrollment.access_code && <p className="text-xs text-muted-foreground">
                          Código: {enrollment.access_code}
                        </p>}
                      </div>
                      <Badge variant="secondary">{enrollment.status === 'pending' ? 'Pendiente' : enrollment.status === 'rejected' ? 'Rechazada' : 'Inscrito'}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="performance" className="mt-6">
          <div className="grid grid-cols-1 gap-6">
            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle className="text-lg font-semibold">Estadísticas Generales</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-gray-600">Total de intentos</span>
                  <span className="font-bold text-2xl">{attempts.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-600">Preguntas respondidas</span>
                  <span className="font-bold text-2xl">{totalQuestions}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-600 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-green-600" />
                    Respuestas correctas
                  </span>
                  <span className="font-bold text-2xl text-green-600">{totalCorrect}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-600 flex items-center gap-2">
                    <XCircle className="w-4 h-4 text-red-600" />
                    Respuestas incorrectas
                  </span>
                  <span className="font-bold text-2xl text-red-600">{totalQuestions - totalCorrect}</span>
                </div>
                <div className="flex items-center justify-between pt-4 border-t">
                  <span className="text-gray-600">Precisión promedio</span>
                  <span className="font-bold text-3xl text-indigo-600">{accuracy}%</span>
                </div>
              </CardContent>
            </Card>

          </div>
        </TabsContent>

        <TabsContent value="activity" className="mt-6">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-lg font-semibold">Últimos Intentos ({attempts.slice(0, 10).length})</CardTitle>
            </CardHeader>
            <CardContent>
              {attempts.length === 0 ? (
                <p className="text-center text-gray-500 py-8">No hay actividad registrada</p>
              ) : (
                <div className="space-y-2">
                  {attempts.slice(0, 10).map((attempt) => (
                    <div key={attempt.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                      <div className="flex-1">
                        <p className="font-medium text-gray-900">{attempt.quiz_title || 'Quiz'}</p>
                        <p className="text-xs text-gray-500">
                          {activityTimestamp(attempt.completed_at || attempt.created_date) ? formatDistanceToNow(new Date(attempt.completed_at || attempt.created_date), { addSuffix: true, locale: es }) : 'Fecha desconocida'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-lg">
                          {attempt.score}/{attempt.total_questions}
                        </p>
                        <p className="text-xs text-gray-500">
                          {attempt.total_questions > 0 ? `${Math.round((attempt.score / attempt.total_questions) * 100)}%` : 'Sin respuestas'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>


      </Tabs>
    </AdminShell>
  );
}
