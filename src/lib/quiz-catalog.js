const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
const normalized = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function sortCatalogItems(items) {
  return [...items].sort((a, b) => {
    const aOrder = a.order == null || a.order === '' ? Infinity : Number(a.order);
    const bOrder = b.order == null || b.order === '' ? Infinity : Number(b.order);
    const order = (Number.isFinite(aOrder) ? aOrder : Infinity) - (Number.isFinite(bOrder) ? bOrder : Infinity);
    return (Number.isNaN(order) ? 0 : order) || collator.compare(a.name || a.title || '', b.name || b.title || '');
  });
}

export function filterQuizCatalog(quizzes, { search = '', status = 'all', sort = 'course', progress = {} } = {}) {
  const words = normalized(search).split(/\s+/).filter(Boolean);
  const filtered = quizzes.filter(quiz => {
    const searchable = normalized([quiz.title, quiz.description, quiz.m?.t, quiz.catalog_path].filter(Boolean).join(' '));
    return words.every(word => /^\d+$/.test(word) ? searchable.split(/\D+/).includes(word) : searchable.includes(word)) &&
      (status === 'all' || (progress[quiz.id]?.status || 'not-started') === status);
  });
  if (sort === 'title') return [...filtered].sort((a, b) => collator.compare(a.title || a.m?.t || '', b.title || b.m?.t || ''));
  if (sort === 'newest') return [...filtered].sort((a, b) => (Date.parse(b.created_date) || 0) - (Date.parse(a.created_date) || 0));
  return sortCatalogItems(filtered);
}

// Follow explicit ownership only. A quiz assigned to a descendant folder must
// appear once and hidden branches must not inflate a student's course totals.
export function catalogDescendants(containerId, containers, quizzes) {
  const ids = new Set([String(containerId)]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const container of containers) {
      if (container.parent_id != null && ids.has(String(container.parent_id)) && !ids.has(String(container.id))) {
        ids.add(String(container.id));
        changed = true;
      }
    }
  }
  const existing = new Set(containers.map(container => String(container.id)));
  return [...new Map(quizzes.filter(quiz => {
    const owner = [quiz.folder_id, quiz.subject_id, quiz.course_id].find(id => id != null && existing.has(String(id)));
    return owner != null && ids.has(String(owner));
  }).map(quiz => [String(quiz.id), quiz])).values()];
}

export function getCatalogPath(containerId, containers) {
  const byId = new Map(containers.map(container => [String(container.id), container]));
  const visited = new Set();
  const path = [];
  let current = byId.get(String(containerId));
  while (current && !visited.has(String(current.id))) {
    visited.add(String(current.id));
    path.unshift(current);
    current = current.parent_id == null ? null : byId.get(String(current.parent_id));
  }
  return path;
}

export function parseCatalogDropTarget(value) {
  const raw = String(value).split('|')[0];
  if (raw.startsWith('root-')) return { type: 'root', id: null };
  const separator = raw.indexOf('-');
  return { type: raw.slice(0, separator), id: raw.slice(separator + 1) };
}

export function reorderCatalogItems(items, itemId, targetIndex) {
  const next = [...items];
  const index = next.findIndex(item => String(item.id) === String(itemId));
  if (index < 0) return [];
  const [item] = next.splice(index, 1);
  next.splice(Math.max(0, Math.min(next.length, targetIndex)), 0, item);
  return next.map((entry, order) => ({ id: entry.id, order }));
}
