import test from 'node:test';
import assert from 'node:assert/strict';
import { processJsonData, prepareQuizImport } from '../src/lib/quiz-import.js';

const question = { question: '¿Cuánto es dos más dos?', answerOptions: [{ text: '4', isCorrect: true }, { text: '5', isCorrect: false, rationale: 'Dos más dos es cuatro.' }] };

test('one import parser accepts standard, Spanish, compact, old compact and question arrays', () => {
  const cases = [
    { title: 'Estándar', questions: [question] },
    { titulo: 'Español', preguntas: [{ pregunta: question.question, opciones: { a: '4', b: '5' }, correcta: 'a' }] },
    { t: 'Compacto', q: [{ x: question.question, o: [{ t: '4', c: true }, { t: '5', c: false }] }] },
    { m: { v: 'cQ-v2', t: 'Antiguo' }, q: [{ x: question.question, o: [{ v: '4', c: 1 }, { v: '5', c: 0 }] }] },
    [question],
  ];
  for (const data of cases) {
    const quiz = processJsonData(data, 'Prueba.json');
    assert.equal(quiz.questions.length, 1);
    assert.equal(quiz.questions[0].answerOptions.filter((option) => option.isCorrect).length, 1);
  }
  assert.equal(processJsonData([question], 'Mi archivo.json').title, 'Mi archivo');
  assert.equal(Object.hasOwn(processJsonData([question]), '0'), false);
});

test('missing prompts, missing answers and empty quizzes cannot enter the review queue', () => {
  assert.throws(() => processJsonData({ title: 'Vacío', questions: [] }), /al menos una pregunta/);
  assert.throws(() => processJsonData({ title: 'Sin enunciado', questions: [{ answerOptions: question.answerOptions }] }), /falta el enunciado/);
  assert.throws(() => processJsonData({ items: [{ tipo: 'respuesta_corta', prompt: 'Respuesta' }] }), /respuesta incompleta/);
});

test('explicit import destination replaces source IDs and inferred locations without overwriting a source quiz', () => {
  const source = processJsonData({ id: 'existing-quiz', title: 'Fisiología', questions: [question], created_date: '2020-01-01', folder_id: 'old-folder', subject_id: 'old-subject', course_id: 'old-course' });
  const payload = prepareQuizImport(source, { folder_id: 'new-folder', subject_id: 'new-subject', course_id: 'new-course' });
  assert.equal(Object.hasOwn(payload, 'id'), false);
  assert.equal(Object.hasOwn(payload, 'created_date'), false);
  assert.equal(payload.folder_id, 'new-folder');
  assert.equal(payload.course_id, 'new-course');
  assert.equal(payload.is_hidden, true);
  assert.equal(payload.questions[0].answerOptions[1].rationale, question.answerOptions[1].rationale);
  assert.equal(source.id, 'existing-quiz');
  const root = prepareQuizImport(source, { folder_id: null, subject_id: null, course_id: null }, false);
  assert.equal(root.folder_id, null);
  assert.equal(root.is_hidden, false);
});
