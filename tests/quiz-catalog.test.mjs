import test from 'node:test';
import assert from 'node:assert/strict';
import { sortCatalogItems, filterQuizCatalog, catalogDescendants, getCatalogPath, parseCatalogDropTarget, reorderCatalogItems } from '../src/lib/quiz-catalog.js';

test('course order remains explicit, then natural alphabetical order sorts modules 2 before 10', () => {
  const items = [{ id: '10', name: 'Bloque 10' }, { id: '2', name: 'Bloque 2' }, { id: 'first', name: 'Introducción', order: 0 }];
  assert.deepEqual(sortCatalogItems(items).map(item => item.id), ['first', '2', '10']);
  assert.equal(items[0].id, '10');
});

test('quiz search ignores accents, matches course path and combines with real progress', () => {
  const quizzes = [{ id: 'a', title: 'Anatomía 2', catalog_path: 'Parcial 1' }, { id: 'b', title: 'Anatomía 10', catalog_path: 'Parcial 2' }];
  assert.deepEqual(filterQuizCatalog(quizzes, { search: 'anatomia parcial 1' }).map(q => q.id), ['a']);
  assert.deepEqual(filterQuizCatalog(quizzes, { status: 'in-progress', progress: { a: { status: 'in-progress' } } }).map(q => q.id), ['a']);
  assert.deepEqual(filterQuizCatalog(quizzes, { status: 'not-started', progress: { a: { status: 'completed' } } }).map(q => q.id), ['b']);
});

test('recent sort puts invalid dates last and course totals deduplicate nested quizzes', () => {
  assert.deepEqual(filterQuizCatalog([{ id: 'bad', created_date: 'unknown' }, { id: 'new', created_date: '2026-11-01' }, { id: 'old', created_date: '2026-01-01' }], { sort: 'newest' }).map(q => q.id), ['new', 'old', 'bad']);
  const containers = [{ id: 'course' }, { id: 'subject', parent_id: 'course' }, { id: 'folder', parent_id: 'subject' }];
  const quizzes = [{ id: 'direct', course_id: 'course' }, { id: 'nested', folder_id: 'folder', subject_id: 'subject' }, { id: 'orphan', folder_id: 'deleted', subject_id: 'subject' }];
  assert.deepEqual(catalogDescendants('course', containers, [...quizzes, quizzes[1]]).map(q => q.id), ['direct', 'nested', 'orphan']);
  assert.deepEqual(catalogDescendants('folder', containers, quizzes).map(q => q.id), ['nested']);
});

test('breadcrumbs retain the whole hierarchy and terminate safely on cycles', () => {
  const containers = [{ id: 'course' }, { id: 'subject', parent_id: 'course' }, { id: 'folder', parent_id: 'subject' }, { id: 'deep', parent_id: 'folder' }];
  assert.deepEqual(getCatalogPath('deep', containers).map(node => node.id), ['course', 'subject', 'folder', 'deep']);
  assert.equal(getCatalogPath('missing', containers).length, 0);
  assert.equal(getCatalogPath('a', [{ id: 'a', parent_id: 'b' }, { id: 'b', parent_id: 'a' }]).length, 2);
});

test('drag targets preserve complete UUIDs and reordering updates every sibling without ties', () => {
  assert.deepEqual(parseCatalogDropTarget('folder-abc-def-123|SUBJECT'), { type: 'folder', id: 'abc-def-123' });
  assert.deepEqual(parseCatalogDropTarget('root-courses'), { type: 'root', id: null });
  assert.deepEqual(reorderCatalogItems([{ id: 'a' }, { id: 'b' }, { id: 'c' }], 'c', 0),
    [{ id: 'c', order: 0 }, { id: 'a', order: 1 }, { id: 'b', order: 2 }]);
});
