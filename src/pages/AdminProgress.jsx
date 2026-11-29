import { correctAnswerText, answerOutcome } from '@/lib/answer-report';
import { useMemo, useState } from 'react';
import { client, approveStudentAnswer, reassignQuizAttempt } from '@/api/client';
import { useAuth } from '@/lib/AuthContext';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Search, TrendingUp, AlertCircle, Calendar, Trash2, Eye, ChevronDown, ChevronUp, FileDown, ArrowRightLeft } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { useSearchParams } from 'react-router-dom';
import AdminShell from '@/components/admin/AdminShell';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import MathText from '../components/quiz/MathText';
import { fromCompactFormat, isCompactFormat } from '../components/utils/quizFormats';
import AttemptDetailModal from '../components/admin/AttemptDetailModal';
import StudentProgressModal from '../components/admin/StudentProgressModal';
import AnswerReviewPanel from '../components/admin/AnswerReviewPanel';
import AttemptQuizReviewer from '../components/quiz/AttemptQuizReviewer';
import { normalizeQuizQuestion } from '@/lib/quiz-normalization';
import { buildStudentDirectory, attemptActivityTimestamp, activityTimestamp, isInternalStudentEmail } from '@/lib/student-activity';

const safeFormatDate = (value, pattern = 'dd/MM/yyyy HH:mm') => {
  const ts = activityTimestamp(value);
  if (!ts) return 'Sin fecha';
  try {
    return format(new Date(ts), pattern);
  } catch {
    return 'Sin fecha';
  }
};

