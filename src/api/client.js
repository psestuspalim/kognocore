import { readAdminSession } from '@/lib/admin-session';

import { getAuthorizationHeaders, supabase } from '@/lib/supabase';
import { getOrCreateLearnerId, getOrCreateStudentAlias, saveStudentAlias } from '@/lib/learner-id';


//Create a client with authentication required
//const realClient = createClient({
// appId,
// serverUrl,
// token,
// functionsVersion,
// requiresAuth: false
//});
const realClient = null;

const authorizedFetch = async (input, init = {}) => {
  const authorizationHeaders = await getAuthorizationHeaders();
  return fetch(input, {
    ...init,
    headers: {
      ...authorizationHeaders,
      ...(init.headers || {})
    }
  });
};

const CATALOG_ENTITIES = ['Course', 'Subject', 'Folder'];
const catalogImported = new Set();
const REMOTE_ENTITIES = {
  Quiz: { endpoint: '/api/quizzes', bodyKey: 'quiz', updateMethod: 'POST' },
  QuizAttempt: { endpoint: '/api/attempts', bodyKey: 'attempt', updateMethod: 'POST', offline: true },
  CourseEnrollment: { endpoint: '/api/enrollments', bodyKey: 'enrollment', updateMethod: 'POST', offline: true },
  CourseAccessCode: { endpoint: '/api/access-codes', bodyKey: 'code', updateMethod: 'PATCH' }
};

const PENDING_DELETES_KEY = 'kc_pending_remote_deletes_v1';

const cleanRemoteItem = (item) => {
  if (!item || typeof item !== 'object') return item;
  const { _sync_status, _sync_operation, _sync_error, ...clean } = item;
  return clean;
};

const requestJson = async (input, init = {}) => {
  const response = await authorizedFetch(input, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.error || `REMOTE_REQUEST_FAILED_${response.status}`);
    error.status = response.status;
    error.details = data?.details;
    throw error;
  }
  return data;
};

export async function approveStudentAnswer(id, review) {
  const result = await requestJson('/api/attempts', {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, action: 'approve-answer', review })
  });
  const items = getItems('QuizAttempt');
  saveItems('QuizAttempt', [...items.filter(item => item.id !== id), result.attempt]);
  return result.attempt;
}

export async function reassignQuizAttempt(id, student) {
  if (!id || !student) throw new Error('Selecciona un estudiante válido.');
  const data = {
    learner_id: student.learner_id || null,
    user_email: student.email || '',
    username: student.username || student.full_name || 'Estudiante',
    full_name: student.full_name || student.username || 'Estudiante'
  };
  const result = await requestJson('/api/attempts', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, data })
  });
  const items = getItems('QuizAttempt');
  saveItems('QuizAttempt', [...items.filter(item => item.id !== id), result.attempt]);
  return result.attempt;
}

const remoteWrites = new Map();
const persistRemoteEntity = (entityName, item, operation = 'create') => {
  const key = `${entityName}:${item.id}`;
  const write = (remoteWrites.get(key) || Promise.resolve()).catch(() => {}).then(async () => {
    const current = REMOTE_ENTITIES[entityName]?.offline
      ? getItems(entityName).find(value => value.id === item.id)
      : null;
    return sendRemoteEntity(entityName, current || item, operation);
  });
  remoteWrites.set(key, write);
  const release = () => { if (remoteWrites.get(key) === write) remoteWrites.delete(key); };
  write.then(release, release);
  return write;
};

const sendRemoteEntity = async (entityName, item, operation = 'create') => {
  if (CATALOG_ENTITIES.includes(entityName)) {
    return requestJson('/api/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: entityName, items: [cleanRemoteItem(item)] })
    });
  }
  const config = REMOTE_ENTITIES[entityName];
  if (!config) return null;

  const cleanItem = cleanRemoteItem(item);
  const isPatch = operation === 'update' && config.updateMethod === 'PATCH';
  return requestJson(config.endpoint, {
    method: isPatch ? 'PATCH' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(isPatch
      ? { id: cleanItem.id, data: cleanItem }
      : { [config.bodyKey]: cleanItem })
  });
};

