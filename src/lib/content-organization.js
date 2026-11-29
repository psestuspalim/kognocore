const text = (value) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
const compareNames = (a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.name || a.title || '').localeCompare(String(b.name || b.title || ''), 'es', { numeric: true });

// IDs may contain hyphens (including UUIDs); split only the type prefix.
export function parseContentKey(key) {
  const index = String(key).indexOf('-');
  return index < 0 ? { type: String(key), id: null } : { type: key.slice(0, index), id: key.slice(index + 1) };
}

export function contentPath(item, containers) {
  const byId = new Map(containers.map((entry) => [String(entry.id), entry]));
  const names = [item.name || item.title];
  const visited = new Set([String(item.id)]);
  let parent = item.parent_id || item.folder_id || item.subject_id || item.course_id;
  while (parent && byId.has(String(parent)) && !visited.has(String(parent))) {
    const entry = byId.get(String(parent));
    visited.add(String(parent));
    names.unshift(entry.name || entry.title);
    parent = entry.parent_id;
  }
  return names.filter(Boolean).join(' / ');
}

export function filterContentTree(containers, quizzes, search) {
  const query = text(search.trim());
  if (!query) return { containers, quizzes };
  const kept = new Set();
  const byId = new Map(containers.map((entry) => [String(entry.id), entry]));
  const keepAncestors = (id) => {
    const visited = new Set();
    while (id && !visited.has(String(id))) {
      visited.add(String(id));
      kept.add(String(id));
      id = byId.get(String(id))?.parent_id;
    }
  };
  const matchingContainers = containers.filter((entry) => text(contentPath(entry, containers)).includes(query));
  matchingContainers.forEach((entry) => keepAncestors(entry.id));
  const matchingQuizzes = quizzes.filter((entry) => text(contentPath(entry, containers)).includes(query));
  matchingQuizzes.forEach((entry) => keepAncestors(entry.folder_id || entry.subject_id || entry.course_id));
  return { containers: containers.filter((entry) => kept.has(String(entry.id))), quizzes: matchingQuizzes };
}

export function indexContentTree(containers, quizzes) {
  const byId = new Map(containers.map((entry) => [String(entry.id), entry]));
  const childrenByParent = new Map();
  const quizzesBySubject = new Map();
  const rootContainers = [];
  const rootQuizzes = [];
  const quizIdsByContainer = new Map();
  const add = (map, id, item) => map.set(String(id), [...(map.get(String(id)) || []), item]);
  for (const entry of [...containers].sort(compareNames)) {
    const visited = new Set([String(entry.id)]);
    let parent = entry.parent_id;
    let cyclic = false;
    while (parent && byId.has(String(parent))) {
      if (visited.has(String(parent))) { cyclic = true; break; }
      visited.add(String(parent));
      parent = byId.get(String(parent)).parent_id;
    }
    if (!entry.parent_id || !byId.has(String(entry.parent_id)) || cyclic) rootContainers.push(entry);
    else add(childrenByParent, entry.parent_id, entry);
  }
  for (const quiz of [...quizzes].sort(compareNames)) {
    const parent = quiz.folder_id || quiz.subject_id || quiz.course_id;
    if (!parent || !byId.has(String(parent))) rootQuizzes.push(quiz);
    else add(quizzesBySubject, parent, quiz);
    const visited = new Set();
    let ancestor = parent;
    while (ancestor && byId.has(String(ancestor)) && !visited.has(String(ancestor))) {
      ancestor = String(ancestor);
      visited.add(ancestor);
      if (!quizIdsByContainer.has(ancestor)) quizIdsByContainer.set(ancestor, new Set());
      quizIdsByContainer.get(ancestor).add(String(quiz.id));
      ancestor = byId.get(ancestor).parent_id;
    }
  }
  const quizCountByContainer = new Map([...quizIdsByContainer].map(([id, ids]) => [id, ids.size]));
  return { childrenByParent, quizzesBySubject, rootContainers, rootQuizzes, quizCountByContainer };
}

