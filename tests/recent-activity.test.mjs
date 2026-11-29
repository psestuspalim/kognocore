import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRecentActivity, attemptPercentage } from '../src/lib/recent-activity.js';

const now = Date.parse('2026-11-29T18:00:00Z');
const hoursAgo = (h) => new Date(now - h * 3600 * 1000).toISOString();

const subjects = [{ id: 'subj_fisio', name: 'Fisiología' }, { id: 'subj_ana', name: 'Anatomía' }];
const quizzes = [
  { id: 'q1', title: 'Gastro', subject_id: 'subj_fisio' },
  { id: 'q2', title: 'Dorso', subject_id: 'subj_ana' },
];

test('only activity inside the 72-hour window is included and admins are excluded', () => {
  const users = [
    { id: 'admin', role: 'admin', email: 'a@x.com', last_sign_in_at: hoursAgo(1) },
    { id: 'u1', learner_id: 'l1', full_name: 'Ana', last_sign_in_at: hoursAgo(2) },
    { id: 'u2', learner_id: 'l2', full_name: 'Beto', last_sign_in_at: hoursAgo(100) },
    { id: 'u3', learner_id: 'l3', full_name: 'Caro' },
  ];
  const attempts = [
    { id: 'a1', learner_id: 'l1', quiz_id: 'q1', score: 8, total_questions: 10, is_completed: true, completed_at: hoursAgo(3) },
    { id: 'a2', learner_id: 'l1', quiz_id: 'q2', score: 2, total_questions: 10, answered_questions: 4, is_completed: false, last_activity_at: hoursAgo(5) },
    { id: 'a3', learner_id: 'l2', quiz_id: 'q1', score: 5, total_questions: 10, is_completed: true, completed_at: hoursAgo(80) },
    { id: 'a4', learner_id: 'l3', quiz_id: 'q1', score: 6, total_questions: 10, is_completed: true, completed_at: hoursAgo(70) },
  ];
  const result = buildRecentActivity({ users, attempts, quizzes, subjects, now });

  assert.deepEqual(result.students.map(s => s.name), ['Ana', 'Caro']);
  const ana = result.students[0];
  assert.equal(ana.attempts.length, 2);
  assert.equal(ana.completedCount, 1);
  assert.equal(ana.inProgressCount, 1);
  assert.equal(ana.average, 80);
  assert.deepEqual(ana.subjects.map(s => s.name).sort(), ['Anatomía', 'Fisiología']);
  assert.equal(result.totals.activeStudents, 2);
  assert.equal(result.totals.signIns, 1);
  assert.equal(result.totals.attempts, 3);
  assert.equal(result.totals.completed, 2);
  assert.equal(result.totals.average, 70);
});

test('subject and quiz summaries aggregate distinct students and completed scores', () => {
  const users = [{ id: 'u1', learner_id: 'l1', full_name: 'Ana' }, { id: 'u2', learner_id: 'l2', full_name: 'Beto' }];
  const attempts = [
    { id: 'a1', learner_id: 'l1', quiz_id: 'q1', score: 9, total_questions: 10, is_completed: true, completed_at: hoursAgo(1) },
    { id: 'a2', learner_id: 'l1', quiz_id: 'q1', score: 5, total_questions: 10, is_completed: true, completed_at: hoursAgo(2) },
    { id: 'a3', learner_id: 'l2', quiz_id: 'q1', score: 0, total_questions: 10, answered_questions: 0, is_completed: false, started_at: hoursAgo(3) },
  ];
  const { subjects: bySubject, quizzes: byQuiz } = buildRecentActivity({ users, attempts, quizzes, subjects, now });
  assert.equal(bySubject.length, 1);
  assert.equal(bySubject[0].name, 'Fisiología');
  assert.equal(bySubject[0].attempts, 3);
  assert.equal(bySubject[0].studentCount, 2);
  assert.equal(bySubject[0].average, 70);
  assert.equal(byQuiz[0].best, 90);
  assert.equal(byQuiz[0].worst, 50);
});

test('future timestamps and malformed scores do not create activity or invalid grades', () => {
  const users = [{ id: 'u1', learner_id: 'l1', full_name: 'Ana', last_sign_in_at: new Date(now + 3600_000).toISOString() }];
  const attempts = [{ id: 'a1', learner_id: 'l1', quiz_id: 'q1', score: 'x', total_questions: 0, completed_at: hoursAgo(-2) }];
  assert.equal(buildRecentActivity({ users, attempts, quizzes, subjects, now }).students.length, 0);
  assert.equal(attemptPercentage({ score: 'x', total_questions: 10 }), null);
  assert.equal(attemptPercentage({ score: 12, total_questions: 10 }), 100);
});