const deleteRemoteEntity = (entityName, id) => {
  if (CATALOG_ENTITIES.includes(entityName)) {
    return requestJson(`/api/catalog?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
  }
  const config = REMOTE_ENTITIES[entityName];
  if (!config) return Promise.resolve(null);
  return requestJson(`${config.endpoint}?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
};

// Mock client implementation
// Mock client implementation with LocalStorage persistence
import { mockCourses, mockFolders, mockSubjects, mockQuizzes, mockQuizSettings, mockUser, mockResources } from '@/lib/mock-data';

// Helper to initialize storage
// Courses, subjects, and folders are ALWAYS seeded from mock-data to keep the
// medicine curriculum up to date. Other entities only initialize if absent.
const SEED_VERSION = 'v20_banco_fisiologia_gastrointestinal'; // bump this to force a re-seed

const initializeStorage = () => {
  if (typeof window === 'undefined') return;

  // Always overwrite structural data so the curriculum stays in sync.
  // Quizzes are NOT overwritten here — they use the merge logic below
  // so user-created quizzes are never lost on a seed version bump.
  if (localStorage.getItem('app_seed_version') !== SEED_VERSION) {
    localStorage.setItem('app_courses', JSON.stringify(mockCourses));
    localStorage.setItem('app_subjects', JSON.stringify(mockSubjects));
    localStorage.setItem('app_folders', JSON.stringify(mockFolders));
    localStorage.setItem('app_seed_version', SEED_VERSION);
    localStorage.setItem('structure_initialized', 'true');
  }

  // Ensure all bundled repository quizzes exist in app_quizzes and user-created quizzes are preserved
  try {
    let stored = JSON.parse(localStorage.getItem('app_quizzes') || '[]');
    if (!Array.isArray(stored)) stored = [];
    
    let modified = false;

    // For every quiz packaged in the repository:
    for (const repoQ of mockQuizzes) {
      if (!repoQ) continue;
      const repoId = String(repoQ.id || '');
      const repoTitle = String(repoQ.title || '').trim().toLowerCase();

      const existingIndex = stored.findIndex(q => q && String(q.id) === repoId);

      if (existingIndex < 0) {
        stored.push(repoQ);
        modified = true;
      } else {
        const existingQ = stored[existingIndex];
        const existingCount = existingQ.questions?.length || existingQ.total_questions || 0;
        const repoCount = repoQ.questions?.length || repoQ.total_questions || 0;
        if (repoCount > existingCount) {
          stored[existingIndex] = { ...repoQ, ...existingQ, questions: repoQ.questions, total_questions: repoQ.total_questions };
          modified = true;
        }
      }
    }

    // Preserve explicit subject/course/folder assignments, including custom subjects.
    if (modified || !localStorage.getItem('app_quizzes')) {
      localStorage.setItem('app_quizzes', JSON.stringify(stored));
    }
  } catch (e) {
    console.error('Quiz migration error:', e);
    if (!localStorage.getItem('app_quizzes')) {
      localStorage.setItem('app_quizzes', JSON.stringify(mockQuizzes));
    }
  }

  try {
    let storedResources = JSON.parse(localStorage.getItem('app_resources') || '[]');
    if (!Array.isArray(storedResources)) storedResources = [];
    let modRes = false;
    for (const repoRes of mockResources) {
      if (!repoRes) continue;
      const existingIdx = storedResources.findIndex(r => r && String(r.id) === String(repoRes.id));
      if (existingIdx < 0) {
        storedResources.push(repoRes);
        modRes = true;
      } else {
        storedResources[existingIdx] = { ...repoRes, ...storedResources[existingIdx] };
      }
    }
    if (modRes || !localStorage.getItem('app_resources')) {
      localStorage.setItem('app_resources', JSON.stringify(storedResources));
    }
  } catch (e) {
    if (!localStorage.getItem('app_resources')) {
      localStorage.setItem('app_resources', JSON.stringify(mockResources));
    }
  }
  if (!localStorage.getItem('app_quiz_settings')) {
    localStorage.setItem('app_quiz_settings', JSON.stringify([mockQuizSettings]));
  }
  if (!localStorage.getItem('app_users')) {
    localStorage.setItem('app_users', JSON.stringify([mockUser]));
  }
};

// Initialize on load
initializeStorage();

// ... imports

/**
 * @typedef {Object} KognocoreEntity
 * @property {(orderBy?: string) => Promise<any[]>} list
 * @property {(criteria: Object, orderBy?: string) => Promise<any[]>} filter
 * @property {(id: string) => Promise<any>} get
 * @property {(data: Object) => Promise<any>} create
 * @property {(id: string, data: Object) => Promise<any>} update
 * @property {(id: string) => Promise<{success: boolean}>} delete
 * @property {(queryEntity: any) => any} Query
 */

const getItems = (entityName) => {
  const keyMap = {
    'Course': 'app_courses',
    'Folder': 'app_folders',
    'Subject': 'app_subjects',
    'Quiz': 'app_quizzes',
    'QuizSettings': 'app_quiz_settings',
    'User': 'app_users',
    'QuizAttempt': 'app_quiz_attempts',
    'UserStats': 'app_user_stats',
    'DeletedItem': 'app_deleted_items',
    'QuizSession': 'app_quiz_sessions',
    'ExamDate': 'app_exam_dates',
    'CourseEnrollment': 'app_course_enrollments',
    'CourseAccessCode': 'app_course_access_codes',
    'GameRoom': 'app_game_rooms',
    'Tournament': 'app_tournaments',
    'AssignedTask': 'app_assigned_tasks',
    'Challenge': 'app_challenges',
    'OnlineUser': 'app_online_users',
    'Audio': 'app_audios',
    'FeatureUsage': 'app_feature_usage',
    'QuizAnswer': 'app_quiz_answers',
    'Question': 'app_questions',
    'Resource': 'app_resources'
  };

  const key = keyMap[entityName];
  if (!key) return [];

  const stored = localStorage.getItem(key);
  return stored ? JSON.parse(stored) : [];
};

const saveItems = (entityName, items) => {
  const keyMap = {
    'Course': 'app_courses',
    'Folder': 'app_folders',
    'Subject': 'app_subjects',
    'Quiz': 'app_quizzes',
    'QuizSettings': 'app_quiz_settings',
    'User': 'app_users',
    'QuizAttempt': 'app_quiz_attempts',
    'UserStats': 'app_user_stats',
    'DeletedItem': 'app_deleted_items',
    'QuizSession': 'app_quiz_sessions',
    'ExamDate': 'app_exam_dates',
    'CourseEnrollment': 'app_course_enrollments',
    'CourseAccessCode': 'app_course_access_codes',
    'GameRoom': 'app_game_rooms',
    'Tournament': 'app_tournaments',
    'AssignedTask': 'app_assigned_tasks',
    'Challenge': 'app_challenges',
    'OnlineUser': 'app_online_users',
    'Audio': 'app_audios',
    'FeatureUsage': 'app_feature_usage',
    'QuizAnswer': 'app_quiz_answers',
    'Question': 'app_questions',
    'Resource': 'app_resources'
  };

  const key = keyMap[entityName];
  if (key) {
    try {
      localStorage.setItem(key, JSON.stringify(items));
    } catch (error) {
      if (!REMOTE_ENTITIES[entityName]) throw error;
      console.warn(`No se pudo actualizar la copia local de ${entityName}; la copia remota conserva los datos.`, error);
    }
  }
};

const getPendingDeletes = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(PENDING_DELETES_KEY) || '[]');
    return Array.isArray(stored) ? stored : [];
  } catch (_error) {
    return [];
  }
};

