import test from 'node:test';
import assert from 'node:assert/strict';
import { parseContentKey, filterContentTree, indexContentTree, resolveContentDestination, planContentMove } from '../src/lib/content-organization.js';

const containers = [
  { id: 'course-a', type: 'course', name: 'Anatomía', parent_id: null },
  { id: 'course-b', type: 'course', name: 'Fisiología', parent_id: null },
  { id: 'subject-a', type: 'subject', name: 'Tórax', parent_id: 'course-a' },
  { id: 'subject-b', type: 'subject', name: 'Respiratorio', parent_id: 'course-b' },
  { id: 'folder-a', type: 'folder', name: 'Unidad 2', parent_id: 'subject-a' },
  { id: 'nested-a', type: 'folder', name: 'Casos clínicos', parent_id: 'folder-a' },
];
const quizzes = [
  { id: 'quiz-a', title: 'Pulmón', folder_id: 'nested-a', subject_id: 'subject-a', course_id: 'course-a' },
  { id: 'quiz-b', title: 'Introducción', subject_id: 'subject-a', course_id: 'course-a' },
];

test('keeps complete UUIDs and legacy hyphenated identifiers in move/delete selections', () => {
  assert.deepEqual(parseContentKey('quiz-2d5be3ca-5664-4168-b665-f848c9ca1ad9'), { type: 'quiz', id: '2d5be3ca-5664-4168-b665-f848c9ca1ad9' });
  assert.deepEqual(parseContentKey('root'), { type: 'root', id: null });
});

test('search keeps the full ancestor path and matches accents and container names', () => {
  const result = filterContentTree(containers, quizzes, 'pulmon');
  assert.deepEqual(result.quizzes.map((quiz) => quiz.id), ['quiz-a']);
  assert.deepEqual(result.containers.map((entry) => entry.id), ['course-a', 'subject-a', 'folder-a', 'nested-a']);
  assert.equal(filterContentTree(containers, quizzes, 'ANATOMIA').quizzes.length, 2);
});

test('indexes nested folders once and exposes orphaned content without hiding it', () => {
  const result = indexContentTree([...containers, { id: 'orphan', type: 'folder', parent_id: 'missing' }], [...quizzes, { id: 'lost', folder_id: 'missing' }]);
  assert.equal(result.rootContainers.filter((item) => item.id === 'folder-a').length, 0);
  assert.ok(result.rootContainers.some((item) => item.id === 'orphan'));
  assert.deepEqual(result.rootQuizzes.map((item) => item.id), ['lost']);
  assert.equal(result.quizCountByContainer.get('course-a'), 2);
});

test('cycles do not cause recursive rendering or infinite counting', () => {
  const result = indexContentTree([{ id: 'a', parent_id: 'b' }, { id: 'b', parent_id: 'a' }], [{ id: 'q', folder_id: 'a' }]);
  assert.equal(result.rootContainers.length, 2);
  assert.equal(result.childrenByParent.size, 0);
  assert.equal(result.quizCountByContainer.get('a'), 1);
});

test('imports to a nested folder inherit its real course and subject', () => {
  assert.deepEqual(resolveContentDestination('nested-a', 'folder', containers), { folder_id: 'nested-a', subject_id: 'subject-a', course_id: 'course-a' });
  assert.throws(() => resolveContentDestination('missing', 'folder', containers), /destino/);
});

test('moving a folder between courses updates the full subtree without flattening it', () => {
  const changes = planContentMove([{ type: 'folder', id: 'folder-a' }, { type: 'quiz', id: 'quiz-a' }], 'subject-b', 'subject', containers, quizzes);
  assert.deepEqual(changes.find((entry) => entry.id === 'folder-a').data, { course_id: 'course-b', subject_id: 'subject-b', parent_id: null });
  assert.deepEqual(changes.find((entry) => entry.id === 'nested-a').data, { course_id: 'course-b', subject_id: 'subject-b', parent_id: 'folder-a' });
  assert.deepEqual(changes.find((entry) => entry.id === 'quiz-a').data, { course_id: 'course-b', subject_id: 'subject-b', folder_id: 'nested-a' });
  assert.equal(changes.some((entry) => entry.id === 'quiz-b'), false);
});

test('invalid moves fail before any update is planned; moving to root clears inherited ownership', () => {
  assert.throws(() => planContentMove([{ type: 'folder', id: 'folder-a' }], 'nested-a', 'folder', containers, quizzes), /descendientes/);
  assert.throws(() => planContentMove([{ type: 'course', id: 'course-a' }], 'course-b', 'course', containers, quizzes), /tipo/);
  assert.deepEqual(planContentMove([{ type: 'quiz', id: 'quiz-a' }], null, null, containers, quizzes)[0].data, { course_id: null, subject_id: null, folder_id: null });
});
