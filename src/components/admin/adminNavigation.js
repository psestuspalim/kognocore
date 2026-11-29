import { LayoutDashboard, BookOpen, Users, FileJson, FolderTree, Trash2, TrendingUp, UserPlus, Flag, Activity } from 'lucide-react';

export const adminNavigation = [
  {
    section: 'Organizar y publicar',
    items: [
      { label: 'Resumen', icon: LayoutDashboard, href: 'AdminHome' },
      { label: 'Cursos y contenido', icon: FolderTree, href: 'AdminContent' },
      { label: 'Importar quizzes', icon: FileJson, href: 'AdminJsonManager' },
    ],
  },
  {
    section: 'Estudiantes y acceso',
    items: [
      { label: 'Estudiantes', icon: Users, href: 'AdminStudents', related: ['AdminStudentDetail'] },
      { label: 'Crear cuentas', icon: UserPlus, href: 'AdminUserGenerator' },
      { label: 'Códigos e inscripciones', icon: BookOpen, href: 'CourseManagement' },
    ],
  },
  {
    section: 'Seguimiento',
    items: [
      { label: 'Actividad reciente (72 h)', icon: Activity, href: 'AdminRecentActivity' },
      { label: 'Progreso y respuestas', icon: TrendingUp, href: 'AdminProgress' },
      { label: 'Preguntas reportadas', icon: Flag, href: 'AdminQuestionReviews' },
      { label: 'Papelera', icon: Trash2, href: 'AdminTrash' },
    ],
  },
];

export function isAdminDestinationActive(item, pathname) {
  const page = pathname.replace(/\/+$/, '').split('/').pop().toLowerCase();
  return [item.href, ...(item.related || [])].some(name => name.toLowerCase() === page);
}