const savePendingDeletes = (items) => {
  localStorage.setItem(PENDING_DELETES_KEY, JSON.stringify(items));
};

const queuePendingDelete = (entityName, id) => {
  const pending = getPendingDeletes().filter((item) => !(item.entityName === entityName && item.id === id));
  pending.push({ entityName, id, queued_at: new Date().toISOString() });
  savePendingDeletes(pending);
};

const belongsToUser = (item, user) => {
  if (!item || !user) return false;
  const itemLearner = item.learner_id ? String(item.learner_id).trim() : '';
  const userLearner = user.learner_id ? String(user.learner_id).trim() : '';
  const itemEmail = String(item.user_email || '').trim().toLowerCase();
  const userEmail = String(user.email || '').trim().toLowerCase();
  if (itemLearner && userLearner) return itemLearner === userLearner;
  if (itemEmail && userEmail) return itemEmail === userEmail;
  return false;
};

const flushPendingSync = async (entityName) => {
  const config = REMOTE_ENTITIES[entityName];
  if (!config?.offline) return;

  const viewer = await mockClient.auth.me().catch(() => null);
  if (!viewer) return;

  const items = getItems(entityName);
  let itemsChanged = false;
  const nextItems = [];

  for (const item of items) {
    if (item?._sync_status !== 'pending' || !belongsToUser(item, viewer)) {
      nextItems.push(item);
      continue;
    }

    try {
      await persistRemoteEntity(entityName, item, item._sync_operation || 'update');
      nextItems.push(cleanRemoteItem(item));
      itemsChanged = true;
    } catch (error) {
      nextItems.push({ ...item, _sync_error: error.message });
      if (item._sync_error !== error.message) itemsChanged = true;
    }
  }

  if (itemsChanged) saveItems(entityName, getItems(entityName).map(current => {
    const original = items.find(item => item.id === current.id);
    return JSON.stringify(current) === JSON.stringify(original)
      ? (nextItems.find(item => item.id === current.id) || current)
      : current;
  }));

  const pendingDeletes = getPendingDeletes();
  const remainingDeletes = [];
  for (const pending of pendingDeletes) {
    if (pending.entityName !== entityName) {
      remainingDeletes.push(pending);
      continue;
    }

    try {
      await deleteRemoteEntity(entityName, pending.id);
    } catch (_error) {
      remainingDeletes.push(pending);
    }
  }

  if (remainingDeletes.length !== pendingDeletes.length) savePendingDeletes(remainingDeletes);
};