export function resolveContentDestination(targetId, targetType, containers) {
  const result = { course_id: null, subject_id: null, folder_id: null };
  if (!targetId) return result;
  const byId = new Map(containers.map((entry) => [String(entry.id), entry]));
  const entry = byId.get(String(targetId));
  if (!entry || entry.type !== targetType) throw new Error('El destino ya no está disponible. Actualiza la página.');
  if (targetType === 'folder') result.folder_id = targetId;
  const visited = new Set();
  let current = entry;
  while (current) {
    if (visited.has(String(current.id))) throw new Error('La jerarquía del destino contiene un ciclo.');
    visited.add(String(current.id));
    if (current.type === 'course') result.course_id = current.id;
    if (current.type === 'subject' && !result.subject_id) result.subject_id = current.id;
    current = byId.get(String(current.parent_id));
  }
  return result;
}

export function validateContentMove(items, targetId, targetType, containers) {
  const rules = { folder: ['course', 'folder', 'subject', null], subject: ['course', 'folder', null], quiz: ['course', 'subject', 'folder', null] };
  const byId = new Map(containers.map((entry) => [String(entry.id), entry]));
  for (const item of items) {
    if (!rules[item.type]?.includes(targetType || null)) throw new Error('Este tipo de contenido no se puede mover a ese destino.');
    const visited = new Set();
    let id = targetId;
    while (id) {
      if (String(id) === String(item.id)) throw new Error('No puedes mover una carpeta o materia dentro de sí misma ni de sus descendientes.');
      if (visited.has(String(id))) throw new Error('La jerarquía del destino contiene un ciclo.');
      visited.add(String(id));
      id = byId.get(String(id))?.parent_id;
    }
  }
  if (targetId) resolveContentDestination(targetId, targetType, containers);
}

export function planContentMove(items, targetId, targetType, containers, quizzes = []) {
  validateContentMove(items, targetId, targetType, containers);
  const selectedIds = new Set(items.filter((item) => item.type !== 'quiz').map((item) => String(item.id)));
  const byId = new Map(containers.map((entry) => [String(entry.id), entry]));
  const belongsToSelection = (parentId) => {
    const visited = new Set();
    while (parentId && !visited.has(String(parentId))) {
      if (selectedIds.has(String(parentId))) return true;
      visited.add(String(parentId));
      parentId = byId.get(String(parentId))?.parent_id;
    }
    return false;
  };
  // Selecting both a folder and a child moves the folder as a single unit.
  const roots = items.filter((item) => {
    const entry = item.type === 'quiz' ? quizzes.find((quiz) => String(quiz.id) === String(item.id)) : byId.get(String(item.id));
    if (!entry) throw new Error('Un elemento seleccionado ya no está disponible. Actualiza la página.');
    return !belongsToSelection(item.type === 'quiz' ? entry.folder_id || entry.subject_id || entry.course_id : entry.parent_id);
  });
  const rootKeys = new Set(roots.map((item) => `${item.type}-${item.id}`));
  const revised = containers.map((entry) => rootKeys.has(`${entry.type}-${entry.id}`) ? { ...entry, parent_id: targetId } : entry);
  const affectedIds = new Set(containers.filter((entry) => selectedIds.has(String(entry.id)) || belongsToSelection(entry.parent_id)).map((entry) => String(entry.id)));
  const revisedById = new Map(revised.map((entry) => [String(entry.id), entry]));
  const changes = [];
  for (const entry of revised.filter((entry) => affectedIds.has(String(entry.id)))) {
    const parent = revisedById.get(String(entry.parent_id));
    const context = resolveContentDestination(parent?.id, parent?.type, revised);
    const data = entry.type === 'folder'
      ? { course_id: context.course_id, subject_id: context.subject_id, parent_id: parent?.type === 'folder' ? parent.id : null }
      : { course_id: context.course_id, folder_id: parent?.type === 'folder' ? parent.id : null };
    changes.push({ type: entry.type, id: entry.id, data });
  }
  for (const quiz of quizzes) {
    const parentId = quiz.folder_id || quiz.subject_id || quiz.course_id;
    const selected = rootKeys.has(`quiz-${quiz.id}`);
    if (!selected && !affectedIds.has(String(parentId))) continue;
    const parent = selected ? revisedById.get(String(targetId)) : revisedById.get(String(parentId));
    changes.push({ type: 'quiz', id: quiz.id, data: resolveContentDestination(parent?.id, parent?.type, revised) });
  }
  return changes;
}
