import { buildStudentDirectory, attemptActivityTimestamp, activityTimestamp } from './student-activity.js';

const HOUR_MS = 60 * 60 * 1000;
export const RECENT_WINDOW_HOURS = 72;

/** Percentage (0-100) obtained in an attempt, or null when it cannot be computed. */
export function attemptPercentage(attempt) {
  const total = Number(attempt?.total_questions) || 0;
  const score = Number(attempt?.score);
  if (!total || !Number.isFinite(score)) return null;
  return Math.round((Math.max(0, Math.min(score, total)) / total) * 100);
}

function attemptStatus(attempt) {
  if (attempt.is_completed) return 'completed';
  const answered = Number(attempt.answered_questions) || (Array.isArray(attempt.answer_log) ? attempt.answer_log.length : 0);
  return answered > 0 ? 'in_progress' : 'started';
}

function displayName(student) {
  return student.full_name || student.username || student.email || 'Estudiante';
}

/**
 * Builds the activity of the last `hours` hours from users, enrollments and attempts.
 * Pure function: no dates are read except through `now`.
 */
export function buildRecentActivity({ users = [], enrollments = [], attempts = [], quizzes = [], subjects = [], courses = [], folders = [], now = Date.now(), hours = RECENT_WINDOW_HOURS } = {}) {
  const since = now - hours * HOUR_MS;
  const inWindow = (ts) => ts > 0 && ts >= since && ts <= now;
  const quizById = new Map(quizzes.map(q => [String(q.id), q]));
  const subjectById = new Map(subjects.map(s => [String(s.id), s]));
  const courseById = new Map(courses.map(c => [String(c.id), c]));
  const folderById = new Map(folders.map(f => [String(f.id), f]));

  const resolveSubject = (attempt, quiz) => {
    const subjectId = attempt.subject_id || quiz?.subject_id || attempt.quiz_snapshot?.subject_id || null;
    const subject = subjectId ? subjectById.get(String(subjectId)) : null;
    if (subject) return { id: String(subject.id), name: subject.name, color: subject.color || null };
    const folderId = quiz?.folder_id || attempt.quiz_snapshot?.folder_id;
    const folder = folderId ? folderById.get(String(folderId)) : null;
    if (folder) return { id: `folder:${folder.id}`, name: folder.name, color: folder.color || null };
    return { id: 'none', name: 'Sin materia', color: null };
  };

  const directory = buildStudentDirectory(users, enrollments, attempts, now);
  const students = [];
  const events = [];

  for (const student of directory) {
    const signIn = activityTimestamp(student.last_sign_in_at);
    const recentAttempts = (student.attempts || []).filter(a => inWindow(attemptActivityTimestamp(a)));
    const signedInRecently = inWindow(signIn);
    if (!signedInRecently && recentAttempts.length === 0) continue;

    const name = displayName(student);
    const rows = recentAttempts.map(attempt => {
      const quiz = quizById.get(String(attempt.quiz_id));
      const subject = resolveSubject(attempt, quiz);
      const courseId = attempt.course_id || quiz?.course_id || null;
      return {
        id: attempt.id,
        attempt,
        quizId: attempt.quiz_id || null,
        quizTitle: quiz?.title || attempt.quiz_title || attempt.quiz_snapshot?.title || 'Quiz sin título',
        subject,
        courseName: courseId ? courseById.get(String(courseId))?.name || null : null,
        score: Number(attempt.score) || 0,
        total: Number(attempt.total_questions) || 0,
        answered: Number(attempt.answered_questions) || (Array.isArray(attempt.answer_log) ? attempt.answer_log.length : 0),
        percentage: attemptPercentage(attempt),
        status: attemptStatus(attempt),
        timestamp: attemptActivityTimestamp(attempt),
      };
    }).sort((a, b) => b.timestamp - a.timestamp);

    const completed = rows.filter(r => r.status === 'completed' && r.percentage !== null);
    const average = completed.length ? Math.round(completed.reduce((t, r) => t + r.percentage, 0) / completed.length) : null;
    const subjectMap = new Map();
    rows.forEach(r => subjectMap.set(r.subject.id, r.subject));
    const lastActivity = Math.max(signedInRecently ? signIn : 0, ...rows.map(r => r.timestamp), 0);

    students.push({
      key: student.key || student.id,
      id: student.id,
      name,
      email: student.email || null,
      username: student.username || null,
      courseNames: student.course_names || [],
      signIn: signedInRecently ? signIn : 0,
      lastActivity,
      isActiveNow: now - lastActivity <= HOUR_MS,
      attempts: rows,
      completedCount: completed.length,
      inProgressCount: rows.filter(r => r.status !== 'completed').length,
      average,
      subjects: [...subjectMap.values()],
    });

    if (signedInRecently) events.push({ type: 'sign_in', timestamp: signIn, studentKey: student.key || student.id, studentName: name });
    rows.forEach(r => events.push({ type: r.status === 'completed' ? 'completed' : 'attempt', timestamp: r.timestamp, studentKey: student.key || student.id, studentName: name, row: r }));
  }

  students.sort((a, b) => b.lastActivity - a.lastActivity || a.name.localeCompare(b.name, 'es'));
  events.sort((a, b) => b.timestamp - a.timestamp);

  // Aggregate by subject and by quiz.
  const bySubject = new Map();
  const byQuiz = new Map();
  for (const s of students) {
    for (const r of s.attempts) {
      const sub = bySubject.get(r.subject.id) || { ...r.subject, attempts: 0, students: new Set(), percentages: [] };
      sub.attempts += 1;
      sub.students.add(s.key);
      if (r.status === 'completed' && r.percentage !== null) sub.percentages.push(r.percentage);
      bySubject.set(r.subject.id, sub);

      const qKey = String(r.quizId || r.quizTitle);
      const q = byQuiz.get(qKey) || { quizId: r.quizId, title: r.quizTitle, subject: r.subject, attempts: 0, students: new Set(), percentages: [] };
      q.attempts += 1;
      q.students.add(s.key);
      if (r.status === 'completed' && r.percentage !== null) q.percentages.push(r.percentage);
      byQuiz.set(qKey, q);
    }
  }
  const finish = (item) => {
    const { students: set, percentages, ...rest } = item;
    return {
      ...rest,
      studentCount: set.size,
      completedCount: percentages.length,
      average: percentages.length ? Math.round(percentages.reduce((t, p) => t + p, 0) / percentages.length) : null,
      best: percentages.length ? Math.max(...percentages) : null,
      worst: percentages.length ? Math.min(...percentages) : null,
    };
  };
  const subjectsSummary = [...bySubject.values()].map(finish).sort((a, b) => b.attempts - a.attempts || a.name.localeCompare(b.name, 'es'));
  const quizzesSummary = [...byQuiz.values()].map(finish).sort((a, b) => b.attempts - a.attempts || a.title.localeCompare(b.title, 'es'));

  const allCompleted = students.flatMap(s => s.attempts.filter(r => r.status === 'completed' && r.percentage !== null));
  const totals = {
    activeStudents: students.length,
    signIns: students.filter(s => s.signIn > 0).length,
    attempts: students.reduce((t, s) => t + s.attempts.length, 0),
    completed: allCompleted.length,
    average: allCompleted.length ? Math.round(allCompleted.reduce((t, r) => t + r.percentage, 0) / allCompleted.length) : null,
    subjects: subjectsSummary.filter(s => s.id !== 'none').length,
  };

  return { since, now, hours, students, events, subjects: subjectsSummary, quizzes: quizzesSummary, totals };
}