const sortByField = (items, orderBy) => {
  if (!orderBy) return items;
  const desc = orderBy.startsWith('-');
  const field = desc ? orderBy.slice(1) : orderBy;
  return [...items].sort((a, b) => {
    if (a[field] < b[field]) return desc ? 1 : -1;
    if (a[field] > b[field]) return desc ? -1 : 1;
    return 0;
  });
};

const mergeById = (primary, secondary) => {
  const map = new Map();
  (secondary || []).forEach((item) => {
    if (item?.id) map.set(item.id, item);
  });
  (primary || []).forEach((item) => {
    if (item?.id) {
      const existing = map.get(item.id);
      if (existing) {
        const existingTime = new Date(existing.updated_date || existing.created_date || 0).getTime();
        const primaryTime = new Date(item.updated_date || item.created_date || 0).getTime();
        const existingAnswered = Number(existing.answered_questions || 0);
        const primaryAnswered = Number(item.answered_questions || 0);

        // Keep local item if it has newer timestamp or more answered questions
        if (primaryTime > existingTime || (primaryTime === existingTime && primaryAnswered >= existingAnswered)) {
          map.set(item.id, { ...existing, ...item });
        }
      } else {
        map.set(item.id, item);
      }
    }
  });
  return Array.from(map.values());
};

const fetchRemoteQuizzes = async () => {
  const data = await requestJson('/api/quizzes');
  return Array.isArray(data?.quizzes) ? data.quizzes : [];
};

const buildRemoteQuery = (criteria = {}, fields = []) => {
  const params = new URLSearchParams();
  fields.forEach((field) => {
    if (criteria?.[field] !== undefined && criteria?.[field] !== null && criteria[field] !== '') {
      params.set(field, String(criteria[field]));
    }
  });
  const query = params.toString();
  return query ? `?${query}` : '';
};

const fetchPaginatedCollection = async (endpoint, collection, criteria, fields) => {
  const params = new URLSearchParams(buildRemoteQuery(criteria, fields));
  params.set('batch', '200');
  const items = new Map();
  let offset = 0;
  for (;;) {
    params.set('offset', String(offset));
    const data = await requestJson(`${endpoint}?${params.toString()}`);
    if (!Array.isArray(data?.[collection])) throw new Error('El servidor no devolvió una lista válida.');
    data[collection].forEach(item => { if (item?.id) items.set(item.id, item); });
    // Managed enrollments are a bounded list of assigned courses from the auth service.
    if (data.has_more !== true) return [...items.values()];
    if (!Number.isSafeInteger(data.next_offset) || data.next_offset <= offset || data[collection].length === 0) {
      throw new Error('No se pudo completar la carga del historial. Reintenta.');
    }
    offset = data.next_offset;
  }
};

const fetchRemoteAttempts = async (criteria = {}) => {
  await flushPendingSync('QuizAttempt');
  return fetchPaginatedCollection('/api/attempts', 'attempts', criteria, ['learner_id', 'user_email']);
};

const fetchRemoteEnrollments = async (criteria = {}) => {
  await flushPendingSync('CourseEnrollment');
  return fetchPaginatedCollection('/api/enrollments', 'enrollments', criteria, ['learner_id', 'user_email', 'course_id']);
};

const fetchRemoteAccessCodes = async () => {
  const data = await requestJson('/api/access-codes');
  return Array.isArray(data?.codes) ? data.codes : [];
};

/**
 * @type {{
 *   auth: { me: () => Promise<any>, logout: (redirectUrl?: string) => void, redirectToLogin: (redirectUrl?: string) => void, updateMe: (data: Object) => Promise<any> },
 *   analytics: { track: () => Promise<void>, identify: () => Promise<void> },
 *   appLogs: { logUserInApp: () => Promise<void> },
 *   entities: {
 *     Course: KognocoreEntity,
 *     Folder: KognocoreEntity,
 *     Subject: KognocoreEntity,
 *     Quiz: KognocoreEntity,
 *     QuizSettings: KognocoreEntity,
 *     User: KognocoreEntity,
 *     QuizAttempt: KognocoreEntity,
 *     UserStats: KognocoreEntity,
 *     DeletedItem: KognocoreEntity,
 *     QuizSession: KognocoreEntity,
 *     ExamDate: KognocoreEntity,
 *     CourseEnrollment: KognocoreEntity,
 *     CourseAccessCode: KognocoreEntity,
 *     GameRoom: KognocoreEntity,
 *     Tournament: KognocoreEntity,
 *     Audio: KognocoreEntity,
 *     FeatureUsage: KognocoreEntity,
 *     QuizAnswer: KognocoreEntity,
    Question: KognocoreEntity,
    Resource: KognocoreEntity
 *   },
 *   integrations: any
 * }}
 */
