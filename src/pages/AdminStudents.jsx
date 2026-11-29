import { useMemo } from 'react';
import { client } from '@/api/client';
import { useQuery } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import AdminShell from '@/components/admin/AdminShell';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import StudentAccounts from '@/components/admin/StudentAccounts';
import { buildStudentDirectory } from '@/lib/student-activity';

export default function AdminStudents() {
  const users = useQuery({ queryKey: ['all-users'], queryFn: () => client.entities.User.list() });
  const enrollments = useQuery({ queryKey: ['admin-students-enrollments'], queryFn: () => client.entities.CourseEnrollment.list() });
  const attempts = useQuery({ queryKey: ['admin-students-attempts'], queryFn: () => client.entities.QuizAttempt.list('-created_date', 5000) });
  const students = useMemo(() => buildStudentDirectory(users.data, enrollments.data, attempts.data), [users.data, enrollments.data, attempts.data]);
  const loading = users.isPending || enrollments.isPending || attempts.isPending;
  const error = users.error || enrollments.error || attempts.error;

  return <AdminShell>
    <AdminPageHeader icon={Users} title="Estudiantes y cuentas" subtitle="Un solo directorio para consultar actividad, asignar cursos y administrar el acceso." />
    <StudentAccounts students={students} loading={loading} error={error} onRetry={() => { users.refetch(); enrollments.refetch(); attempts.refetch(); }} />
  </AdminShell>;
}
