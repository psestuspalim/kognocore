const DAY_MS = 24 * 60 * 60 * 1000;
export const RECENT_ACTIVITY_DAYS = 30;

export function activityTimestamp(value) {
  if (value === null || value === undefined || value === '') return 0;
  const timestamp = typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : 0;
}

export function attemptActivityTimestamp(attempt) {
  // updated_date can be changed by an administrator correcting an answer.
  return Math.max(...[attempt.completed_at, attempt.last_activity_at, attempt.started_at, attempt.created_date, attempt.created_at].map(activityTimestamp));
}

export function getStudentActivity(student, attempts = student.attempts || [], now = Date.now()) {
  const lastSignIn = activityTimestamp(student.last_sign_in_at);
  const lastActivity = Math.max(lastSignIn, ...attempts.map(attemptActivityTimestamp), 0);
  const hasUsed = lastSignIn > 0 || attempts.length > 0;
  const isRecent = hasUsed && lastActivity > 0 && lastActivity <= now && now - lastActivity <= RECENT_ACTIVITY_DAYS * DAY_MS;
  return {
    hasUsed, lastActivity, lastSignIn, isRecent,
    activityStatus: !hasUsed ? 'unused' : isRecent ? 'recent' : 'inactive',
    activityLabel: !hasUsed ? 'Sin uso registrado' : isRecent ? 'Actividad reciente' : 'Sin actividad reciente',
  };
}

export function compareStudentActivity(left, right) {
  return (right.lastActivity || 0) - (left.lastActivity || 0)
    || Number(right.hasUsed) - Number(left.hasUsed)
    || String(left.full_name || left.username || '').localeCompare(String(right.full_name || right.username || ''), 'es', { numeric: true, sensitivity: 'base' })
    || String(left.key || left.id || '').localeCompare(String(right.key || right.id || ''));
}

function identityAliases(record, includeId = false) {
  const email = String(record.email || record.user_email || '').trim().toLowerCase();
  return [record.learner_id && `lid:${record.learner_id}`, email && `email:${email}`, includeId && record.id && `user:${record.id}`].filter(Boolean);
}

export function buildStudentDirectory(users = [], enrollments = [], attempts = [], now = Date.now()) {
  const aliases = new Map();
  const records = new Set();
  const excluded = new Set(users.filter(user => user.role === 'admin' || user.is_admin).flatMap(user => identityAliases(user, true)));

  function resolve(record, source) {
    const keys = identityAliases(record, source === 'user');
    if (!keys.length || keys.some(key => excluded.has(key))) return null;
    const matches = [...new Set(keys.map(key => aliases.get(key)).filter(Boolean))]
      .sort((left, right) => Number(Boolean(right.managed_student)) - Number(Boolean(left.managed_student)) || Number(Boolean(right.hasAccount)) - Number(Boolean(left.hasAccount)));
    let student = matches[0];
    if (!student) {
      student = { key: keys[0], id: source === 'user' ? record.id : `${source}:${keys[0]}`, hasAccount: source === 'user', username: 'Estudiante', full_name: 'Estudiante', role: 'user', attempts: [], enrollments: [], course_ids: [], course_names: [] };
      records.add(student);
    }
    // An older record may only have email, while newer records have a learner ID.
    for (const duplicate of matches.slice(1)) {
      student.attempts.push(...duplicate.attempts);
      student.enrollments.push(...duplicate.enrollments);
      if (!student.managed_student) {
        student.course_ids.push(...duplicate.course_ids);
        student.course_names.push(...duplicate.course_names);
      }
      for (const [alias, value] of aliases) if (value === duplicate) aliases.set(alias, student);
      records.delete(duplicate);
    }
    if (source === 'user') Object.assign(student, record, { key: student.key, hasAccount: true, attempts: student.attempts, enrollments: student.enrollments, course_ids: [...(Array.isArray(record.course_ids) ? record.course_ids : [])] });
    student.learner_id ||= record.learner_id || null;
    student.email ||= record.email || record.user_email || null;
    if ((!student.username || student.username === 'Estudiante') && record.username) student.username = record.username;
    if ((!student.full_name || student.full_name === 'Estudiante') && (record.full_name || record.username)) student.full_name = record.full_name || record.username;
    keys.forEach(key => aliases.set(key, student));
    return student;
  }

  users.forEach(user => resolve(user, 'user'));
  enrollments.forEach(enrollment => {
    const student = resolve(enrollment, 'enrollment');
    if (!student) return;
    student.enrollments.push(enrollment);
    if (enrollment.status !== 'rejected' && enrollment.status !== 'pending') {
      // Account assignments are authoritative; old enrollments must not re-grant removed courses.
      if (!student.managed_student && enrollment.course_id) student.course_ids.push(enrollment.course_id);
      if (enrollment.course_name && (!student.managed_student || student.course_ids.includes(enrollment.course_id))) student.course_names.push(enrollment.course_name);
    }
  });
  attempts.forEach(attempt => {
    const student = resolve(attempt, 'attempt');
    if (student) student.attempts.push(attempt);
  });

  return [...records].map(student => {
    const uniqueAttempts = [...new Map(student.attempts.map((attempt, index) => [attempt.id || index, attempt])).values()]
      .sort((a, b) => attemptActivityTimestamp(b) - attemptActivityTimestamp(a));
    return {
      ...student,
      course_ids: [...new Set(student.course_ids || [])],
      course_names: [...new Set(student.course_names || [])],
      attempts: uniqueAttempts,
      totalQuizzes: uniqueAttempts.length,
      totalCorrect: uniqueAttempts.reduce((total, attempt) => total + (Number(attempt.score) || 0), 0),
      totalQuestions: uniqueAttempts.reduce((total, attempt) => total + (Number(attempt.total_questions) || 0), 0),
      ...getStudentActivity(student, uniqueAttempts, now),
    };
  }).sort(compareStudentActivity);
}

export function isInternalStudentEmail(email) {
  return /@(?:students\.)?kognocore\.local$/i.test(email || '');
}