const mockClient = {
  // ... existing mockClient implementation ...

  auth: {
    me: async () => {
      const adminUser = readAdminSession();
      if (adminUser) return adminUser;
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user?.app_metadata?.managed_student) {
        const data = await requestJson('/api/me');
        return data.user;
      }
      if (session?.user) {
        const { data: profile, error } = await supabase
          .from('profiles')
          .select('id, email, full_name, username, role')
          .eq('id', session.user.id)
          .single();
        if (error) throw error;
        return {
          ...profile,
          is_admin: profile.role === 'admin',
          auth_provider: 'supabase'
        };
      }

      const codeToken = localStorage.getItem('kc_token');
      if (codeToken) {
        const response = await fetch('/api/me', {
          headers: { Authorization: `Bearer ${codeToken}` }
        });
        if (response.ok) {
          const data = await response.json();
          const learnerId = getOrCreateLearnerId();
          const alias = getOrCreateStudentAlias();
          return {
            id: `student_${learnerId.slice(0, 8)}`,
            email: `learner+${learnerId}@kognocore.local`,
            full_name: alias,
            username: alias,
            role: 'user',
            is_admin: false,
            courseId: data.courseId,
            learner_id: learnerId,
            auth_provider: 'access_code'
          };
        }
      }

      const error = new Error('Authentication required');
      error.status = 401;
      throw error;
    },
    logout: async (redirectUrl) => {
      localStorage.removeItem('app_mock_token');
      localStorage.removeItem('kc_token');
      localStorage.removeItem('kc_admin_token');
      await supabase.auth.signOut();
      if (redirectUrl) window.location.href = '/login';
    },
    redirectToLogin: (redirectUrl) => {
      window.location.href = '/login';
    },
    updateMe: async (data) => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        const allowed = {
          full_name: data.full_name,
          username: data.username
        };
        Object.keys(allowed).forEach((key) => allowed[key] === undefined && delete allowed[key]);
        const { data: profile, error } = await supabase
          .from('profiles')
          .update(allowed)
          .eq('id', session.user.id)
          .select('id, email, full_name, username, role')
          .single();
        if (error) throw error;
        return profile;
      }

      if (data.username) saveStudentAlias(data.username);
      return { ...(await mockClient.auth.me()), ...data };
    }
  },
  analytics: {
    track: async () => { },
    identify: async () => { }
  },
  appLogs: {
    logUserInApp: async () => { }
  },
  entities: /** @type {any} */ (new Proxy({}, {
    get: (target, entityName) => {
      return {

        list: async (orderBy) => {
          if (entityName === 'User') return sortByField((await requestJson('/api/students')).students, orderBy);
          if (CATALOG_ENTITIES.includes(entityName)) {
            const user = await mockClient.auth.me();
            const local = getItems(entityName);
            if (user.is_admin && !catalogImported.has(entityName)) {
              const subjects = getItems('Subject');
              const folders = getItems('Folder');
              const resolveCourse = (item, seen = new Set()) => {
                if (!item || seen.has(item.id)) return null;
                seen.add(item.id);
                return item.course_id || subjects.find(subject => subject.id === item.subject_id)?.course_id || resolveCourse(folders.find(folder => folder.id === item.parent_id), seen);
              };
              const items = local.map(item => entityName === 'Course' ? item : { ...item, course_id: resolveCourse(item) }).filter(item => entityName === 'Course' || item.course_id);
              try {
                for (let offset = 0; offset < items.length; offset += 500) {
                  await requestJson('/api/catalog', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: entityName, items: items.slice(offset, offset + 500), importOnly: true }) });
                }
                catalogImported.add(entityName);
              } catch (error) {
                // A failed legacy import must not prevent reading existing server data.
                // Keep the local copy so the next attempt can retry without losing it.
                console.error('No se pudo sincronizar el catálogo local:', error.message);
              }
            }
            const { items } = await requestJson('/api/catalog?kind=' + entityName);
            if (!Array.isArray(items)) throw new Error('El servidor no devolvió un catálogo válido.');
            const mergedCatalog = mergeById(items, local);
            if (user.is_admin && catalogImported.has(entityName)) saveItems(entityName, mergedCatalog);
            return sortByField(mergedCatalog, orderBy);
          }

          const viewer = await mockClient.auth.me();
          if ((viewer.is_admin || viewer.role === 'admin') && ['QuizAttempt', 'CourseEnrollment'].includes(entityName)) {
            const remote = entityName === 'QuizAttempt' ? await fetchRemoteAttempts() : await fetchRemoteEnrollments();
            // Preserve unsynced local writes, but base administrative reports on server records.
            saveItems(entityName, mergeById(remote, getItems(entityName).filter(item => item._sync_status === 'pending')));
            return sortByField(remote, orderBy);
          }
          if (viewer.managed_student && ['Quiz', 'QuizAttempt', 'CourseEnrollment'].includes(entityName)) {
            const items = entityName === 'Quiz'
              ? mergeById(await fetchRemoteQuizzes(), getItems('Quiz'))
              : entityName === 'QuizAttempt'
                ? await fetchRemoteAttempts({ learner_id: viewer.learner_id })
                : await fetchRemoteEnrollments();
            return sortByField(items, orderBy);
          }

          if (entityName === 'Quiz') {
            const local = getItems('Quiz');
            try {
              const remote = await fetchRemoteQuizzes();
              const merged = mergeById(remote, local);
              saveItems('Quiz', merged);
              return sortByField(merged, orderBy);
            } catch (_err) {
              return sortByField(local, orderBy);
            }
          }

          if (entityName === 'QuizAttempt') {
            const viewer = await mockClient.auth.me().catch(() => null);
            const local = getItems('QuizAttempt');
            try {
              const remote = await fetchRemoteAttempts();
              if (viewer?.is_admin || viewer?.role === 'admin') {
                return sortByField(remote, orderBy);
              }
              const ownLocal = viewer ? local.filter(item => belongsToUser(item, viewer)) : local;
              const merged = mergeById(remote, ownLocal);
              const othersPending = local.filter(item => item?._sync_status === 'pending' && viewer && !belongsToUser(item, viewer));
              saveItems('QuizAttempt', [...merged, ...othersPending]);
              return sortByField(merged, orderBy);
            } catch (_err) {
              const ownLocal = viewer && !(viewer.is_admin || viewer.role === 'admin') ? local.filter(item => belongsToUser(item, viewer)) : local;
              return sortByField(ownLocal, orderBy);
            }
          }

          if (entityName === 'CourseEnrollment') {
            const local = getItems('CourseEnrollment');
            try {
              const remote = await fetchRemoteEnrollments();
              const merged = mergeById(remote, local);
              saveItems('CourseEnrollment', merged);
              return sortByField(merged, orderBy);
            } catch (_err) {
              return sortByField(local, orderBy);
            }
          }

          if (entityName === 'CourseAccessCode') {
            const local = getItems('CourseAccessCode');
            try {
              const remote = await fetchRemoteAccessCodes();
              const merged = mergeById(remote, local);
              saveItems('CourseAccessCode', merged);
              return sortByField(merged, orderBy);
            } catch (_err) {
              return sortByField(local, orderBy);
            }
          }

          let items = getItems(entityName);
          return sortByField(items, orderBy);
        },
        filter: async (criteria, orderBy) => {
          const viewer = await mockClient.auth.me();
          if ((viewer.is_admin || viewer.role === 'admin') && ['QuizAttempt', 'CourseEnrollment'].includes(entityName)) {
            const remote = entityName === 'QuizAttempt' ? await fetchRemoteAttempts(criteria) : await fetchRemoteEnrollments(criteria);
            return sortByField(remote.filter(item => Object.entries(criteria || {}).every(([key, value]) => item[key] === value)), orderBy);
          }
          if (entityName === 'User' || CATALOG_ENTITIES.includes(entityName) || (viewer.managed_student && ['Quiz', 'QuizAttempt', 'CourseEnrollment'].includes(entityName))) {
            const items = await mockClient.entities[entityName].list(orderBy);
            return items.filter(item => Object.entries(criteria || {}).every(([key, value]) => item[key] === value));
          }
          if (entityName === 'Quiz') {
            const all = await (async () => {
              try {
                const remote = await fetchRemoteQuizzes();
                const local = getItems('Quiz');
                const merged = mergeById(remote, local);
                saveItems('Quiz', merged);
                return merged;
              } catch (_err) {
                return getItems('Quiz');
              }
            })();

            let filtered = all.filter(item => {
              for (const key in criteria) {
                if (item[key] !== criteria[key]) return false;
              }
              return true;
            });
            return sortByField(filtered, orderBy);
          }

          if (entityName === 'QuizAttempt') {
            const all = await (async () => {
              try {
                const remote = await fetchRemoteAttempts(criteria);
                const local = getItems('QuizAttempt');
                const merged = mergeById(remote, local);
                saveItems('QuizAttempt', merged);
                return merged;
              } catch (_err) {
                return getItems('QuizAttempt');
              }
            })();

            const targetEmail = (criteria?.user_email || '').trim().toLowerCase();
            const targetLearner = criteria?.learner_id;

            const filtered = all.filter(item => {
              if (targetEmail || targetLearner) {
                const itemEmail = (item.user_email || '').trim().toLowerCase();
                const itemLearner = item.learner_id;
                const isMatch =
                  (!!targetEmail && !!itemEmail && targetEmail === itemEmail) ||
                  (!!targetLearner && !!itemLearner && String(targetLearner) === String(itemLearner)) ||
                  (!itemEmail && !itemLearner); // include local attempts without identity tag

                if (!isMatch) return false;
              }

              for (const key in criteria) {
                if (key === 'user_email' || key === 'learner_id') continue;
                if (item[key] !== criteria[key]) return false;
              }
              return true;
            });
            return sortByField(filtered, orderBy);
          }

          if (entityName === 'CourseEnrollment') {
            const all = await (async () => {
              try {
                const remote = await fetchRemoteEnrollments(criteria);
                const local = getItems('CourseEnrollment');
                const merged = mergeById(remote, local);
                saveItems('CourseEnrollment', merged);
                return merged;
              } catch (_err) {
                return getItems('CourseEnrollment');
              }
            })();

            let filtered = all.filter(item => {
              for (const key in criteria) {
                if (item[key] !== criteria[key]) return false;
              }
              return true;
            });
            return sortByField(filtered, orderBy);
          }

          if (entityName === 'CourseAccessCode') {
            const all = await (async () => {
              try {
                const remote = await fetchRemoteAccessCodes();
                const local = getItems('CourseAccessCode');
                const merged = mergeById(remote, local);
                saveItems('CourseAccessCode', merged);
                return merged;
              } catch (_err) {
                return getItems('CourseAccessCode');
              }
            })();

            let filtered = all.filter(item => {
              for (const key in criteria) {
                if (item[key] !== criteria[key]) return false;
              }
              return true;
            });
            return sortByField(filtered, orderBy);
          }

          let items = getItems(entityName);
          items = items.filter(item => {
            for (const key in criteria) {
              if (item[key] !== criteria[key]) return false;
            }
            return true;
          });
          return sortByField(items, orderBy);
        },
        get: async (id) => {
          const viewer = await mockClient.auth.me();
          if (entityName === 'User' || CATALOG_ENTITIES.includes(entityName) || (viewer.managed_student && ['Quiz', 'QuizAttempt', 'CourseEnrollment'].includes(entityName))) return (await mockClient.entities[entityName].list()).find(item => item.id === id);
          if (entityName === 'Quiz') {
            const local = getItems('Quiz');
            const localItem = local.find(item => item.id === id);
            try {
              const remote = await fetchRemoteQuizzes();
              const merged = mergeById(remote, local);
              saveItems('Quiz', merged);
              return merged.find(item => item.id === id) || localItem;
            } catch (_err) {
              // ignore
            }
            return localItem;
          }

          if (entityName === 'QuizAttempt') {
            const local = getItems('QuizAttempt');
            const localItem = local.find(item => item.id === id);
            try {
              const remote = await fetchRemoteAttempts();
              const remoteItem = remote.find(item => item.id === id);
              if (remoteItem) {
                const merged = mergeById(remote, local);
                saveItems('QuizAttempt', merged);
                return remoteItem;
              }
            } catch (_err) {
              // ignore
            }
            return localItem;
          }

          const items = getItems(entityName);
          return items.find(item => item.id === id);
        },
        create: async (data) => {
          const items = getItems(entityName);
          const prefix = typeof entityName === 'string' ? entityName.toLowerCase() : 'item';
          const newItem = {
            id: `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            created_date: new Date().toISOString(),
            ...data
          };

          const config = REMOTE_ENTITIES[entityName] || (CATALOG_ENTITIES.includes(entityName) ? { offline: false } : null);
          if (config?.offline) {
            const pendingItem = { ...newItem, _sync_status: 'pending', _sync_operation: 'create' };
            saveItems(entityName, [...getItems(entityName), pendingItem]);
            persistRemoteEntity(entityName, newItem, 'create').then(() => {
              saveItems(entityName, getItems(entityName).map(item =>
                JSON.stringify(item) === JSON.stringify(pendingItem) ? newItem : item));
            }).catch(() => { /* The pending record is retried on the next sync. */ });
            return pendingItem;
          }
          if (config) {
            try {
              await persistRemoteEntity(entityName, newItem, 'create');
            } catch (error) {
              if (!config.offline) throw error;
              const pendingItem = {
                ...newItem,
                _sync_status: 'pending',
                _sync_operation: 'create',
                _sync_error: error.message
              };
              items.push(pendingItem);
              saveItems(entityName, items);
              return pendingItem;
            }
          }

          items.push(newItem);
          saveItems(entityName, items);
          return newItem;
        },
        update: async (id, data) => {
          const items = getItems(entityName);
          let index = items.findIndex(item => String(item.id) === String(id));
          const config = REMOTE_ENTITIES[entityName] || (CATALOG_ENTITIES.includes(entityName) ? { offline: false } : null);

          // Recover an attempt that only has a saved quiz session, for example
          // after an older client failed while creating its identity record.
          if (index === -1 && entityName === 'QuizAttempt' && data.quiz_id && (data.learner_id || data.user_email)) {
            items.push({ id, created_date: new Date().toISOString() });
            index = items.length - 1;
          }

          // When localStorage is full (e.g. >5MB of quizzes), a remote item may not be in
          // the local cache. Resolve it from remote or update directly on the server instead
          // of throwing "Item not found".
          if (index === -1 && config) {
            let baseItem = null;
            if (CATALOG_ENTITIES.includes(entityName)) {
              try {
                const remoteCatalog = await requestJson(`/api/catalog?kind=${encodeURIComponent(entityName)}`);
                const list = Array.isArray(remoteCatalog?.items) ? remoteCatalog.items : [];
                baseItem = list.find(item => String(item.id) === String(id)) || null;
              } catch (_err) { /* fall back to direct payload */ }
            }
            const nextItem = cleanRemoteItem({
              ...(baseItem || {}),
              ...data,
              id,
              updated_date: new Date().toISOString()
            });
            const response = await persistRemoteEntity(entityName, nextItem, 'update');
            const savedItem = response?.quiz || response?.attempt || response?.enrollment || response?.item || nextItem;
            saveItems(entityName, [...items, savedItem]);
            return savedItem;
          }

          if (index !== -1) {
            const nextItem = cleanRemoteItem({
              ...items[index],
              ...data,
              id,
              updated_date: new Date().toISOString()
            });

            if (config) {
              // Persist the new state locally before waiting for the network. A
              // student can close or reload the page immediately after answering,
              // and the remote request must not be the only copy of that progress.
              items[index] = config.offline ? { ...nextItem, _sync_status: 'pending', _sync_operation: 'update' } : nextItem;
              saveItems(entityName, items);
              try {
                await persistRemoteEntity(entityName, nextItem, 'update');
              } catch (error) {
                if (!config.offline) throw error;
                const pendingItem = {
                  ...nextItem,
                  _sync_status: 'pending',
                  _sync_operation: 'update',
                  _sync_error: error.message
                };
                saveItems(entityName, getItems(entityName).map(item =>
                  String(item.id) === String(id) && JSON.stringify(cleanRemoteItem(item)) === JSON.stringify(nextItem) ? pendingItem : item));
                return pendingItem;
              }
            }

            const latest = getItems(entityName);
            const latestIndex = latest.findIndex(item => String(item.id) === String(id));
            if (latestIndex >= 0 && JSON.stringify(cleanRemoteItem(latest[latestIndex])) === JSON.stringify(nextItem)) {
              latest[latestIndex] = nextItem;
              saveItems(entityName, latest);
            }
            return nextItem;
          }
          throw new Error('Item not found');
        },
        delete: async (id) => {
          let items = getItems(entityName);
          const initialLength = items.length;
          items = items.filter(item => String(item.id) !== String(id));
          const config = REMOTE_ENTITIES[entityName] || (CATALOG_ENTITIES.includes(entityName) ? { offline: false } : null);
          if (items.length !== initialLength || config) {
            if (config) {
              try {
                await deleteRemoteEntity(entityName, id);
              } catch (error) {
                if (!config.offline) throw error;
                queuePendingDelete(entityName, id);
              }
            }

            if (items.length !== initialLength) saveItems(entityName, items);
            return { success: true };
          }
          throw new Error('Item not found');
        },
        // Support for special Query syntax used in some places if needed, 
        // essentially maps to list/filter/find
        Query: (queryEntity) => ({
          where: () => ({
            orderBy: () => ({
              find: async () => getItems(entityName)
            }),
            find: async () => getItems(entityName)
          }),
          find: async () => getItems(entityName)
        })
      };
    }
  })),
  integrations: {
    Core: {
      InvokeLLM: async () => ({ result: 'Mock LLM Response' }),
      SendEmail: async () => ({ success: true }),
      GenerateImage: async () => ({ url: 'https://via.placeholder.com/150' }),
      UploadFile: async () => ({ url: 'https://via.placeholder.com/150' }),
      ExtractDataFromUploadedFile: async () => ({ data: {} }),
      SendSMS: async () => ({ success: true })
    }
  }
};

export const client = mockClient;
