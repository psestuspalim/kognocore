import { planContentMove } from '../../lib/content-organization.js';

// Plan the whole change first so a cycle or invalid target never causes partial writes.
// Inherited course/subject references also move with the descendants.
export async function moveItemsInBackend(items, targetId, targetType, mutationFns) {
  const { updateFolder, updateSubject, updateQuiz, containers = [], quizzes = [] } = mutationFns;
  const changes = planContentMove(items, targetId, targetType, containers, quizzes);
  const update = { folder: updateFolder, subject: updateSubject, quiz: updateQuiz };
  let completed = 0;
  try {
    for (const change of changes) {
      await update[change.type]({ id: change.id, data: change.data });
      completed++;
    }
  } catch (error) {
    throw new Error(completed
      ? 'El movimiento se interrumpió tras actualizar ' + completed + ' elementos. La lista se actualizará; revisa la ubicación antes de reintentar.'
      : error.message || 'No se pudo mover el contenido.');
  }
}
