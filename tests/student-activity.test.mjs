import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStudentDirectory, getStudentActivity, activityTimestamp, attemptActivityTimestamp } from '../src/lib/student-activity.js';

const now = Date.parse('2026-11-29T18:00:00Z');

test('enabled accounts and course assignments do not imply student activity', () => {
  const [student] = buildStudentDirectory([{ id: 'unused', learner_id: 'user_unused', is_active: true, managed_student: true, created_date: '2026-11-29T12:00:00Z', course_ids: ['course'] }], [{ learner_id: 'user_unused', course_id: 'course', created_date: '2026-11-29T13:00:00Z' }], [], now);
  assert.equal(student.hasUsed, false);
  assert.equal(student.isRecent, false);
  assert.equal(student.activityStatus, 'unused');
  assert.equal(student.lastActivity, 0);
  assert.equal(student.is_active, true);
  assert.deepEqual(student.course_ids, ['course']);
});

test('recent sign-ins appear before older attempts, and unused accounts always come last', () => {
  const users = [
    { id: 'unused', full_name: 'A', created_date: '2026-11-29T15:00:00Z' },
    { id: 'attempt', learner_id: 'attempt', full_name: 'B' },
    { id: 'login', learner_id: 'login', full_name: 'Z', last_sign_in_at: '2026-11-29T12:00:00Z' },
    { id: 'old', full_name: 'C', last_sign_in_at: '2026-09-01T12:00:00Z' },
  ];
  const students = buildStudentDirectory(users, [], [{ id: 'a1', learner_id: 'attempt', created_date: '2026-11-28T12:00:00Z' }], now);
  assert.deepEqual(students.map(student => student.id), ['login', 'attempt', 'old', 'unused']);
  assert.equal(students[0].isRecent, true);
  assert.equal(students[2].hasUsed, true);
  assert.equal(students[2].isRecent, false);
});

test('identity aliases merge email-only history with current learner records without mutating inputs', () => {
  const users = [{ id: 'account', learner_id: 'user_account', email: 'ALUMNO@example.com', course_ids: ['one'], full_name: 'Ana' }];
  const source = structuredClone(users);
  const students = buildStudentDirectory(users, [{ user_email: 'alumno@example.com', course_id: 'two', course_name: 'Curso 2' }], [
    { id: 'first', user_email: 'alumno@example.com', score: 2, total_questions: 3, created_date: '2026-11-28T12:00:00Z' },
    { id: 'second', learner_id: 'user_account', score: '1', total_questions: '2', created_date: '2026-11-29T12:00:00Z' }
  ], now);
  assert.equal(students.length, 1);
  assert.deepEqual(students[0].course_ids, ['one', 'two']);
  assert.equal(students[0].totalCorrect, 3);
  assert.equal(students[0].totalQuestions, 5);
  assert.deepEqual(students[0].attempts.map(attempt => attempt.id), ['second', 'first']);
  assert.deepEqual(users, source);
});

test('invalid dates and administrative edits cannot create recent learner activity', () => {
  assert.equal(activityTimestamp('not a date'), 0);
  assert.equal(activityTimestamp(null), 0);
  assert.equal(getStudentActivity({ last_sign_in_at: 'invalid' }, [], now).hasUsed, false);
  const attempt = { created_date: '2026-09-01T12:00:00Z', updated_date: '2026-11-29T17:00:00Z' };
  assert.equal(attemptActivityTimestamp(attempt), Date.parse(attempt.created_date));
  const activity = getStudentActivity({}, [attempt], now);
  assert.equal(activity.hasUsed, true);
  assert.equal(activity.isRecent, false);
  assert.equal(getStudentActivity({ last_sign_in_at: '2027-01-01' }, [], now).isRecent, false);
});

test('suspension does not erase real use, admins are excluded, repeated attempts are counted once', () => {
  const students = buildStudentDirectory([
    { id: 'admin', email: 'admin@example.com', role: 'admin' },
    { id: 'student', learner_id: 'student', is_active: false, managed_student: true },
  ], [], [
    { id: 'admin-attempt', user_email: 'admin@example.com', created_date: '2026-11-29T17:00:00Z' },
    { id: 'saved', learner_id: 'student', created_date: '2026-11-28T12:00:00Z' },
    { id: 'saved', learner_id: 'student', created_date: '2026-11-28T12:00:00Z' },
  ], now);
  assert.equal(students.length, 1);
  assert.equal(students[0].is_active, false);
  assert.equal(students[0].hasUsed, true);
  assert.equal(students[0].totalQuizzes, 1);
});

test('a record joining legacy learner identity to an account preserves account access and metadata', () => {
  const [student] = buildStudentDirectory([
    { id: 'account', email: 'ana@example.com', managed_student: true, is_active: false, full_name: 'Ana García', last_sign_in_at: '2026-11-29T12:00:00Z', course_ids: ['current'] },
  ], [{ learner_id: 'legacy', username: 'Alias anterior', course_id: 'legacy-course' }], [
    { id: 'bridge', learner_id: 'legacy', user_email: 'ANA@example.com', created_date: '2026-11-28T12:00:00Z' },
  ], now);
  assert.equal(student.id, 'account');
  assert.equal(student.managed_student, true);
  assert.equal(student.is_active, false);
  assert.equal(student.full_name, 'Ana García');
  assert.equal(student.lastSignIn, Date.parse('2026-11-29T12:00:00Z'));
  assert.deepEqual(student.course_ids, ['current']);
  assert.equal(student.enrollments.length, 1);
  assert.equal(student.totalQuizzes, 1);
});

test('editing a managed account cannot reassign a course removed from current permissions', () => {
  const [student] = buildStudentDirectory([{ id: 'account', learner_id: 'account', managed_student: true, course_ids: ['allowed'] }], [
    { learner_id: 'account', course_id: 'removed', course_name: 'Curso retirado', status: 'approved' },
    { learner_id: 'account', course_id: 'allowed', course_name: 'Curso actual', status: 'approved' },
  ]);
  assert.deepEqual(student.course_ids, ['allowed']);
  assert.deepEqual(student.course_names, ['Curso actual']);
  assert.equal(student.enrollments.length, 2);
});
