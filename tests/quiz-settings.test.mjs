import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_QUIZ_SETTINGS, resolveQuizSettings } from '../src/lib/quiz-settings.js';

test('partial quiz settings preserve inherited feedback and explicit false switches', () => {
  const records = [
    { entity_type: 'course', entity_id: 'c', show_feedback: false, show_hint: true },
    { entity_type: 'folder', entity_id: 'f', show_notes: true },
    { entity_type: 'subject', entity_id: 's', show_hint: false },
    { entity_type: 'quiz', entity_id: 'q', show_options: false },
    { entity_type: 'quiz', entity_id: 'other', show_feedback: true },
  ];
  const settings = resolveQuizSettings(records, { courseId: 'c', folderId: 'f', subjectId: 's', quizId: 'q' });
  assert.equal(settings.show_feedback, false);
  assert.equal(settings.show_notes, true);
  assert.equal(settings.show_hint, false);
  assert.equal(settings.show_options, false);
  assert.equal(DEFAULT_QUIZ_SETTINGS.show_feedback, true);
});

test('unassigned and malformed settings cannot silently disable quiz defaults', () => {
  assert.deepEqual(resolveQuizSettings([{ entity_type: 'quiz', entity_id: null, show_feedback: false }]), DEFAULT_QUIZ_SETTINGS);
  assert.deepEqual(resolveQuizSettings([{ entity_type: 'quiz', entity_id: 'q', show_feedback: undefined, show_options: 'false' }], { quizId: 'q' }), DEFAULT_QUIZ_SETTINGS);
});