export default function AdminProgress() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [searchTerm, setSearchTerm] = useState('');
  const [showPendingStudents, setShowPendingStudents] = useState(false);
  const [selectedStudentKey, setSelectedStudentKey] = useState(null);
  const [selectedAttempt, setSelectedAttempt] = useState(null);
  const [reviewQuizAttempt, setReviewQuizAttempt] = useState(null);
  const [reassignTarget, setReassignTarget] = useState(null);
  const [reassignStudentKey, setReassignStudentKey] = useState('');
  const [expandedAttempts, setExpandedAttempts] = useState({});
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = searchParams.get('tab') === 'review' ? 'review' : 'students';

  const queryClient = useQueryClient();
  const approveAnswerMutation = useMutation({
    mutationFn: ({ row, reason }) => approveStudentAnswer(row.attempt.id, {
      source: row.reviewSource, index: row.reviewIndex,
      question: row.question, selected_answer: row.rawSelectedAnswer, expected_score: Number(row.attempt.score), reason
    }),
    onSuccess: (attempt) => {
      queryClient.setQueryData(['quiz-attempts'], (previous = []) => previous.map(item => item.id === attempt.id ? attempt : item));
      setSelectedAttempt(null);
      queryClient.invalidateQueries({ queryKey: ['quiz-attempts'] });
      toast.success(`Respuesta validada. Calificación: ${attempt.score}/${attempt.total_questions}`);
    },
    onError: (error) => { toast.error(error.message || 'No se pudo guardar la revisión'); }
  });

  const { data: attempts = [], isLoading: attemptsLoading, isError: attemptsError } = useQuery({
    queryKey: ['quiz-attempts'],
    queryFn: () => client.entities.QuizAttempt.list('-created_date', 2000),
    enabled: isAdmin,
    retry: 1,
  });

  const deleteAttemptMutation = useMutation({
    mutationFn: (id) => client.entities.QuizAttempt.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quiz-attempts'] });
      queryClient.invalidateQueries({ queryKey: ['admin-home-attempts'] });
      toast.success('Intento eliminado');
      setSelectedAttempt(null);
    },
    onError: () => toast.error('Error al eliminar')
  });

  const reassignAttemptMutation = useMutation({
    mutationFn: ({ id, student }) => reassignQuizAttempt(id, student),
    onSuccess: (updated, { student }) => {
      queryClient.setQueryData(['quiz-attempts'], (previous = []) => previous.map(item => item.id === updated.id ? updated : item));
      queryClient.invalidateQueries({ queryKey: ['quiz-attempts'] });
      queryClient.invalidateQueries({ queryKey: ['admin-home-attempts'] });
      toast.success(`Intento movido a ${student.full_name || student.username || student.email}`);
      setReassignTarget(null);
      setReassignStudentKey('');
    },
    onError: (error) => toast.error(error?.message || 'No se pudo reasignar el intento')
  });

  const { data: quizzes = [], isLoading: quizzesLoading, isError: quizzesError } = useQuery({
    queryKey: ['quizzes'],
    queryFn: () => client.entities.Quiz.list(),
    enabled: isAdmin,
    retry: 1,
  });

  const { data: subjects = [], isLoading: subjectsLoading, isError: subjectsError } = useQuery({
    queryKey: ['subjects'],
    queryFn: () => client.entities.Subject.list(),
    enabled: isAdmin,
    retry: 1,
  });

  const { data: users = [], isLoading: usersLoading, isError: usersError } = useQuery({
    queryKey: ['all-users'],
    queryFn: () => client.entities.User.list('-created_date', 1000),
    enabled: isAdmin,
    retry: 1,
  });

  const { data: enrollments = [], isLoading: enrollmentsLoading, isError: enrollmentsError } = useQuery({
    queryKey: ['admin-progress-enrollments'],
    queryFn: () => client.entities.CourseEnrollment.list(),
    enabled: isAdmin,
    retry: 1,
  });

  const allStudents = useMemo(() => buildStudentDirectory(users, enrollments, attempts), [users, enrollments, attempts]);
  const selectedStudent = useMemo(
    () => (selectedStudentKey ? allStudents.find(student => student.key === selectedStudentKey) || null : null),
    [allStudents, selectedStudentKey]
  );
  const setSelectedStudent = (student) => setSelectedStudentKey(student ? student.key : null);
  const directoryLoading = attemptsLoading || usersLoading || enrollmentsLoading;
  const directoryError = attemptsError || usersError || enrollmentsError;
  const pendingStudentsCount = allStudents.filter(student => !student.hasUsed).length;
  const students = allStudents
    .filter(student => showPendingStudents || student.hasUsed)
    .filter(student => [student.username, student.full_name, student.email, student.learner_id].some(value => String(value || '').toLowerCase().includes(searchTerm.trim().toLowerCase())));

  const toggleAttemptExpand = attemptId => {
    setExpandedAttempts(previous => ({ ...previous, [attemptId]: !previous[attemptId] }));
  };

  const getQuizTitle = (quizId) => {
    const quiz = quizzes.find(q => q.id === quizId);
    return quiz?.title || 'Cuestionario eliminado';
  };

  const getSubjectName = (subjectId) => {
    const subject = subjects.find(s => s.id === subjectId);
    return subject?.name || 'Sin materia';
  };

  const getExpandedQuizQuestions = (quizId) => {
    const quiz = quizzes.find((q) => q.id === quizId);
    if (!quiz) return [];
    if (Array.isArray(quiz.questions) && quiz.questions.length > 0) return quiz.questions;
    if (Array.isArray(quiz.items) && quiz.items.length > 0) return quiz.items;
    if (isCompactFormat(quiz)) {
      const expanded = fromCompactFormat(quiz);
      return expanded?.questions || [];
    }
    if (quiz?.q && Array.isArray(quiz.q) && quiz.q.length > 0) {
      const parsedQ = quiz.q.map((item) => (typeof item === 'string' ? JSON.parse(item) : item));
      const expanded = quiz.t
        ? fromCompactFormat({ t: quiz.t, q: parsedQ })
        : fromCompactFormat({ m: quiz.m || { t: quiz.title }, q: parsedQ });
      return expanded?.questions || [];
    }
    return [];
  };

  const normalizeOptionText = (opt) => {
    if (typeof opt === 'string') return opt;
    if (!opt || typeof opt !== 'object') return '';
    return String(opt.text ?? opt.value ?? opt.label ?? '').trim();
  };

  const normalizeAnswerOptions = (options = []) =>
    (Array.isArray(options) ? options : [])
      .map((opt, idx) => {
        const text = normalizeOptionText(opt);
        if (!text) return null;
        return {
          id: String(opt?.id ?? idx),
          text,
          isCorrect: Boolean(opt?.isCorrect ?? opt?.c)
        };
      })
      .filter(Boolean);

  const sameAnswerText = (left, right) =>
    String(left || '').trim().toLowerCase() === String(right || '').trim().toLowerCase();

  const escapeHtml = (value) =>
    String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');

  const buildOptionsHtml = (row) => {
    const options = normalizeAnswerOptions(row.answerOptions || []);
    if (options.length === 0) return '<div class="muted">Opciones no disponibles.</div>';

    return `
      <div class="opts">
        ${options
          .map((opt, idx) => {
            const isSelected = sameAnswerText(opt.text, row.selected_answer);
            const isCorrect = opt.isCorrect || sameAnswerText(opt.text, row.correct_answer);
            const cls = isSelected && isCorrect
              ? 'opt selected-correct'
              : isSelected
                ? 'opt selected'
                : isCorrect
                  ? 'opt correct'
                  : 'opt';

            const badges = [
              isSelected ? '<span class="tag tag-selected">Seleccionada</span>' : '',
              isCorrect ? '<span class="tag tag-correct">Correcta</span>' : ''
            ].join('');

            return `
              <div class="${cls}">
                <span class="opt-letter">${String.fromCharCode(65 + idx)}.</span>
                <span class="opt-text">${escapeHtml(opt.text)}</span>
                <span class="opt-tags">${badges}</span>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  };

  const buildOutcomeHtml = (row) => {
    const outcome = answerOutcome(row);
    return `<div class="qa"><strong>Resultado:</strong> ${escapeHtml(outcome.label)}</div>`
      + (outcome.originalAnswer !== null ? `<div class="qa"><strong>Respuesta original:</strong> ${escapeHtml(outcome.originalAnswer || 'Sin respuesta')}</div>` : '')
      + (outcome.revisionCount ? `<div class="muted">Ediciones y reevaluaciones: ${outcome.revisionCount}</div>` : '');
  };

  const getAttemptQuestionRows = (attempt) => {
    const rawQuizQuestions = attempt.quiz_snapshot?.questions || attempt.quiz_snapshot?.items || getExpandedQuizQuestions(attempt.quiz_id);
    const quizQuestions = (rawQuizQuestions || []).map((q, idx) => normalizeQuizQuestion(q, idx));
    const quizQuestionMap = new Map(quizQuestions.map((q) => [q.question, q]));

    if (Array.isArray(attempt.answer_log) && attempt.answer_log.length > 0) {
      return attempt.answer_log.map((entry, idx) => {
        const qIndex = Number.isInteger(entry.answer_index) ? entry.answer_index : idx;
        const quizQuestion = (quizQuestions && quizQuestions[qIndex]) || quizQuestionMap.get(entry.question);
        const questionText = entry.question || quizQuestion?.question || 'Pregunta sin texto';
        const rowOptions = normalizeAnswerOptions(
          entry.answerOptions?.length ? entry.answerOptions : (quizQuestion?.answerOptions || quizQuestion?.options || [])
        );
        const derivedCorrect = correctAnswerText(entry, quizQuestion);

        return {
          ...entry,
          reviewSource: 'answer_log',
          reviewIndex: qIndex,
          rawSelectedAnswer: entry.selected_answer,
          id: `${attempt.id}-${idx}`,
          question: questionText,
          texto: quizQuestion?.texto || entry.texto || null,
          prompt: quizQuestion?.prompt || entry.prompt || null,
          tipo: quizQuestion?.tipo || quizQuestion?.type || entry.tipo || null,
          blancos: quizQuestion?.blancos || entry.blancos || null,
          questionIndex: qIndex,
          quizQuestion,
          selected_answer: entry.selected_answer || '',
          correct_answer: entry.correct_answer || derivedCorrect,
          expectedSource: correctAnswerText(entry) ? 'Respuesta guardada en el intento' : attempt.quiz_snapshot?.questions ? 'Respuesta de la versión guardada del cuestionario' : 'Referencia del banco actual; puede haber cambiado desde el intento',
          imageUrl: entry.imageUrl || quizQuestion?.imageUrl,
          explanation: entry.explanation || quizQuestion?.explanation || quizQuestion?.feedback || quizQuestion?.justificacion || quizQuestion?.rationale,
          answerOptions: rowOptions,
          hint: entry.hint || quizQuestion?.hint || '',
          is_correct: entry.is_correct === true
        };
      });
    }

    return [...(attempt.wrong_questions || []).map((wq, idx) => {
      const qIndex = Number.isInteger(wq.answer_index) ? wq.answer_index : idx;
      const quizQuestion = (quizQuestions && quizQuestions[qIndex]) || quizQuestionMap.get(wq.question);
      const questionText = wq.question || quizQuestion?.question || 'Pregunta sin texto';
      return {
        ...wq,
        reviewSource: 'wrong_questions',
        reviewIndex: qIndex,
        rawSelectedAnswer: wq.selected_answer,
        question: questionText,
        texto: quizQuestion?.texto || wq.texto || null,
        prompt: quizQuestion?.prompt || wq.prompt || null,
        tipo: quizQuestion?.tipo || quizQuestion?.type || wq.tipo || null,
        blancos: quizQuestion?.blancos || wq.blancos || null,
        questionIndex: qIndex,
        quizQuestion,
        selected_answer: wq.selected_answer || '',
        correct_answer: correctAnswerText(wq, quizQuestion),
        expectedSource: correctAnswerText(wq) ? 'Respuesta guardada en el intento' : attempt.quiz_snapshot?.questions ? 'Respuesta de la versión guardada del cuestionario' : 'Referencia del banco actual; puede haber cambiado desde el intento',
        imageUrl: wq.imageUrl || quizQuestion?.imageUrl,
        answerOptions: normalizeAnswerOptions(
          wq.answerOptions?.length ? wq.answerOptions : (quizQuestion?.answerOptions || quizQuestion?.options || [])
        ),
        explanation: wq.explanation || quizQuestion?.explanation || quizQuestion?.feedback || quizQuestion?.justificacion || quizQuestion?.rationale,
        hint: wq.hint || quizQuestion?.hint || '',
        is_correct: false
      };
    }), ...(attempt.admin_reviewed_answers || [])];
  };

  const openPrintWindow = (title, bodyHtml) => {
    const htmlContent = `
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="utf-8">
        <title>${escapeHtml(title)}</title>
        <style>
          @page { size: letter; margin: 14mm; }
          * { box-sizing: border-box; }
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
            color: #0f172a;
            background: #ffffff;
            margin: 0 auto;
            padding: 24px;
            max-width: 820px;
            font-size: 13px;
            line-height: 1.5;
          }
          .toolbar {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 10px 14px;
            margin-bottom: 20px;
            border: 1px solid #cbd5e1;
            border-radius: 10px;
            background: #f8fafc;
          }
          .toolbar button {
            background: #0f172a;
            color: #ffffff;
            border: none;
            border-radius: 8px;
            padding: 8px 16px;
            font-size: 13px;
            font-weight: 600;
            cursor: pointer;
          }
          .header {
            border-bottom: 2px solid #0f172a;
            padding-bottom: 12px;
            margin-bottom: 18px;
            display: flex;
            justify-content: space-between;
            align-items: flex-end;
            gap: 16px;
          }
          .brand { font-size: 11px; font-weight: 700; color: #475569; letter-spacing: 0.04em; }
          h1 { margin: 4px 0 0; font-size: 22px; color: #0f172a; line-height: 1.2; }
          .meta { color: #475569; margin: 6px 0 0; font-size: 12px; }
          h2 {
            font-size: 15px;
            color: #0f172a;
            margin: 22px 0 10px;
            padding-bottom: 4px;
            border-bottom: 1px solid #cbd5e1;
            page-break-after: avoid;
          }
          .kpi-grid {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 10px;
            margin-bottom: 18px;
          }
          .kpi {
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            padding: 10px 12px;
            background: #f8fafc;
          }
          .kpi span { display: block; font-size: 11px; color: #475569; }
          .kpi strong { display: block; font-size: 20px; color: #0f172a; margin-top: 2px; font-variant-numeric: tabular-nums; }
          .kpi.good strong { color: #15803d; }
          .kpi.bad strong { color: #b91c1c; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12px; }
          th, td { text-align: left; padding: 7px 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
          th { background: #f1f5f9; color: #334155; font-weight: 700; }
          td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
          .pill {
            display: inline-block;
            padding: 2px 8px;
            border-radius: 999px;
            font-weight: 700;
            font-size: 11px;
            font-variant-numeric: tabular-nums;
          }
          .pill.good { background: #dcfce7; color: #166534; }
          .pill.mid { background: #fef3c7; color: #92400e; }
          .pill.bad { background: #fee2e2; color: #991b1b; }
          .q-item {
            border: 1px solid #e2e8f0;
            border-left: 3px solid #dc2626;
            border-radius: 6px;
            padding: 10px 12px;
            margin-bottom: 10px;
            break-inside: avoid;
            page-break-inside: avoid;
          }
          .q-item.ok { border-left-color: #16a34a; }
          .q-head { display: flex; justify-content: space-between; gap: 10px; font-size: 11px; color: #64748b; margin-bottom: 4px; }
          .q-stem { font-weight: 600; color: #0f172a; margin-bottom: 6px; }
          .q-ans { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 12px; margin-top: 4px; }
          .q-ans > div { background: #f8fafc; border-radius: 4px; padding: 5px 8px; }
          .q-ans .wrong { background: #fef2f2; color: #991b1b; }
          .q-ans .right { background: #f0fdf4; color: #166534; }
          .q-exp { margin-top: 6px; padding-top: 6px; border-top: 1px dashed #e2e8f0; font-size: 11.5px; color: #334155; }
          .muted { color: #64748b; font-size: 11.5px; }
          .footer { margin-top: 24px; padding-top: 8px; border-top: 1px solid #e2e8f0; color: #64748b; font-size: 11px; text-align: center; }
          @media print {
            body { padding: 0; max-width: none; }
            .no-print { display: none !important; }
          }
        </style>
      </head>
      <body>
        <div class="toolbar no-print">
          <span style="font-weight:600;color:#334155;">Vista previa del reporte</span>
          <button type="button" onclick="window.print()">Imprimir / Guardar PDF</button>
        </div>
        ${bodyHtml}
      </body>
      </html>
    `;

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast.error('No se pudo abrir la ventana de impresión. Permite ventanas emergentes en tu navegador.');
      return;
    }
    printWindow.document.open();
    printWindow.document.write(htmlContent);
    printWindow.document.close();
    setTimeout(() => {
      try { printWindow.focus(); printWindow.print(); } catch { /* user can click print button */ }
    }, 250);
  };

  const pillClass = (pct) => (pct >= 70 ? 'good' : pct >= 50 ? 'mid' : 'bad');

  const renderQuestionCardHtml = (row, idx, isCorrect) => `
    <div class="q-item ${isCorrect ? 'ok' : ''}">
      <div class="q-head">
        <span><strong>#${idx + 1}</strong> · ${escapeHtml(row.quizTitle || '')}</span>
        <span>${safeFormatDate(row.attemptDate)}</span>
      </div>
      <div class="q-stem">${escapeHtml(row.question)}</div>
      <div class="q-ans">
        <div class="${isCorrect ? 'right' : 'wrong'}"><strong>Respondió:</strong> ${escapeHtml(row.selected_answer || 'Sin respuesta')}</div>
        <div class="right"><strong>Correcta:</strong> ${escapeHtml(row.correct_answer || 'No disponible')}</div>
      </div>
      ${row.explanation ? `<div class="q-exp"><strong>Justificación:</strong> ${escapeHtml(row.explanation)}</div>` : ''}
    </div>
  `;

  const generateQuizPDF = (student, quizStat) => {
    const rows = quizStat.attempts.flatMap((attempt) =>
      getAttemptQuestionRows(attempt).map((row) => ({
        ...row,
        quizTitle: quizStat.quizTitle,
        attemptDate: attempt.completed_at || attempt.created_date
      }))
    );
    const correctRows = rows.filter((r) => r.is_correct);
    const wrongRows = rows.filter((r) => !r.is_correct);
    const pct = rows.length > 0 ? Math.round((correctRows.length / rows.length) * 100) : 0;

    openPrintWindow(
      `Reporte - ${quizStat.quizTitle}`,
      `
      <div class="header">
        <div>
          <div class="brand">KOGNOCORE · REPORTE POR CUESTIONARIO</div>
          <h1>${escapeHtml(quizStat.quizTitle)}</h1>
          <p class="meta"><strong>Estudiante:</strong> ${escapeHtml(student.full_name || student.username || 'Sin nombre')} · <strong>Fecha:</strong> ${safeFormatDate(new Date())}</p>
        </div>
        <span class="pill ${pillClass(pct)}" style="font-size:15px;padding:6px 12px;">${pct}%</span>
      </div>
      <div class="kpi-grid">
        <div class="kpi"><span>Intentos</span><strong>${quizStat.attempts.length}</strong></div>
        <div class="kpi"><span>Respuestas</span><strong>${rows.length}</strong></div>
        <div class="kpi good"><span>Correctas</span><strong>${correctRows.length}</strong></div>
        <div class="kpi bad"><span>Incorrectas</span><strong>${wrongRows.length}</strong></div>
      </div>
      <h2>Preguntas incorrectas (${wrongRows.length})</h2>
      ${wrongRows.length === 0 ? '<p class="muted">No hay respuestas incorrectas registradas.</p>' : wrongRows.map((row, idx) => renderQuestionCardHtml(row, idx, false)).join('')}
      <h2>Preguntas correctas (${correctRows.length})</h2>
      ${correctRows.length === 0 ? '<p class="muted">No hay respuestas correctas registradas.</p>' : `
        <table>
          <thead><tr><th style="width:36px;">#</th><th>Pregunta</th><th>Respuesta</th><th class="num">Fecha</th></tr></thead>
          <tbody>
            ${correctRows.map((row, idx) => `
              <tr>
                <td class="num">${idx + 1}</td>
                <td>${escapeHtml(row.question)}</td>
                <td>${escapeHtml(row.selected_answer || row.correct_answer || '—')}</td>
                <td class="num">${safeFormatDate(row.attemptDate, 'dd/MM/yy')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `}
      <div class="footer">Generado por Kognocore · ${safeFormatDate(new Date())}</div>
    `
    );
  };

  const generatePerformancePDF = (student) => {
    const rows = student.attempts.flatMap((attempt) =>
      getAttemptQuestionRows(attempt).map((row) => ({
        ...row,
        quizTitle: getQuizTitle(attempt.quiz_id),
        attemptDate: attempt.completed_at || attempt.created_date
      }))
    );

    if (student.attempts.length === 0) {
      toast.info('Este estudiante no tiene intentos registrados');
      return;
    }

    const wrongRows = rows.filter((r) => !r.is_correct);
    const overallPct = student.totalQuestions > 0 ? Math.round((student.totalCorrect / student.totalQuestions) * 100) : 0;
    const subjectStats = getSubjectStats(student);
    const quizStats = getQuizStats(student);
    const displayName = student.full_name || student.username || 'Estudiante';

    openPrintWindow(
      `Rendimiento - ${displayName}`,
      `
      <div class="header">
        <div>
          <div class="brand">KOGNOCORE · REPORTE DE RENDIMIENTO</div>
          <h1>${escapeHtml(displayName)}</h1>
          <p class="meta">
            ${student.username ? `<strong>Usuario:</strong> ${escapeHtml(student.username)} · ` : ''}
            ${student.email && !isInternalStudentEmail(student.email) ? `<strong>Correo:</strong> ${escapeHtml(student.email)} · ` : ''}
            <strong>Generado:</strong> ${safeFormatDate(new Date())}
          </p>
        </div>
        <span class="pill ${pillClass(overallPct)}" style="font-size:16px;padding:6px 14px;">${overallPct}%</span>
      </div>

      <div class="kpi-grid">
        <div class="kpi"><span>Promedio general</span><strong>${overallPct}%</strong></div>
        <div class="kpi"><span>Intentos totales</span><strong>${student.totalQuizzes}</strong></div>
        <div class="kpi good"><span>Aciertos totales</span><strong>${student.totalCorrect}</strong></div>
        <div class="kpi bad"><span>Errores registrados</span><strong>${Math.max(0, student.totalQuestions - student.totalCorrect)}</strong></div>
      </div>

      <h2>Resumen por materia</h2>
      ${subjectStats.length === 0 ? '<p class="muted">Sin datos por materia.</p>' : `
        <table>
          <thead><tr><th>Materia</th><th class="num">Intentos</th><th class="num">Aciertos</th><th class="num">Promedio</th></tr></thead>
          <tbody>
            ${subjectStats.map(s => {
              const pct = Math.round(s.avgPercentage || 0);
              return `<tr><td><strong>${escapeHtml(s.subjectName)}</strong></td><td class="num">${s.attempts.length}</td><td class="num">${s.totalCorrect}/${s.totalQuestions}</td><td class="num"><span class="pill ${pillClass(pct)}">${pct}%</span></td></tr>`;
            }).join('')}
          </tbody>
        </table>
      `}

      <h2>Historial de cuestionarios</h2>
      <table>
        <thead><tr><th>Cuestionario</th><th class="num">Intentos</th><th class="num">Mejor</th><th class="num">Promedio</th></tr></thead>
        <tbody>
          ${quizStats.map(q => {
            const avg = Math.round(q.avgScore || 0);
            const best = Math.round(q.bestScore || 0);
            return `<tr><td>${escapeHtml(q.quizTitle)}</td><td class="num">${q.totalAttempts}</td><td class="num">${best}%</td><td class="num"><span class="pill ${pillClass(avg)}">${avg}%</span></td></tr>`;
          }).join('')}
        </tbody>
      </table>

      <h2>Preguntas incorrectas para repasar (${wrongRows.length})</h2>
      ${wrongRows.length === 0 ? '<p class="muted">No hay preguntas incorrectas registradas.</p>' : wrongRows.map((row, idx) => renderQuestionCardHtml(row, idx, false)).join('')}

      <div class="footer">Reporte generado por Kognocore · ${safeFormatDate(new Date())}</div>
    `
    );
  };

  // Calcular estadísticas por quiz para el estudiante seleccionado
  const getQuizStats = (student) => {
    const quizStats = {};
    student.attempts.forEach(attempt => {
      if (!quizStats[attempt.quiz_id]) {
        quizStats[attempt.quiz_id] = {
          quizId: attempt.quiz_id,
          quizTitle: getQuizTitle(attempt.quiz_id),
          subjectId: attempt.subject_id,
          attempts: [],
          bestScore: 0,
          avgScore: 0,
          totalAttempts: 0
        };
      }
      const percentage = attempt.total_questions > 0 ? (attempt.score / attempt.total_questions) * 100 : 0;
      quizStats[attempt.quiz_id].attempts.push(attempt);
      quizStats[attempt.quiz_id].bestScore = Math.max(quizStats[attempt.quiz_id].bestScore, percentage);
      quizStats[attempt.quiz_id].totalAttempts += 1;
    });

    // Calcular promedio por quiz
    Object.values(quizStats).forEach(stat => {
      const total = stat.attempts.reduce((sum, att) => {
        const percentage = att.total_questions > 0 ? (att.score / att.total_questions) * 100 : 0;
        return sum + percentage;
      }, 0);
      stat.avgScore = total / stat.attempts.length;
    });

    return Object.values(quizStats);
  };

  // Calcular estadísticas por tema
  const getSubjectStats = (student) => {
    const subjectStats = {};
    student.attempts.forEach(attempt => {
      const subjectId = attempt.subject_id || 'sin-materia';
      if (!subjectStats[subjectId]) {
        subjectStats[subjectId] = {
          subjectId,
          subjectName: getSubjectName(subjectId),
          totalCorrect: 0,
          totalQuestions: 0,
          attempts: []
        };
      }
      subjectStats[subjectId].totalCorrect += attempt.score;
      subjectStats[subjectId].totalQuestions += attempt.total_questions;
      subjectStats[subjectId].attempts.push(attempt);
    });

    return Object.values(subjectStats).map(stat => ({
      ...stat,
      avgPercentage: stat.totalQuestions > 0 ? (stat.totalCorrect / stat.totalQuestions) * 100 : 0
    }));
  };

  return (
    <AdminShell>
      <AdminPageHeader
        icon={TrendingUp}
        title="Progreso y respuestas"
        subtitle="Seguimiento de rendimiento, reportes en PDF, revisión de respuestas y reasignación de intentos."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="text-sm py-1 px-3">
              {attempts.filter(attempt => attempt.is_completed).length} completados
            </Badge>
            <Badge variant="outline" className="text-sm py-1 px-3">
              {attempts.filter(attempt => !attempt.is_completed).length} incompletos
            </Badge>
          </div>
        }
      />

        <Tabs value={currentTab} onValueChange={(val) => setSearchParams(prev => { const n = new URLSearchParams(prev); n.set('tab', val); return n; }, { replace: true })} className="mb-6">
          <TabsList className="h-auto flex-wrap">
            <TabsTrigger value="students">Estudiantes</TabsTrigger>
            <TabsTrigger value="review"><Eye className="w-4 h-4 mr-2" />Revisar respuestas</TabsTrigger>
          </TabsList>

          <TabsContent value="students">{/* Contenido de estudiantes */}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
              {/* Lista de estudiantes */}
              <div className="lg:col-span-1">
                <Card>
                  <CardHeader className="p-4 sm:p-6">
                    <CardTitle className="text-base sm:text-lg">Estudiantes ({students.length})</CardTitle>
                    <p className="text-sm text-muted-foreground">Ordenados por último ingreso o intento.</p>
                    <div className="relative mt-4">
                      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <Input
                        aria-label="Buscar estudiante en progreso"
                        placeholder="Buscar estudiante..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10"
                      />
                    </div>
                    {pendingStudentsCount > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowPendingStudents((value) => !value)}
                        className="mt-2 h-auto justify-start whitespace-normal px-2 py-1.5 text-left text-xs text-gray-600"
                      >
                        {showPendingStudents
                          ? `Ocultar ${pendingStudentsCount} sin uso registrado`
                          : `Mostrar ${pendingStudentsCount} sin uso registrado`}
                      </Button>
                    )}
                  </CardHeader>
                  <CardContent className="max-h-[400px] sm:max-h-[600px] overflow-y-auto space-y-2 p-3 sm:p-6">
                    {directoryLoading && <p role="status" className="p-4 text-sm">Cargando estudiantes y actividad…</p>}
                    {directoryError && <div role="alert" className="space-y-2 p-4"><p className="text-sm">No se pudo cargar el directorio completo.</p><Button variant="outline" onClick={() => queryClient.invalidateQueries()}>Reintentar</Button></div>}
                    {!directoryLoading && !directoryError && students.map((student) => {
                      const avgScore = student.totalQuestions > 0
                        ? Math.round((student.totalCorrect / student.totalQuestions) * 100)
                        : 0;

                      return (
                        <button
                          key={student.key}
                          aria-pressed={selectedStudent?.key === student.key}
                          onClick={() => setSelectedStudent(student)}
                          className={`w-full text-left p-4 rounded-lg border-2 transition-all disabled:cursor-not-allowed disabled:opacity-60 ${!student.hasUsed
                              ? 'border-gray-200 bg-gray-50'
                              : selectedStudent?.key === student.key
                              ? 'border-indigo-500 bg-indigo-50'
                              : 'border-gray-200 hover:border-gray-300'
                            }`}
                        >
                          <div className="font-semibold text-gray-900">
                            {student.username || 'Sin nombre'}
                          </div>
                          <div className="text-sm text-gray-500 mb-2">
                            {isInternalStudentEmail(student.email) ? student.full_name : student.email || student.full_name}
                          </div>
                          <p className="mb-2 text-sm text-muted-foreground">{student.lastActivity ? `Último uso: ${format(new Date(student.lastActivity), 'dd/MM/yy HH:mm')}` : student.activityLabel}</p>
                          <div className="flex items-center justify-between">
                            {!student.hasUsed ? (
                              <Badge variant="outline">Sin uso registrado</Badge>
                            ) : (
                              <>
                            <span className="text-xs text-gray-600">
                              {student.totalQuizzes} intentos
                            </span>
                            <Badge
                              className={
                                avgScore >= 70 ? 'bg-green-100 text-green-800' :
                                  avgScore >= 50 ? 'bg-yellow-100 text-yellow-800' :
                                    'bg-red-100 text-red-800'
                              }
                            >
                              {student.totalQuestions > 0 ? `${avgScore}%` : 'Sin respuestas'}
                            </Badge>
                              </>
                            )}
                          </div>
                        </button>
                      );
                    })}
                    {!directoryLoading && !directoryError && students.length === 0 && (
                      <div className="text-center py-8 text-gray-500">
                        No se encontraron estudiantes
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Detalles del estudiante */}
              <div className="lg:col-span-2">
                {selectedStudent ? (
                  <div className="space-y-6">
                    {/* Resumen */}
                    <Card>
                      <CardHeader className="flex flex-row items-start justify-between">
                        <div>
                          <CardTitle>
                            {selectedStudent.username || 'Sin nombre'}
                          </CardTitle>
                          <p className="text-sm text-gray-500">{selectedStudent.email || selectedStudent.learner_id || 'Sin email'}</p>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            onClick={() => generatePerformancePDF(selectedStudent)}
                            className="text-red-600 border-red-200 hover:bg-red-50"
                          >
                            <FileDown className="w-4 h-4 mr-2" />
                            PDF Rendimiento
                          </Button>
                          <Button
                            onClick={() => setShowProgressModal(true)}
                            className="bg-indigo-600 hover:bg-indigo-700"
                          >
                            <TrendingUp className="w-4 h-4 mr-2" />
                            Ver análisis
                          </Button>
                        </div>
                      </CardHeader>
                      <CardContent className="p-4 sm:p-6">
                        <div className="grid grid-cols-3 gap-2 sm:gap-4">
                          <div className="text-center">
                            <div className="text-xl sm:text-3xl font-bold text-indigo-600">
                              {selectedStudent.totalQuizzes}
                            </div>
                            <div className="text-xs sm:text-sm text-gray-500">Intentos</div>
                          </div>
                          <div className="text-center">
                            <div className="text-xl sm:text-3xl font-bold text-green-600">
                              {selectedStudent.totalCorrect}
                            </div>
                            <div className="text-xs sm:text-sm text-gray-500">Correctas</div>
                          </div>
                          <div className="text-center">
                            <div className="text-xl sm:text-3xl font-bold text-gray-900">
                              {selectedStudent.totalQuestions > 0
                                ? Math.round((selectedStudent.totalCorrect / selectedStudent.totalQuestions) * 100)
                                : 0}%
                            </div>
                            <div className="text-xs sm:text-sm text-gray-500">Promedio</div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>

                    {/* Progreso por Tema */}
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-lg">Progreso por Tema</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-3">
                          {getSubjectStats(selectedStudent).map((subjectStat) => (
                            <div key={subjectStat.subjectId} className="border rounded-lg p-4">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                                <h4 className="font-semibold text-gray-900 text-sm sm:text-base">{subjectStat.subjectName}</h4>
                                <Badge className={
                                  subjectStat.avgPercentage >= 70 ? 'bg-green-100 text-green-800' :
                                    subjectStat.avgPercentage >= 50 ? 'bg-yellow-100 text-yellow-800' :
                                      'bg-red-100 text-red-800'
                                }>
                                  {Math.round(subjectStat.avgPercentage)}%
                                </Badge>
                              </div>
                              <div className="text-sm text-gray-600">
                                {subjectStat.totalCorrect}/{subjectStat.totalQuestions} correctas • {subjectStat.attempts.length} intentos
                              </div>
                              <div className="mt-2 h-2 bg-gray-200 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-indigo-600 transition-all"
                                  style={{ width: `${subjectStat.avgPercentage}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>

                    {/* Progreso por Quiz */}
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-lg">Progreso por Cuestionario</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-3">
                          {getQuizStats(selectedStudent).map((quizStat) => (
                            <div key={quizStat.quizId} className="border rounded-lg p-4">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                                <h4 className="font-medium text-gray-900 text-sm sm:text-base">{quizStat.quizTitle}</h4>
                                <div className="flex gap-2 flex-wrap">
                                  <Badge variant="outline" className="text-xs">
                                    Mejor: {Math.round(quizStat.bestScore)}%
                                  </Badge>
                                  <Badge className={`text-xs ${quizStat.avgScore >= 70 ? 'bg-green-100 text-green-800' :
                                      quizStat.avgScore >= 50 ? 'bg-yellow-100 text-yellow-800' :
                                        'bg-red-100 text-red-800'
                                    }`}>
                                    Prom: {Math.round(quizStat.avgScore)}%
                                  </Badge>
                                </div>
                              </div>
                              <div className="flex items-center justify-between">
                                <div className="text-xs text-gray-500">
                                  {quizStat.totalAttempts} {quizStat.totalAttempts === 1 ? 'intento' : 'intentos'}
                                </div>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => generateQuizPDF(selectedStudent, quizStat)}
                                  className="h-7 text-xs text-indigo-600 hover:bg-indigo-50"
                                >
                                  <FileDown className="w-3 h-3 mr-1" />
                                  PDF
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>

                    {/* Historial de intentos */}
                    <Card>
                      <CardHeader className="flex flex-row items-center justify-between">
                        <CardTitle className="text-lg">Historial de Intentos ({selectedStudent.attempts.length})</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-3 max-h-[500px] sm:max-h-[600px] overflow-y-auto p-3 sm:p-6">
                        {[true, false].map((completed) => {
                          const groupedAttempts = selectedStudent.attempts
                            .filter(attempt => Boolean(attempt.is_completed) === completed)
                            .sort((a, b) => attemptActivityTimestamp(b) - attemptActivityTimestamp(a));
                          return (
                            <section key={String(completed)} className="space-y-3">
                              <h3 className="font-semibold text-slate-800">
                                {completed ? 'Completados' : 'Incompletos'} ({groupedAttempts.length})
                              </h3>
                              {groupedAttempts.length === 0 && <p className="text-sm text-slate-500">Sin intentos en este grupo.</p>}
                              {groupedAttempts.map((attempt) => {
                          const percentage = Math.round(attempt.total_questions > 0 ? (attempt.score / attempt.total_questions) * 100 : 0);
                          const isPartial = !attempt.is_completed;
                          const isExpanded = expandedAttempts[attempt.id];
                          const quizTitle = getQuizTitle(attempt.quiz_id);

                          return (
                            <div key={attempt.id} className="border rounded-xl overflow-hidden hover:shadow-md transition-shadow">
                              {/* Header - Always visible */}
                              <div className="p-4 bg-white">
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap mb-1">
                                      <h4 className="font-semibold text-gray-900 text-sm truncate max-w-[200px]" title={quizTitle}>
                                        {quizTitle}
                                      </h4>
                                      {isPartial && (
                                        <Badge variant="outline" className="text-xs text-orange-600 border-orange-300">
                                          Incompleto
                                        </Badge>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-3 text-xs text-gray-500">
                                      <span className="flex items-center gap-1">
                                        <Calendar className="w-3 h-3" />
                                        {activityTimestamp(attempt.completed_at || attempt.created_date) ? format(new Date(attempt.completed_at || attempt.created_date), 'dd/MM/yy HH:mm') : 'Fecha no disponible'}
                                      </span>
                                      {attempt.wrong_questions?.length > 0 && (
                                        <span className="text-red-500">
                                          {attempt.wrong_questions.length} errores
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <Badge className={`text-xs ${percentage >= 70 ? 'bg-green-100 text-green-800' :
                                        percentage >= 50 ? 'bg-yellow-100 text-yellow-800' :
                                          'bg-red-100 text-red-800'
                                      }`}>
                                      {attempt.score}/{attempt.total_questions} ({percentage}%)
                                    </Badge>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setSelectedAttempt({ attempt, quizTitle })}
                                      aria-label={`Ver intento de ${quizTitle}`}
                                      title="Ver detalle del intento"
                                      className="h-8 w-8 p-0 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                                    >
                                      <Eye className="w-4 h-4" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => {
                                        setReassignTarget({ attempt, quizTitle, currentStudent: student });
                                        setReassignStudentKey('');
                                      }}
                                      aria-label={`Reasignar intento de ${quizTitle} a otro estudiante`}
                                      title="Reasignar a otro estudiante"
                                      className="h-8 w-8 p-0 text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50"
                                    >
                                      <ArrowRightLeft className="w-4 h-4" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => { if (window.confirm('¿Eliminar este intento? Se quitará del historial y del progreso del estudiante.')) deleteAttemptMutation.mutate(attempt.id); }}
                                      aria-label={`Eliminar intento de ${quizTitle}`}
                                      className="h-8 w-8 p-0 text-red-500 hover:text-red-600 hover:bg-red-50"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </Button>
                                    {attempt.wrong_questions?.length > 0 && (
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => toggleAttemptExpand(attempt.id)}
                                        aria-label={isExpanded ? 'Ocultar preguntas incorrectas' : 'Mostrar preguntas incorrectas'}
                                        aria-expanded={Boolean(isExpanded)}
                                        className="h-8 w-8 p-0"
                                      >
                                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                      </Button>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Expanded wrong questions */}
                              {isExpanded && attempt.wrong_questions?.length > 0 && (
                                <div className="border-t bg-gray-50 p-4">
                                  <div className="flex items-center gap-2 text-sm font-medium text-red-600 mb-3">
                                    <AlertCircle className="w-4 h-4" />
                                    Preguntas incorrectas
                                  </div>
                                  <div className="space-y-3">
                                    {attempt.wrong_questions.slice(0, 5).map((wq, idx) => (
                                      <div key={idx} className="bg-white rounded-lg p-3 border text-sm">
                                        <p className="font-medium text-gray-900 mb-2">
                                          <MathText text={wq.question} />
                                        </p>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                          <div className="flex items-start gap-2 text-red-700 bg-red-50 rounded p-2">
                                            <span className="shrink-0">❌</span>
                                            <MathText text={wq.selected_answer} />
                                          </div>
                                          <div className="flex items-start gap-2 text-green-700 bg-green-50 rounded p-2">
                                            <span className="shrink-0">✓</span>
                                            <MathText text={wq.correct_answer} />
                                          </div>
                                        </div>
                                      </div>
                                    ))}
                                    {attempt.wrong_questions.length > 5 && (
                                      <Button
                                        variant="link"
                                        onClick={() => setSelectedAttempt({ attempt, quizTitle })}
                                        className="text-blue-600 p-0 h-auto"
                                      >
                                        Ver todas las {attempt.wrong_questions.length} preguntas incorrectas →
                                      </Button>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                              })}
                            </section>
                          );
                        })}

                        {selectedStudent.attempts.length === 0 && (
                          <div className="text-center py-8 text-gray-500">
                            Este estudiante no tiene intentos registrados
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                ) : (
                  <Card className="h-full">
                    <CardContent className="flex items-center justify-center h-full min-h-[400px]">
                      <div className="text-center text-gray-500">
                        <TrendingUp className="w-16 h-16 mx-auto mb-4 text-gray-400" />
                        <p>Selecciona un estudiante para ver sus detalles</p>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>

            {/* Attempt Detail Modal */}
            <AttemptDetailModal
              attempt={selectedAttempt?.attempt}
              quizTitle={selectedAttempt?.quizTitle}
              open={!!selectedAttempt}
              onClose={() => setSelectedAttempt(null)}
              onDelete={(id) => deleteAttemptMutation.mutate(id)}
              onOpenQuizReview={setReviewQuizAttempt}
            />

            {/* Student Progress Modal */}
            <StudentProgressModal
              open={showProgressModal}
              onClose={() => setShowProgressModal(false)}
              student={selectedStudent}
              subjects={subjects}
              quizzes={quizzes}
            />
          </TabsContent>

          <TabsContent value="review">
            <AnswerReviewPanel
              students={allStudents}
              quizzes={quizzes}
              subjects={subjects}
              getRows={getAttemptQuestionRows}
              onOpenAttempt={setSelectedAttempt}
              onOpenQuizReview={setReviewQuizAttempt}
              onApprove={(row, reason) => approveAnswerMutation.mutateAsync({ row, reason })}
              saving={approveAnswerMutation.isPending}
              loading={attemptsLoading || quizzesLoading || subjectsLoading || usersLoading}
              error={attemptsError || quizzesError || subjectsError || usersError}
            />
            <AttemptDetailModal
              attempt={selectedAttempt?.attempt}
              quizTitle={selectedAttempt?.quizTitle}
              open={!!selectedAttempt}
              onClose={() => setSelectedAttempt(null)}
              onDelete={(id) => deleteAttemptMutation.mutate(id)}
              onOpenQuizReview={setReviewQuizAttempt}
            />
          </TabsContent>

        </Tabs>

        {/* Full-screen Interactive Attempt Quiz Reviewer */}
        {reviewQuizAttempt && (
          <AttemptQuizReviewer
            attempt={reviewQuizAttempt.attempt}
            quizTitle={reviewQuizAttempt.quizTitle}
            initialIndex={reviewQuizAttempt.initialIndex ?? 0}
            quizzes={quizzes}
            isAdmin={true}
            onClose={() => setReviewQuizAttempt(null)}
            onApprove={(row, reason) => approveAnswerMutation.mutateAsync({ row, reason })}
          />
        )}

        {/* Reassign attempt to another student */}
        <Dialog open={Boolean(reassignTarget)} onOpenChange={(open) => { if (!open) { setReassignTarget(null); setReassignStudentKey(''); } }}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Reasignar intento</DialogTitle>
              <DialogDescription>
                Mueve este intento al estudiante correcto. Su calificación, respuestas y fecha original se conservan intactas.
              </DialogDescription>
            </DialogHeader>
            {reassignTarget && (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
                  <p className="font-semibold text-slate-900">{reassignTarget.quizTitle}</p>
                  <p className="mt-1 text-slate-600">
                    Actual: <strong>{reassignTarget.currentStudent?.full_name || reassignTarget.currentStudent?.username || 'Estudiante'}</strong>
                    {' · '}
                    {reassignTarget.attempt.score}/{reassignTarget.attempt.total_questions}
                  </p>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="reassign-student-select" className="block text-sm font-medium text-slate-700">
                    Mover al estudiante
                  </label>
                  <select
                    id="reassign-student-select"
                    value={reassignStudentKey}
                    onChange={(e) => setReassignStudentKey(e.target.value)}
                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <option value="">Selecciona un estudiante…</option>
                    {[...allStudents]
                      .filter(s => (s.key || s.id) !== (reassignTarget.currentStudent?.key || reassignTarget.currentStudent?.id))
                      .sort((a, b) => String(a.full_name || a.username || '').localeCompare(String(b.full_name || b.username || ''), 'es', { sensitivity: 'base' }))
                      .map(s => {
                        const key = s.key || s.id;
                        const label = s.full_name && s.username && s.full_name !== s.username
                          ? `${s.full_name} (${s.username})`
                          : (s.full_name || s.username || s.email || 'Estudiante');
                        return <option key={key} value={key}>{label}</option>;
                      })}
                  </select>
                </div>
              </div>
            )}
            <DialogFooter className="gap-2 sm:gap-0">
              <Button variant="outline" onClick={() => { setReassignTarget(null); setReassignStudentKey(''); }}>
                Cancelar
              </Button>
              <Button
                disabled={!reassignStudentKey || reassignAttemptMutation.isPending}
                onClick={() => {
                  const target = allStudents.find(s => (s.key || s.id) === reassignStudentKey);
                  if (target && reassignTarget?.attempt?.id) {
                    reassignAttemptMutation.mutate({ id: reassignTarget.attempt.id, student: target });
                  }
                }}
              >
                {reassignAttemptMutation.isPending ? 'Moviendo…' : 'Mover intento'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
    </AdminShell>
  );
}
