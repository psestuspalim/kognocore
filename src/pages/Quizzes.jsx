import { folderBelongsToContainer } from '@/lib/folder-membership';
import { correctAnswerText } from '@/lib/answer-report';
import { selfCorrectAnswer } from '@/lib/answer-correction';
import { motorAnatomia } from '@/lib/normalizador';
import { normalizeQuizQuestion } from '@/lib/quiz-normalization';
import { quizBelongsToSubject } from '@/lib/quiz-membership';
import { prepareQuizImport } from '@/lib/quiz-import';
import { sortCatalogItems, filterQuizCatalog, catalogDescendants, getCatalogPath, parseCatalogDropTarget, reorderCatalogItems } from '@/lib/quiz-catalog';
import { sessionKey, shuffleAnswerOptions, summarizeQuizProgress } from '@/lib/quiz-progress';
import { useState, useEffect, useRef } from 'react';
import { client } from '@/api/client';
import { getFolderColor } from '@/utils/folderColors';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/AuthContext';
import LogoutButton from '@/components/auth/LogoutButton';
import { getOrCreateStudentAlias, getOrCreateLearnerId } from '@/lib/learner-id';
import { Plus, ArrowLeft, BookOpen, FolderPlus, Folder, Upload, Video, X, FolderInput, FolderTree, TrendingUp, Shield } from 'lucide-react';
import { Link } from 'react-router-dom';
import { contentPath, parseContentKey } from '@/lib/content-organization';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { buildContainers } from '../components/utils/contentTree';
import { moveItemsInBackend } from '../components/utils/moveItems';
import { fromCompactFormat, isCompactFormat } from '../components/utils/quizFormats';
import { DragDropContext } from '@hello-pangea/dnd';
import DraggableItem from '../components/dnd/DraggableItem';
import DroppableArea from '../components/dnd/DroppableArea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import FileUploader from '../components/quiz/FileUploader';

import QuizEditor from '../components/quiz/QuizEditor';
import QuestionView from '../components/quiz/QuestionView';
import ResultsView from '../components/quiz/ResultsView';
import ReportQuestionButton from '../components/quiz/ReportQuestionButton';
import QuizTemplatePanel from '../components/quiz/QuizTemplatePanel';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { questionIdentity } from '@/lib/question-review';
import SubjectCard from '../components/quiz/SubjectCard';
import SubjectEditor from '../components/quiz/SubjectEditor';
import UsernamePrompt from '../components/quiz/UsernamePrompt';
import FolderCard from '../components/quiz/FolderCard';
import FolderEditor from '../components/quiz/FolderEditor';
import CourseCard from '../components/course/CourseCard';
import CourseEditor from '../components/course/CourseEditor';
import QuizListItem from '../components/quiz/QuizListItem';
import ResourceCard from '../components/resources/ResourceCard';
import ResourceEditor from '../components/resources/ResourceEditor';
import ResourceViewer from '../components/resources/ResourceViewer';


import AdminMenu from '../components/admin/AdminMenu';
import useQuizSettings from '../components/quiz/useQuizSettings';
import SwipeQuizMode from '../components/quiz/SwipeQuizMode';
import FileExplorer from '../components/explorer/FileExplorer';
import CourseJoinModal from '../components/course/CourseJoinModal';
import ResumeQuizModal from '../components/quiz/ResumeQuizModal';

// --- Top-Level Helpers ---
function normalizeId(value) {
  return value === null || value === undefined ? null : String(value).trim();
}

function sameId(left, right) {
  const l = normalizeId(left);
  const r = normalizeId(right);
  return !!l && !!r && l === r;
}

const LOCAL_STORAGE_SESSION_KEY = 'kc_active_quiz_session';

function saveActiveQuizSession(data, currentUser = null) {
  try {
    if (!data?.selectedQuiz || !Array.isArray(data.selectedQuiz.questions)) return;

    const lightweightQuestions = data.selectedQuiz.questions.map(q => ({
      ...q,
      id: q.id,
      question: q.question || q.text,
      imageUrl: q.imageUrl,
      hint: q.hint,
      serie: q.serie,
      type: q.type,
      answerOptions: (q.answerOptions || q.options || []).map(opt => ({
        id: opt.id,
        text: typeof opt === 'string' ? opt : (opt.text || opt.value || ''),
        isCorrect: Boolean(opt.isCorrect || opt.c),
        rationale: opt.rationale || opt.r || ''
      })),
      justificacion: q.justificacion || q.justificación || q.feedback || q.explanation || q.rationale || ''
    }));

    const payload = {
      userEmail: currentUser?.email || '',
      learnerId: currentUser?.learner_id || '',
      quizId: data.selectedQuiz.id,
      quizTitle: data.selectedQuiz.title || data.selectedQuiz.m?.t || 'Cuestionario',
      attemptId: data.currentAttemptId || null,
      sessionId: data.currentSessionId || null,
      currentQuestionIndex: data.currentQuestionIndex || 0,
      score: data.score || 0,
      wrongAnswers: (data.wrongAnswers || []).map(wa => ({
        ...wa,
        question: wa.question,
        selected_answer: wa.selected_answer,
        correct_answer: wa.correct_answer,
        response_time: wa.response_time,
        explanation: wa.explanation || wa.justificacion || wa.rationale || '',
        difficulty: wa.difficulty
      })),
      correctAnswers: (data.correctAnswers || []).map(ca => ({
        ...ca,
        question: ca.question,
        selected_answer: ca.selected_answer,
        explanation: ca.explanation || ca.justificacion || ca.rationale || '',
        difficulty: ca.difficulty
      })),
      answerLog: (data.answerLog || []).map(al => ({
        ...al,
        question: al.question,
        selected_answer: al.selected_answer,
        correct_answer: al.correct_answer,
        is_correct: al.is_correct,
        response_time: al.response_time,
        explanation: al.explanation || al.justificacion || al.rationale || '',
        difficulty: al.difficulty
      })),
      markedQuestions: Array.from(data.markedQuestions || []),
      responseTimes: data.responseTimes || [],
      deckType: data.deckType || 'all',
      lightweightQuiz: {
        id: data.selectedQuiz.id,
        title: data.selectedQuiz.title || 'Cuestionario',
        subject_id: data.selectedQuiz.subject_id,
        questions: lightweightQuestions
      },
      updatedAt: new Date().toISOString()
    };

    localStorage.setItem(sessionKey(currentUser, payload.quizId), JSON.stringify(payload));
  } catch (e) {
    console.error('⚠️ Error guardando sesión activa en localStorage:', e);
  }
}

function clearActiveQuizSession(user, quizId) {
  try {
    localStorage.removeItem(sessionKey(user, quizId));
    const legacy = JSON.parse(localStorage.getItem(LOCAL_STORAGE_SESSION_KEY) || 'null');
    if (legacy && String(legacy.quizId) === String(quizId)) localStorage.removeItem(LOCAL_STORAGE_SESSION_KEY);
  } catch (e) { /* ignore */ }
}

function getActiveQuizSession(user, quizId) {
  try {
    const raw = localStorage.getItem(sessionKey(user, quizId));
    if (raw) return JSON.parse(raw);
    const legacy = JSON.parse(localStorage.getItem(LOCAL_STORAGE_SESSION_KEY) || 'null');
    const identity = user?.learner_id || user?.email;
    return legacy && (legacy.learnerId || legacy.userEmail) === identity && sameId(legacy.quizId, quizId) ? legacy : null;
  } catch {
    return null;
  }
}

function normalizeOptionText(option) {
  if (typeof option === 'string') return option.trim();
  if (!option || typeof option !== 'object') return '';
  return String(
    option.text ??
    option.answerText ??
    option.value ??
    option.v ??
    option.t ??
    option.label ??
    ''
  ).trim();
}

function normalizeQuestionOptions(question) {
  let rawOptions = [];

  if (Array.isArray(question?.answerOptions)) rawOptions = question.answerOptions;
  else if (Array.isArray(question?.options)) rawOptions = question.options;
  else if (question?.options && typeof question.options === 'object') {
    rawOptions = Object.entries(question.options).map(([key, value]) => ({
      label: key,
      text: value
    }));
  }

  const answerOptions = rawOptions
    .map((opt, idx) => {
      const text = normalizeOptionText(opt);
      if (!text) return null;
      return {
        id: String(opt?.id ?? idx),
        text,
        isCorrect: Boolean(opt?.isCorrect ?? opt?.c),
        rationale: opt?.rationale ?? opt?.r ?? '',
        errorType: opt?.errorType ?? opt?.et ?? ''
      };
    })
    .filter(Boolean);

  return {
    ...question,
    answerOptions
  };
}

function restoreQuizFromSavedSession(savedSession, availableQuizzes = []) {
  if (!savedSession) return null;

  let quizCandidate = null;

  if (savedSession.lightweightQuiz && Array.isArray(savedSession.lightweightQuiz.questions) && savedSession.lightweightQuiz.questions.length > 0) {
    quizCandidate = savedSession.lightweightQuiz;
  } else if (savedSession.selectedQuiz && Array.isArray(savedSession.selectedQuiz.questions) && savedSession.selectedQuiz.questions.length > 0) {
    quizCandidate = savedSession.selectedQuiz;
  } else if (Array.isArray(availableQuizzes) && availableQuizzes.length > 0) {
    const baseQuiz = availableQuizzes.find(q => sameId(q.id, savedSession.quizId));
    if (baseQuiz) {
      if (baseQuiz.q && Array.isArray(baseQuiz.q) && baseQuiz.q.length > 0) {
        const parsedQ = baseQuiz.q.map(q => typeof q === 'string' ? JSON.parse(q) : q);
        quizCandidate = fromCompactFormat({ m: baseQuiz.m || { t: baseQuiz.title, s: baseQuiz.description, v: 'cQ-v2', c: parsedQ.length }, q: parsedQ });
      } else if (baseQuiz.questions && baseQuiz.questions.length > 0) {
        quizCandidate = baseQuiz;
      }
    }
  }

  if (quizCandidate && Array.isArray(quizCandidate.questions) && quizCandidate.questions.length > 0) {
    return {
      ...quizCandidate,
      questions: quizCandidate.questions.map(normalizeQuestionOptions)
    };
  }

  return null;
}

export default function QuizzesPage() {
  const { user: authUser } = useAuth();
  const [view, setView] = useState('home');
  const [selectedCourse, setSelectedCourse] = useState(null); // resolved after queries load
  const [selectedSubject, setSelectedSubject] = useState(null); // resolved after queries load
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogStatus, setCatalogStatus] = useState('all');
  const [catalogSort, setCatalogSort] = useState('course');

  const [selectedQuiz, setSelectedQuiz] = useState(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [deckType, setDeckType] = useState('all');
  const [wrongAnswers, setWrongAnswers] = useState([]);
  const [correctAnswers, setCorrectAnswers] = useState([]);
  const [answerLog, setAnswerLog] = useState([]);
  const [markedQuestions, setMarkedQuestions] = useState(new Set());
  const [responseTimes, setResponseTimes] = useState([]);
  const [currentAttemptId, setCurrentAttemptId] = useState(null);
  const [currentSessionId, setCurrentSessionId] = useState(null);


  const [resumeModalState, setResumeModalState] = useState({
    open: false,
    quiz: null,
    questionCount: 0,
    selectedDeck: 'all',
    quizAttempts: [],
    savedSession: null,
    activeAttempt: null,
    currentQuestion: 1,
    totalQuestions: 1,
    score: 0
  });

  const [showUploader, setShowUploader] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);

  const [editingQuiz, setEditingQuiz] = useState(null);
  const [editingSubject, setEditingSubject] = useState(null);
  const [editingFolder, setEditingFolder] = useState(null);
  const [editingCourse, setEditingCourse] = useState(null);
  const [currentFolderId, setCurrentFolderId] = useState(null);

  const [showBulkUploader, setShowBulkUploader] = useState(false);
  const [swipeMode, setSwipeMode] = useState(false);
  const [questionStartTime, setQuestionStartTime] = useState(Date.now());

  // Dialogs
  const [showCourseDialog, setShowCourseDialog] = useState(false);
  const [showSubjectDialog, setShowSubjectDialog] = useState(false);
  const [showFolderDialog, setShowFolderDialog] = useState(false);
  const [showAIGenerator, setShowAIGenerator] = useState(false);
  const [explorerMode, setExplorerMode] = useState(false);
  const [newItem, setNewItem] = useState({ name: '', description: '', color: '#6366f1' });
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showGlobalUploaderDialog, setShowGlobalUploaderDialog] = useState(false);
  const [importDestination, setImportDestination] = useState(null);
  const [movingQuiz, setMovingQuiz] = useState(null);
  const [moveTargetKey, setMoveTargetKey] = useState('');
  const [isMovingQuiz, setIsMovingQuiz] = useState(false);

  // Resource states
  const [showResourceEditor, setShowResourceEditor] = useState(false);
  const [editingResource, setEditingResource] = useState(null);
  const [viewingResource, setViewingResource] = useState(null);
  const [activeTab, setActiveTab] = useState('quizzes'); // 'quizzes' or 'resources'

  useEffect(() => {
    setCatalogSearch('');
    setCatalogStatus('all');
  }, [selectedCourse?.id, selectedSubject?.id, currentFolderId]);

  const queryClient = useQueryClient();
  const startingQuizRef = useRef(false);
  const quizRunRef = useRef(0);
  const pendingQuizExitRef = useRef(null);
  const openedEditorLinkRef = useRef(null);

  // --- Queries (declared before effects) ---
  const { data: courses = [], isPending: coursesLoading, error: coursesError, refetch: reloadCourses } = useQuery({
    queryKey: ['courses', authUser?.id],
    queryFn: () => client.entities.Course.list('order'),
    enabled: !!authUser,
  });

  const { data: enrollments = [] } = useQuery({
    queryKey: ['enrollments', currentUser?.email],
    queryFn: () => client.entities.CourseEnrollment.filter({
      user_email: currentUser?.email,
      status: 'approved'
    }),
    enabled: !!currentUser?.email && currentUser?.role !== 'admin'
  });

  const { data: subjects = [] } = useQuery({
    queryKey: ['subjects'],
    queryFn: () => client.entities.Subject.list('order'),
  });

  const { data: folders = [] } = useQuery({
    queryKey: ['folders'],
    queryFn: () => client.entities.Folder.list('order'),
  });

  const { data: quizzes = [] } = useQuery({
    queryKey: ['quizzes'],
    queryFn: () => client.entities.Quiz.list('-created_date'),
  });

  const { data: resources = [] } = useQuery({
    queryKey: ['resources'],
    queryFn: () => client.entities.Resource.list('-created_date'),
  });

  const { data: attempts = [] } = useQuery({
    queryKey: ['attempts', currentUser?.learner_id || currentUser?.email],
    queryFn: () => {
      if (currentUser?.learner_id) {
        return client.entities.QuizAttempt.filter({ learner_id: currentUser.learner_id }, '-created_date');
      }
      return client.entities.QuizAttempt.filter({ user_email: currentUser?.email }, '-created_date');
    },
    enabled: !!(currentUser?.learner_id || currentUser?.email),
  });

  const { data: allUsers = [] } = useQuery({
    queryKey: ['all-users'],
    queryFn: () => client.entities.User.list(),
    enabled: currentUser?.role === 'admin',
  });

  // Quiz settings hook
  const { settings: quizSettings } = useQuizSettings(
    selectedQuiz?.id,
    selectedSubject?.id,
    currentFolderId,
    selectedCourse?.id
  );

  // --- Effects ---
  useEffect(() => {
    if (authUser) {
      setCurrentUser(authUser);
      return;
    }

    const loadUser = async () => {
      try {
        const user = await client.auth.me();
        setCurrentUser(user);
      } catch (error) {
        console.error('Error loading user:', error);
      }
    };
    loadUser();
  }, [authUser]);

  // Navigation restore removed — always start at home on page load

  const handleMarkForReview = (question, isMarked) => {
    let nextSet;
    setMarkedQuestions(prev => {
      nextSet = new Set(prev);
      if (isMarked) {
        nextSet.add(question.id || question.question);
      } else {
        nextSet.delete(question.id || question.question);
      }
      return nextSet;
    });

    if (selectedQuiz) {
      saveActiveQuizSession({
        selectedQuiz,
        currentQuestionIndex,
        score,
        wrongAnswers,
        correctAnswers,
        answerLog,
        markedQuestions: nextSet,
        responseTimes,
        currentAttemptId,
        currentSessionId,
        deckType
      }, currentUser);
    }

    if (isMarked) {
      toast.success("Pregunta marcada para revisar", { duration: 1500 });
    }
  };

  const isAdmin = currentUser?.role === 'admin';
  const isProfessor = currentUser?.role === 'professor';
  const canEdit = isAdmin || isProfessor;
  const hasKcToken = typeof window !== 'undefined' && !!window.localStorage.getItem('kc_token');
  const isLearnerRole = currentUser?.role === 'student' || currentUser?.role === 'user';
  const isServerCodeSession = isLearnerRole && hasKcToken && !!currentUser?.courseId;
  const isDirectCodeSession = isLearnerRole && currentUser?.loginMode === 'direct-code';
  const hasApprovedEnrollments = enrollments.length > 0;
  const userCourseId = normalizeId(currentUser?.courseId);
  const hasCourseIdMatch = !!(userCourseId && courses.some(c => c?.id && sameId(c.id, userCourseId)));
  const fallbackCourseId = hasCourseIdMatch ? currentUser.courseId : null;

  const getFolderHierarchyContext = (folderId) => {
    if (!folderId) return { course_id: null, subject_id: null };

    let cursor = folders.find((f) => sameId(f.id, folderId));
    let safety = 0;
    let courseId = null;
    let subjectId = null;

    while (cursor && safety < 30) {
      if (!courseId && cursor.course_id) courseId = cursor.course_id;
      if (!subjectId && cursor.subject_id) subjectId = cursor.subject_id;
      if (!cursor.parent_id) break;
      cursor = folders.find((f) => sameId(f.id, cursor.parent_id));
      safety += 1;
    }

    if (!courseId && subjectId) {
      const subj = subjects.find((s) => sameId(s.id, subjectId));
      if (subj?.course_id) courseId = subj.course_id;
    }

    return { course_id: courseId || null, subject_id: subjectId || null };
  };

  const buildSubjectPayload = (data) => {
    const payload = { ...data };

    if (currentFolderId) {
      const ctx = getFolderHierarchyContext(currentFolderId);
      payload.folder_id = currentFolderId;
      payload.subject_id = null;
      payload.course_id = ctx.course_id || selectedCourse?.id || payload.course_id || null;
      return payload;
    }

    payload.folder_id = null;
    payload.course_id = selectedCourse?.id || payload.course_id || null;
    payload.subject_id = null;
    return payload;
  };

  const buildFolderPayload = (data) => {
    const payload = { ...data };
    const parentId = payload.parent_id || currentFolderId || null;

    if (parentId) {
      const ctx = getFolderHierarchyContext(parentId);
      payload.parent_id = parentId;
      payload.course_id = ctx.course_id || selectedCourse?.id || payload.course_id || null;
      payload.subject_id = payload.subject_id || ctx.subject_id || selectedSubject?.id || null;
      return payload;
    }

    if (payload.subject_id) {
      const subject = subjects.find((s) => sameId(s.id, payload.subject_id));
      payload.course_id = subject?.course_id || selectedCourse?.id || payload.course_id || null;
      payload.parent_id = null;
      return payload;
    }

    payload.parent_id = null;
    payload.subject_id = null;
    payload.course_id = selectedCourse?.id || payload.course_id || null;
    return payload;
  };

  const inferSubjectId = (quizData) => {
    const txt = `${quizData.title || ''} ${quizData.subject || ''} ${quizData.description || ''} ${JSON.stringify(quizData.questions || []).slice(0, 2000)}`.toLowerCase();
    if (txt.includes('pediatr') || txt.includes('niño') || txt.includes('neonato') || txt.includes('lactante')) return 'subj_pediatria';
    if (txt.includes('cirug') || txt.includes('quirúrg') || txt.includes('apendic') || txt.includes('hernia')) return 'subj_cirugia_gen';
    if (txt.includes('ginec') || txt.includes('obstet') || txt.includes('embaraz') || txt.includes('parto') || txt.includes('gyo')) return 'subj_ginecologia_obs';
    if (txt.includes('simulad') || txt.includes('simulacro') || txt.includes('mega')) return 'subj_simuladores';
    return 'subj_med_interna';
  };

  const buildQuizPayload = (data) => {
    const payload = { ...data };

    if (currentFolderId) {
      const ctx = getFolderHierarchyContext(currentFolderId);
      payload.folder_id = currentFolderId;
      payload.subject_id = payload.subject_id || ctx.subject_id || inferSubjectId(payload);
      payload.course_id = payload.course_id || ctx.course_id || selectedCourse?.id || 'course_enarm2026';
      return payload;
    }

    if (selectedSubject?.id) {
      payload.subject_id = selectedSubject.id;
      payload.course_id = payload.course_id || selectedSubject.course_id || selectedCourse?.id || 'course_enarm2026';
      payload.folder_id = null;
      return payload;
    }

    if (!payload.subject_id) {
      payload.subject_id = inferSubjectId(payload);
    }
    payload.course_id = payload.course_id || selectedCourse?.id || 'course_enarm2026';
    return payload;
  };

  const openQuizImporter = (type, item) => {
    if (!isAdmin) return;
    const folderId = type === 'folder' ? item.id : type ? null : currentFolderId;
    const subject = type === 'subject' ? item : type ? null : selectedSubject;
    const course = type === 'course' ? item : type ? null : selectedCourse;
    const context = getFolderHierarchyContext(folderId);
    setImportDestination({
      name: item?.name || folders.find((folder) => sameId(folder.id, folderId))?.name || subject?.name || course?.name || 'Directorio general',
      folder_id: folderId || null,
      subject_id: folderId ? context.subject_id : subject?.id || null,
      course_id: context.course_id || subject?.course_id || course?.id || null
    });
    setShowGlobalUploaderDialog(true);
  };

  // Mutations
  const createCourseMutation = useMutation({
    mutationFn: (data) => client.entities.Course.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['courses'] });
      setShowCourseDialog(false);
      setNewItem({ name: '', description: '', color: '#6366f1' });
    },
  });

  const updateCourseMutation = useMutation({
    mutationFn: ({ id, data }) => client.entities.Course.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['courses'] });
      setEditingCourse(null);
    },
  });

  const deleteCourseMutation = useMutation({
    mutationFn: (id) => client.entities.Course.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['courses'] }),
  });

  const createSubjectMutation = useMutation({
    mutationFn: (data) => client.entities.Subject.create(buildSubjectPayload(data)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subjects'] });
      setShowSubjectDialog(false);
      setNewItem({ name: '', description: '', color: '#6366f1' });
    },
  });

  const updateSubjectMutation = useMutation({
    mutationFn: ({ id, data }) => client.entities.Subject.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subjects'] });
      setEditingSubject(null);
    },
  });

  const deleteSubjectMutation = useMutation({
    mutationFn: (id) => client.entities.Subject.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['subjects'] }),
  });

  const createFolderMutation = useMutation({
    mutationFn: (data) => {
      // Asignar color automáticamente basado en el número de carpetas existentes
      const folderCount = folders.length;
      const folderData = {
        ...buildFolderPayload(data),
        color: data.color || getFolderColor(folderCount)
      };
      return client.entities.Folder.create(folderData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['folders'] });
      setShowFolderDialog(false);
      setNewItem({ name: '', description: '', color: '' });
    },
  });

  const updateFolderMutation = useMutation({
    mutationFn: ({ id, data }) => client.entities.Folder.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['folders'] });
      setEditingFolder(null);
    },
  });

  const deleteFolderMutation = useMutation({
    mutationFn: (id) => client.entities.Folder.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['folders'] }),
  });

  const createQuizMutation = useMutation({
    mutationFn: (data) => client.entities.Quiz.create(buildQuizPayload(data)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quizzes'] });
      setShowUploader(false);
      setEditingQuiz(null);
    },
  });

  const updateQuizMutation = useMutation({
    mutationFn: ({ id, data }) => client.entities.Quiz.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quizzes'] });
      setEditingQuiz(null);
    },
  });

  const deleteQuizMutation = useMutation({
    mutationFn: (id) => client.entities.Quiz.delete(id),
    onSuccess: (_, deletedId) => {
      queryClient.invalidateQueries({ queryKey: ['quizzes'] });
      const savedSession = getActiveQuizSession(currentUser, deletedId);
      if (savedSession && sameId(savedSession.quizId, deletedId)) {
        clearActiveQuizSession(currentUser, deletedId);
      }
      if (selectedQuiz && sameId(selectedQuiz.id, deletedId)) {
        setSelectedQuiz(null);
        if (view === 'quiz') setView('home');
      }
    },
  });

  const createResourceMutation = useMutation({
    mutationFn: (data) => client.entities.Resource.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      setShowResourceEditor(false);
      setEditingResource(null);
    },
  });

  const updateResourceMutation = useMutation({
    mutationFn: ({ id, data }) => client.entities.Resource.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      setShowResourceEditor(false);
      setEditingResource(null);
    },
  });

  const deleteResourceMutation = useMutation({
    mutationFn: (id) => client.entities.Resource.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['resources'] }),
  });

  // Bulk delete handlers
  const handleBulkDeleteCourses = async (ids) => {
    for (const id of ids) {
      await client.entities.Course.delete(id);
    }
    queryClient.invalidateQueries({ queryKey: ['courses'] });
  };

  const handleBulkDeleteFolders = async (ids) => {
    for (const id of ids) {
      await client.entities.Folder.delete(id);
    }
    queryClient.invalidateQueries({ queryKey: ['folders'] });
  };

  const handleBulkDeleteSubjects = async (ids) => {
    for (const id of ids) {
      await client.entities.Subject.delete(id);
    }
    queryClient.invalidateQueries({ queryKey: ['subjects'] });
  };

  const handleUpdateCourse = async (id, data) => {
    await client.entities.Course.update(id, data);
    queryClient.invalidateQueries({ queryKey: ['courses'] });
  };

  const handleUpdateFolder = async (id, data) => {
    await client.entities.Folder.update(id, data);
    queryClient.invalidateQueries({ queryKey: ['folders'] });
  };

  const handleUpdateSubject = async (id, data) => {
    await client.entities.Subject.update(id, data);
    queryClient.invalidateQueries({ queryKey: ['subjects'] });
  };

  // Drag and drop handler
  const handleDragEnd = async (result) => {
    const { draggableId, destination, source, type } = result;

    if (!destination) return;
    if (destination.droppableId === source.droppableId && destination.index === source.index) return;

    const target = parseCatalogDropTarget(destination.droppableId);
    try {
      if (destination.droppableId === source.droppableId) {
        const siblings = type === 'COURSE' ? visibleCourses : type === 'FOLDER' ? currentCourseFolders
          : type === 'SUBJECT' ? currentFolderSubjects : subjectQuizzes;
        const entity = type === 'COURSE' ? client.entities.Course : type === 'FOLDER' ? client.entities.Folder
          : type === 'SUBJECT' ? client.entities.Subject : client.entities.Quiz;
        for (const item of reorderCatalogItems(siblings, draggableId, destination.index)) {
          await entity.update(item.id, { order: item.order });
        }
      } else {
        await moveItemsInBackend([{ id: draggableId, type: type.toLowerCase() }], target.id, target.type, {
          containers: buildContainers(courses, folders, subjects), quizzes,
          updateFolder: params => updateFolderMutation.mutateAsync(params),
          updateSubject: params => updateSubjectMutation.mutateAsync(params),
          updateQuiz: params => updateQuizMutation.mutateAsync(params)
        });
      }
    } catch (error) {
      toast.error(error.message || 'No se pudo reorganizar el contenido.');
    }

    queryClient.invalidateQueries({ queryKey: ['courses'] });
    queryClient.invalidateQueries({ queryKey: ['folders'] });
    queryClient.invalidateQueries({ queryKey: ['subjects'] });
    queryClient.invalidateQueries({ queryKey: ['quizzes'] });
  };

  const saveAttemptMutation = useMutation({
    mutationFn: (data) => client.entities.QuizAttempt.create(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['attempts'] })
  });

  const updateAttemptMutation = useMutation({
    scope: { id: 'quiz-attempt-writes' },
    mutationFn: ({ id, data }) => client.entities.QuizAttempt.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['attempts'] })
  });

  const buildAttemptIdentity = () => ({
    user_email: currentUser?.email || '',
    username: currentUser?.username || 'Estudiante',
    learner_id: currentUser?.learner_id || getOrCreateLearnerId()
  });





  const updateUsernameMutation = useMutation({
    mutationFn: (username) => client.auth.updateMe({ username }),
    onSuccess: (updatedUser) => setCurrentUser(updatedUser),
  });

  // Visibility helpers
  const canUserAccess = (item, parentItem = null) => {
    if (!item) return false;
    if (isAdmin || isProfessor) return true;
    if (item.is_hidden) return false;

    if (item.visibility === 'specific' && Array.isArray(item.allowed_users) && item.allowed_users.length > 0) {
      return item.allowed_users.includes(currentUser?.email);
    }

    if (item.visibility === 'inherit' && parentItem) {
      return canUserAccess(parentItem);
    }

    return true;
  };

  const catalogContainers = buildContainers(courses, folders, subjects);
  const accessibleContainers = catalogContainers.filter(node =>
    getCatalogPath(node.id, catalogContainers).every(parent => canUserAccess(parent)));
  const accessibleIds = new Set(accessibleContainers.map(node => String(node.id)));
  const existingFolderIds = new Set(folders.filter(f => f?.id).map(f => String(f.id)));
  const existingSubjectIds = new Set(subjects.filter(s => s?.id).map(s => String(s.id)));
  const quizOwner = quiz => existingFolderIds.has(String(quiz.folder_id)) ? quiz.folder_id
    : existingSubjectIds.has(String(quiz.subject_id)) ? quiz.subject_id : quiz.course_id;
  const visibleQuizzes = quizzes.filter(quiz => quiz?.id && canUserAccess(quiz) &&
    (quizOwner(quiz) == null || accessibleIds.has(String(quizOwner(quiz)))));
  const visibleCourses = sortCatalogItems(courses.filter(c => c?.id && accessibleIds.has(String(c.id))));
  const unassignedSubjects = subjects.filter(s => s?.id && !s.course_id && accessibleIds.has(String(s.id)));
  const currentCourseSubjects = selectedCourse
    ? sortCatalogItems(subjects.filter(s => s?.id && sameId(s.course_id, selectedCourse.id) && accessibleIds.has(String(s.id))))
    : [];
  const currentCourseFolders = sortCatalogItems(folders.filter(f =>
    folderBelongsToContainer(f, currentFolderId ? 'folder' : 'course', currentFolderId || selectedCourse?.id) &&
    accessibleIds.has(String(f.id))));
  const subjectFolders = sortCatalogItems(folders.filter(f =>
    folderBelongsToContainer(f, 'subject', selectedSubject?.id) && accessibleIds.has(String(f.id))));
  const currentFolderQuizzes = filterQuizCatalog(visibleQuizzes.filter(q => currentFolderId
    ? sameId(q.folder_id, currentFolderId)
    : selectedCourse && sameId(q.course_id, selectedCourse.id) && !existingFolderIds.has(String(q.folder_id)) && !existingSubjectIds.has(String(q.subject_id))), { sort: catalogSort });
  const currentFolderSubjects = currentFolderId
    ? sortCatalogItems(subjects.filter(s => s?.id && sameId(s.folder_id, currentFolderId) && accessibleIds.has(String(s.id))))
    : currentCourseSubjects.filter(s => !s.folder_id);

  const isFiledInFolder = (quiz) => quiz.folder_id != null && existingFolderIds.has(String(quiz.folder_id));
  const subjectQuizzes = selectedSubject
    ? filterQuizCatalog(visibleQuizzes.filter(q => quizBelongsToSubject(q, selectedSubject) && !isFiledInFolder(q)), { sort: catalogSort })
    : [];

  const currentFolder = currentFolderId ? folders.find(f => sameId(f.id, currentFolderId)) : null;

  const currentLevelResources = currentFolderId
    ? resources.filter(r => sameId(r.folder_id, currentFolderId) && canUserAccess(r))
    : selectedSubject
      ? resources.filter(r => sameId(r.subject_id, selectedSubject.id) && !r.folder_id && canUserAccess(r))
      : selectedCourse
        ? resources.filter(r => sameId(r.course_id, selectedCourse.id) && !r.subject_id && !r.folder_id && canUserAccess(r))
        : [];

  const currentContainerId = currentFolderId || selectedSubject?.id || selectedCourse?.id;
  const breadcrumbs = getCatalogPath(currentContainerId, catalogContainers);
  const navigateToContainer = (container) => {
    const path = getCatalogPath(container.id, catalogContainers);
    setSelectedCourse(path.find(node => node.type === 'course') || null);
    setSelectedSubject(path.find(node => node.type === 'subject') || null);
    setCurrentFolderId(container.type === 'folder' ? container.id : null);
    setView(container.type === 'subject' ? 'list' : 'subjects');
    setActiveTab('quizzes');
  };

  useEffect(() => {
    if (!isAdmin) return;
    const quizId = new URLSearchParams(window.location.search).get('editQuiz');
    if (!quizId || openedEditorLinkRef.current === quizId) return;
    const quiz = quizzes.find(item => sameId(item.id, quizId));
    if (!quiz) return;
    openedEditorLinkRef.current = quizId;
    setEditingQuiz(quiz);
  }, [isAdmin, quizzes]);


  const TopBar = () => (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 min-h-14 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-1 items-center gap-2 min-w-0">
          <BackNav />
          <button onClick={handleHome} className="font-bold text-lg tracking-tight text-slate-900 hover:text-primary transition-colors shrink-0">
            Kognocore
          </button>
          {isAdmin && (
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              Modo Admin
            </span>
          )}
        </div>
        <nav aria-label={isAdmin ? 'Menú de administrador' : 'Menú de estudiante'} className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdmin ? (
            <>
              <Button
                variant={explorerMode ? 'default' : 'outline'}
                size="sm"
                className="min-h-10 gap-1.5"
                onClick={() => setExplorerMode((prev) => !prev)}
              >
                <FolderTree className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">{explorerMode ? 'Ver cursos' : 'Explorador'}</span>
              </Button>
              <AdminMenu />
              <LogoutButton />
            </>
          ) : (
            <>
              <Button asChild variant="outline" size="sm" className="min-h-10 gap-1.5">
                <Link to="/Progress">
                  <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Mi progreso</span>
                </Link>
              </Button>
              {currentUser?.username && (
                <span className="hidden max-w-36 truncate items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800 min-[390px]:inline-flex">
                  {currentUser.username}
                </span>
              )}
              <LogoutButton />
            </>
          )}
        </nav>
      </div>
      {breadcrumbs.length > 0 && <nav aria-label="Ubicación en el curso" className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 px-3 pb-3 text-sm sm:px-6 lg:px-8">
        <button onClick={handleHome} className="min-h-9 rounded px-1 text-slate-600 hover:text-primary focus-visible:ring-2 focus-visible:ring-primary">{isAdmin ? 'Todos los cursos' : 'Mis cursos'}</button>
        {breadcrumbs.map((node, index) => <span key={node.id} className="inline-flex min-w-0 items-center gap-2">
          <span aria-hidden="true" className="text-slate-400">/</span>
          <button onClick={() => navigateToContainer(node)} aria-current={index === breadcrumbs.length - 1 ? 'page' : undefined}
            className="min-h-9 rounded px-1 text-left text-slate-700 hover:text-primary focus-visible:ring-2 focus-visible:ring-primary [overflow-wrap:anywhere]">{node.name}</button>
        </span>)}
      </nav>}
    </header>
  );

  // Quiz handlers
  const handleStartQuiz = async (quiz, questionCount, selectedDeck = 'all', quizAttempts = [], forceRestart = false) => {
    if (startingQuizRef.current) return;
    startingQuizRef.current = true;
    window.setTimeout(() => { startingQuizRef.current = false; }, 1500);

    // Check if there is an active session or incomplete attempt for this quiz
    if (!forceRestart) {
      const storedSession = getActiveQuizSession(currentUser, quiz.id);
      const currentIdentity = currentUser?.learner_id || currentUser?.email || '';
      const storedIdentity = storedSession?.learnerId || storedSession?.userEmail || '';
      const savedSession = storedSession && (!storedIdentity || storedIdentity === currentIdentity)
        ? storedSession
        : null;

      const hasSavedSessionForQuiz = savedSession && sameId(savedSession.quizId, quiz.id);
      const activeAttempt = quizAttempts.find(a => sameId(a.quiz_id, quiz.id) && !a.is_completed && (Number(a.answered_questions || 0) > 0 || (a.answer_log && a.answer_log.length > 0)));

      if (hasSavedSessionForQuiz || activeAttempt) {
        const attemptAnswered = activeAttempt ? Math.max(Number(activeAttempt.answered_questions || 0), activeAttempt.answer_log?.length || 0) : 0;
        const savedIndex = hasSavedSessionForQuiz ? (savedSession.currentQuestionIndex || 0) : attemptAnswered;
        const savedScore = hasSavedSessionForQuiz ? (savedSession.score || 0) : Number(activeAttempt?.score || 0);
        const totalQs = quiz.total_questions || quiz.questions?.length || (savedSession?.selectedQuiz?.questions?.length || 1);

        setResumeModalState({
          open: true,
          quiz,
          questionCount,
          selectedDeck,
          quizAttempts,
          savedSession: hasSavedSessionForQuiz ? savedSession : null,
          activeAttempt: activeAttempt || null,
          currentQuestion: Math.min(savedIndex + 1, totalQs),
          totalQuestions: totalQs,
          score: savedScore
        });
        startingQuizRef.current = false;
        return;
      }
    }

    // Expandir desde formato compacto solo si existe q Y tiene contenido
    let expandedQuiz;
    if (quiz.q && Array.isArray(quiz.q) && quiz.q.length > 0) {
      const parsedQ = quiz.q.map(q => typeof q === 'string' ? JSON.parse(q) : q);

      if (quiz.t && !quiz.m) {
        expandedQuiz = fromCompactFormat({ t: quiz.t, q: parsedQ });
      } else {
        expandedQuiz = fromCompactFormat({ m: quiz.m || { t: quiz.title, s: quiz.description, v: 'cQ-v2', c: parsedQ.length }, q: parsedQ });
      }
    } else if (quiz.questions && quiz.questions.length > 0) {
      expandedQuiz = quiz;
    } else {
      alert('Este quiz no tiene preguntas');
      return;
    }

    if (!expandedQuiz.questions || expandedQuiz.questions.length === 0) {
      alert('Este quiz no tiene preguntas');
      return;
    }

    let filteredQuestions = [...expandedQuiz.questions];

    if (selectedDeck === 'wrong') {
      const wrongQuestionsMap = new Map();
      quizAttempts.forEach(attempt => {
        attempt.wrong_questions?.forEach(wq => wrongQuestionsMap.set(wq.question, wq));
      });
      filteredQuestions = Array.from(wrongQuestionsMap.values());
    }

    const orderedQuestions = [...filteredQuestions]
      .map(normalizeQuestionOptions)
      .slice(0, Math.min(questionCount, filteredQuestions.length))
      .map(question => ({ ...question, answerOptions: shuffleAnswerOptions(question.answerOptions) }));

    const newQuizState = {
      ...expandedQuiz,
      id: quiz.id,
      subject_id: quiz.subject_id,
      questions: orderedQuestions
    };
    const runId = ++quizRunRef.current;
    const provisionalAttemptId = `local_attempt_${Date.now()}`;

    // Open the quiz immediately. Remote persistence must never block navigation.
    setCurrentAttemptId(provisionalAttemptId);
    setCurrentSessionId(null);
    setSelectedQuiz(newQuizState);
    setCurrentQuestionIndex(0);
    setScore(0);
    setWrongAnswers([]);
    setCorrectAnswers([]);
    setAnswerLog([]);
    setMarkedQuestions(new Set());
    setResponseTimes([]);
    setQuestionStartTime(Date.now());
    setDeckType(selectedDeck);
    setView('quiz');

    saveActiveQuizSession({
      selectedQuiz: newQuizState,
      currentQuestionIndex: 0,
      score: 0,
      wrongAnswers: [],
      correctAnswers: [],
      answerLog: [],
      markedQuestions: new Set(),
      responseTimes: [],
      currentAttemptId: provisionalAttemptId,
      currentSessionId: null,
      deckType: selectedDeck
    }, currentUser);

    void (async () => {
      let attemptId = provisionalAttemptId;
      try {
        const attempt = await saveAttemptMutation.mutateAsync({
          quiz_id: quiz.id,
          subject_id: quiz.subject_id || expandedQuiz.subject_id,
          ...buildAttemptIdentity(),
          score: 0,
          total_questions: orderedQuestions.length,
          quiz_snapshot: newQuizState,
          answered_questions: 0,
          is_completed: false,
          wrong_questions: [],
          answer_log: []
        });
        attemptId = attempt?.id || provisionalAttemptId;
        if (quizRunRef.current === runId) {
          setCurrentAttemptId(attemptId);
        } else {
          const pendingExit = pendingQuizExitRef.current;
          if (pendingExit?.runId === runId && attempt?.id) {
            await updateAttemptMutation.mutateAsync({ id: attempt.id, data: pendingExit.exitData });
            pendingQuizExitRef.current = null;
            queryClient.invalidateQueries({ queryKey: ['attempts'] });
          }
          return;
        }
      } catch (error) {
        console.error('⚠️ Error guardando intento inicial en backend:', error);
        try {
          const stored = JSON.parse(localStorage.getItem('app_quiz_attempts') || '[]');
          stored.push({
            id: provisionalAttemptId,
            quiz_id: quiz.id,
            subject_id: quiz.subject_id || expandedQuiz.subject_id,
            ...buildAttemptIdentity(),
            score: 0,
            total_questions: orderedQuestions.length,
            answered_questions: 0,
            is_completed: false,
            wrong_questions: [],
            answer_log: [],
            created_date: new Date().toISOString()
          });
          localStorage.setItem('app_quiz_attempts', JSON.stringify(stored));
        } catch (_) { /* localStorage full or unavailable */ }
      }

      try {
        const session = await client.entities.QuizSession.create({
          user_email: currentUser?.email || '',
          username: currentUser?.username || 'Estudiante',
          quiz_id: quiz.id,
          quiz_title: expandedQuiz.title,
          subject_id: quiz.subject_id || expandedQuiz.subject_id,
          current_question: 0,
          total_questions: orderedQuestions.length,
          score: 0,
          wrong_count: 0,
          started_at: new Date().toISOString(),
          last_activity: new Date().toISOString(),
          is_active: true
        });
        if (quizRunRef.current === runId) setCurrentSessionId(session.id);
        else await client.entities.QuizSession.update(session.id, { is_active: false });
      } catch (error) {
        console.error('❌ Error creando sesión:', error);
      }
    })();
  };

  const handleResumeFromModal = () => {
    const { savedSession, activeAttempt, quiz } = resumeModalState;
    setResumeModalState(prev => ({ ...prev, open: false }));

    if (savedSession) {
      const restoredQuiz = restoreQuizFromSavedSession(savedSession, quizzes) || savedSession.selectedQuiz;
      if (restoredQuiz && Array.isArray(restoredQuiz.questions) && restoredQuiz.questions.length > 0) {
        const qIdx = Math.min(savedSession.currentQuestionIndex || 0, restoredQuiz.questions.length - 1);
        setSelectedQuiz(restoredQuiz);
        setCurrentQuestionIndex(qIdx);
        setScore(savedSession.score || 0);
        setWrongAnswers(savedSession.wrongAnswers || []);
        setCorrectAnswers(savedSession.correctAnswers || []);
        setAnswerLog(savedSession.answerLog || []);
        setMarkedQuestions(new Set(savedSession.markedQuestions || []));
        setResponseTimes(savedSession.responseTimes || []);
        setCurrentAttemptId(savedSession.attemptId || null);
        setCurrentSessionId(savedSession.sessionId || null);
        setDeckType(savedSession.deckType || 'all');
        setView('quiz');
        toast.success(`Reanudado en pregunta ${qIdx + 1}`);
        return;
      }
    }

    if (activeAttempt) {
      const answeredCount = Math.max(Number(activeAttempt.answered_questions || 0), activeAttempt.answer_log?.length || 0);
      let expandedQuiz = quiz;
      if (quiz.q && Array.isArray(quiz.q) && quiz.q.length > 0) {
        const parsedQ = quiz.q.map(q => typeof q === 'string' ? JSON.parse(q) : q);
        expandedQuiz = fromCompactFormat({ m: quiz.m || { t: quiz.title, s: quiz.description, v: 'cQ-v2', c: parsedQ.length }, q: parsedQ });
      }
      const orderedQuestions = (activeAttempt.quiz_snapshot?.questions || expandedQuiz.questions || []).map(normalizeQuestionOptions).slice(0, activeAttempt.total_questions);
      const wrongAns = activeAttempt.wrong_questions || [];
      const logAns = activeAttempt.answer_log || [];

      const resumedState = {
        ...expandedQuiz,
        id: quiz.id,
        subject_id: quiz.subject_id,
        questions: orderedQuestions
      };

      const qIndex = Math.min(Math.max(0, answeredCount - 1), Math.max(0, orderedQuestions.length - 1));

      setCurrentAttemptId(activeAttempt.id);
      setSelectedQuiz(resumedState);
      setCurrentQuestionIndex(qIndex);
      setScore(Number(activeAttempt.score || 0));
      setWrongAnswers(wrongAns);
      setAnswerLog(logAns);
      setCorrectAnswers(logAns.filter(a => a.is_correct));
      setMarkedQuestions(new Set());
      setView('quiz');

      saveActiveQuizSession({
        selectedQuiz: resumedState,
        currentQuestionIndex: qIndex,
        score: Number(activeAttempt.score || 0),
        wrongAnswers: wrongAns,
        correctAnswers: logAns.filter(a => a.is_correct),
        answerLog: logAns,
        markedQuestions: new Set(),
        responseTimes: [],
        currentAttemptId: activeAttempt.id,
        currentSessionId: null,
        deckType: 'all'
      }, currentUser);

      toast.success(`Reanudado en pregunta ${qIndex + 1}`);
      return;
    }
  };

  const handleRestartFromModal = () => {
    const { quiz, questionCount, selectedDeck, quizAttempts } = resumeModalState;
    setResumeModalState(prev => ({ ...prev, open: false }));
    clearActiveQuizSession(currentUser, quiz.id);
    handleStartQuiz(quiz, questionCount, selectedDeck, quizAttempts, true);
  };

  const handleAnswer = async (isCorrect, selectedOption, question) => {
    if (answerLog.length > currentQuestionIndex) return;
    const responseTime = Math.round((Date.now() - questionStartTime) / 1000);
    const newResponseTimes = [...responseTimes, responseTime];
    setResponseTimes(newResponseTimes);

    const newScore = isCorrect ? score + 1 : score;
    const options = question.answerOptions || question.options || [];
    const correctOption = options.find(opt => opt.isCorrect || opt.c);
    const correctAnswer = correctAnswerText({ result: selectedOption?.result }, question);
    const selectedAnswerText = selectedOption?.text
      || selectedOption?.t
      || selectedOption?.selected_answer
      || (typeof selectedOption?.score === 'number'
        ? `${selectedOption.score}/${selectedOption.max_score ?? selectedOption.total ?? 0} elementos correctos`
        : 'Respuesta registrada');
    const feedbackText =
      (!isCorrect && (selectedOption?.rationale || selectedOption?.r)) ||
      question.justificacion ||
      question.justificación ||
      question.feedback ||
      question.explanation ||
      question.rationale ||
      selectedOption?.rationale ||
      correctOption?.rationale ||
      "";

    const newWrongAnswers = !isCorrect ? [...wrongAnswers, {
      answer_index: currentQuestionIndex,
      is_correct: false,
      ...(selectedOption?.result ? { inputs: selectedOption.inputs, result: selectedOption.result } : {}),
      question: question.question,
      selected_answer: selectedAnswerText,
      correct_answer: correctAnswer,
      response_time: responseTime,
      answerOptions: options,
      hint: question.hint,
      difficulty: question.difficulty,
      explanation: feedbackText,
      justificacion: feedbackText,
      feedback: feedbackText,
      rationale: feedbackText
    }] : wrongAnswers;
    const answerEntry = {
      answer_index: currentQuestionIndex,
      ...(selectedOption?.result ? { inputs: selectedOption.inputs, result: selectedOption.result } : {}),
      question: question.question,
      selected_answer: selectedAnswerText,
      correct_answer: correctAnswer,
      is_correct: isCorrect,
      response_time: responseTime,
      answerOptions: options,
      hint: question.hint,
      difficulty: question.difficulty,
      explanation: feedbackText,
      justificacion: feedbackText,
      feedback: feedbackText,
      rationale: feedbackText
    };
    const newAnswerLog = [...answerLog, answerEntry];

    if (isCorrect) {
      setScore(newScore);
      setCorrectAnswers([...correctAnswers, answerEntry]);
    } else {
      setWrongAnswers(newWrongAnswers);
    }
    setAnswerLog(newAnswerLog);

    const isLastQuestion = currentQuestionIndex >= selectedQuiz.questions.length - 1;
    const answeredCount = currentQuestionIndex + 1;

    saveActiveQuizSession({
      selectedQuiz, currentQuestionIndex, score: newScore,
      wrongAnswers: newWrongAnswers, correctAnswers: isCorrect ? [...correctAnswers, answerEntry] : correctAnswers,
      answerLog: newAnswerLog, markedQuestions, responseTimes: newResponseTimes,
      currentAttemptId, currentSessionId, deckType
    }, currentUser);

    if (currentAttemptId) {
      const attemptData = {
        ...buildAttemptIdentity(),
        quiz_id: selectedQuiz.id,
        subject_id: selectedQuiz.subject_id,
        total_questions: selectedQuiz.questions.length,
        quiz_snapshot: selectedQuiz,
        score: newScore,
        answered_questions: answeredCount,
        wrong_questions: newWrongAnswers,
        answer_log: newAnswerLog,
        response_times: newResponseTimes,
        is_completed: isLastQuestion,
        completed_at: isLastQuestion ? new Date().toISOString() : undefined
      };
      try {
        await updateAttemptMutation.mutateAsync({
          id: currentAttemptId,
          data: attemptData
        });
      } catch (err) {
        console.error('⚠️ Error actualizando intento en backend (modo local):', err);
        try {
          const stored = JSON.parse(localStorage.getItem('app_quiz_attempts') || '[]');
          const idx = stored.findIndex(a => a?.id === currentAttemptId);
          if (idx >= 0) {
            stored[idx] = { ...stored[idx], ...attemptData };
          } else {
            stored.push({ id: currentAttemptId, ...attemptData, created_date: new Date().toISOString() });
          }
          localStorage.setItem('app_quiz_attempts', JSON.stringify(stored));
        } catch (_) { /* localStorage full or unavailable */ }
      }
    }

  };

  const correctionLock = useRef(false);
  const handleCorrectAnswer = async (answerOrIndex, inputs) => {
    if (correctionLock.current) return;
    const index = Number.isInteger(answerOrIndex) ? answerOrIndex
      : Number.isInteger(answerOrIndex?.answer_index) ? answerOrIndex.answer_index
        : answerLog.findIndex(entry => !entry.is_correct && entry.question === answerOrIndex?.question
          && entry.selected_answer === answerOrIndex?.selected_answer);
    if (!selectedQuiz?.questions?.[index]) throw new Error('Pregunta no disponible.');
    const corrected = selfCorrectAnswer(answerLog, index, normalizeQuizQuestion(selectedQuiz.questions[index]), inputs,
      (question, payload) => motorAnatomia.calificar(question, payload));
    if (!corrected) throw new Error('Respuesta no disponible para editar.');
    correctionLock.current = true;
    setScore(corrected.score);
    setAnswerLog(corrected.answerLog);
    setWrongAnswers(corrected.wrongAnswers);
    setCorrectAnswers(corrected.correctAnswers);
    const data = {
      ...buildAttemptIdentity(), quiz_id: selectedQuiz.id, subject_id: selectedQuiz.subject_id,
      total_questions: selectedQuiz.questions.length, quiz_snapshot: selectedQuiz,
      review_revision: selectedQuiz.review_revision || 0,
      score: corrected.score, answered_questions: corrected.answerLog.length,
      wrong_questions: corrected.wrongAnswers, answer_log: corrected.answerLog,
      response_times: responseTimes, is_completed: corrected.answerLog.length >= selectedQuiz.questions.length
    };
    if (view === 'quiz') saveActiveQuizSession({
      selectedQuiz, currentQuestionIndex, ...corrected,
      markedQuestions, responseTimes, currentAttemptId, currentSessionId, deckType
    }, currentUser);
    try {
      const saved = currentAttemptId
        ? await updateAttemptMutation.mutateAsync({ id: currentAttemptId, data })
        : await saveAttemptMutation.mutateAsync(data);
      if (!currentAttemptId && saved?.id) setCurrentAttemptId(saved.id);
      if (saved?._sync_status === 'pending') toast.info('Respuesta corregida en este dispositivo. Se sincronizará cuando haya conexión.');
      else if (corrected.answerLog[index].is_correct) toast.success('Respuesta reevaluada: correcta. Resultado actualizado.');
      else toast.info('Respuesta reevaluada. Aún no coincide completamente con la respuesta del banco.');
    } catch {
      // Preserve the correction for offline recovery, including completed attempts.
      try {
        const stored = JSON.parse(localStorage.getItem('app_quiz_attempts') || '[]');
        const item = {
          ...stored.find(a => a.id === currentAttemptId), ...data, id: currentAttemptId,
          updated_date: new Date().toISOString(), _sync_status: 'pending', _sync_operation: 'update'
        };
        localStorage.setItem('app_quiz_attempts', JSON.stringify([...stored.filter(a => a.id !== currentAttemptId), item]));
        toast.info('Respuesta corregida en este dispositivo. Pendiente de sincronización.');
      } catch { toast.error('No se pudo guardar la corrección. Mantén esta página abierta.'); }
    } finally {
      correctionLock.current = false;
      queryClient.invalidateQueries({ queryKey: ['attempts'] });
    }
  };

  const handleNextQuestion = () => {
    if (answerLog.length <= currentQuestionIndex) return;
    if (currentQuestionIndex < selectedQuiz.questions.length - 1) {
      const nextIndex = currentQuestionIndex + 1;
      setCurrentQuestionIndex(nextIndex);
      setQuestionStartTime(Date.now());
      saveActiveQuizSession({
        selectedQuiz, currentQuestionIndex: nextIndex, score, wrongAnswers,
        correctAnswers, answerLog, markedQuestions, responseTimes, currentAttemptId, currentSessionId, deckType
      }, currentUser);
    } else {
      clearActiveQuizSession(currentUser, selectedQuiz.id);
      if (currentSessionId) client.entities.QuizSession.update(currentSessionId, { is_active: false }).catch(console.error);
      queryClient.invalidateQueries({ queryKey: ['attempts'] });
      setView('results');
    }
  };

  const handleRetry = async () => {
    const shuffledQuiz = {
      ...selectedQuiz,
      questions: selectedQuiz.questions.map(q => ({
        ...normalizeQuestionOptions(q),
        answerOptions: shuffleAnswerOptions(normalizeQuestionOptions(q).answerOptions)
      }))
    };

    let attemptId = null;
    try {
      const attempt = await saveAttemptMutation.mutateAsync({
        quiz_id: selectedQuiz.id,
        subject_id: selectedQuiz.subject_id,
        ...buildAttemptIdentity(),
        score: 0,
        total_questions: selectedQuiz.questions.length,
        answered_questions: 0,
        is_completed: false,
        wrong_questions: [],
        answer_log: []
      });
      attemptId = attempt?.id || null;
    } catch (e) {
      attemptId = `local_attempt_${Date.now()}`;
    }

    setCurrentAttemptId(attemptId);
    setSelectedQuiz(shuffledQuiz);
    setCurrentQuestionIndex(0);
    setScore(0);
    setWrongAnswers([]);
    setCorrectAnswers([]);
    setAnswerLog([]);
    setView('quiz');
  };

  const handleRetryWrongQuestions = async () => {
    if (wrongAnswers.length === 0) return;

    const wrongQuestionsQuiz = {
      ...selectedQuiz,
      title: `Repaso: ${selectedQuiz.title}`,
      questions: wrongAnswers.map(wa => ({
        ...wa,
        question: wa.question,
        answerOptions: shuffleAnswerOptions([...(wa.answerOptions || [])].map((opt) => ({
          ...opt,
          text: normalizeOptionText(opt)
        })).filter((opt) => !!opt.text)),
        hint: wa.hint
      }))
    };

    let attemptId = null;
    try {
      const attempt = await saveAttemptMutation.mutateAsync({
        quiz_id: selectedQuiz.id,
        subject_id: selectedQuiz.subject_id,
        ...buildAttemptIdentity(),
        score: 0,
        total_questions: wrongQuestionsQuiz.questions.length,
        answered_questions: 0,
        is_completed: false,
        wrong_questions: [],
        answer_log: []
      });
      attemptId = attempt?.id || null;
    } catch (e) {
      attemptId = `local_attempt_${Date.now()}`;
    }

    setCurrentAttemptId(attemptId);
    setSelectedQuiz(wrongQuestionsQuiz);
    setCurrentQuestionIndex(0);
    setScore(0);
    setWrongAnswers([]);
    setCorrectAnswers([]);
    setAnswerLog([]);
    setView('quiz');
  };

  const handleExitQuiz = () => {
    const quizAtExit = selectedQuiz;
    if (!quizAtExit) return;

    const attemptIdAtExit = currentAttemptId;
    const sessionIdAtExit = currentSessionId;
    const exitData = {
      ...buildAttemptIdentity(),
      quiz_id: quizAtExit.id,
      subject_id: quizAtExit.subject_id,
      total_questions: quizAtExit.questions.length,
      quiz_snapshot: quizAtExit,
      is_completed: answerLog.length >= quizAtExit.questions.length,
      score,
      answered_questions: Math.max(currentQuestionIndex, answerLog.length),
      wrong_questions: wrongAnswers,
      answer_log: answerLog
    };

    // Leave immediately; persistence continues without holding the learner in the exam.
    const exitingRunId = quizRunRef.current;
    if (String(attemptIdAtExit || '').startsWith('local_attempt_')) {
      pendingQuizExitRef.current = { runId: exitingRunId, exitData };
    }
    quizRunRef.current += 1;
    setSelectedQuiz(null);
    setSwipeMode(false);
    setCurrentAttemptId(null);
    setCurrentSessionId(null);
    if (currentFolderId) setView('subjects');
    else if (selectedSubject) setView('list');
    else if (selectedCourse) setView('subjects');
    else setView('home');

    void (async () => {
      if (attemptIdAtExit) {
        if (String(attemptIdAtExit).startsWith('local_attempt_')) {
          try {
            const stored = JSON.parse(localStorage.getItem('app_quiz_attempts') || '[]');
            const idx = stored.findIndex(a => a?.id === attemptIdAtExit);
            if (idx >= 0) stored[idx] = { ...stored[idx], ...exitData };
            else stored.push({ id: attemptIdAtExit, ...exitData, created_date: new Date().toISOString() });
            localStorage.setItem('app_quiz_attempts', JSON.stringify(stored));
          } catch (_) { /* ignore */ }
        } else {
          try {
            await updateAttemptMutation.mutateAsync({ id: attemptIdAtExit, data: exitData });
            queryClient.invalidateQueries({ queryKey: ['attempts'] });
          } catch (error) {
            console.error('Error guardando el intento al salir:', error);
          }
        }
      }

      if (sessionIdAtExit) {
        try {
          await client.entities.QuizSession.update(sessionIdAtExit, { is_active: false });
        } catch (error) {
          console.error('Error marking session inactive:', error);
        }
      }
    })();
  };

  const handleStartSwipeMode = (quiz) => {
    const expandedQuiz = isCompactFormat(quiz) ? fromCompactFormat(quiz) : quiz;

    if (!expandedQuiz.questions || expandedQuiz.questions.length === 0) {
      alert('Este quiz no tiene preguntas');
      return;
    }
    setSelectedQuiz({ ...quiz, questions: expandedQuiz.questions });
    setSwipeMode(true);
    setView('quiz');
  };

  const handleSwipeComplete = async (score, total, wrongAnswers) => {
    await saveAttemptMutation.mutateAsync({
      quiz_id: selectedQuiz.id,
      subject_id: selectedQuiz.subject_id,
      ...buildAttemptIdentity(),
      score: score,
      total_questions: total,
      answered_questions: total,
      is_completed: true,
      wrong_questions: wrongAnswers.map(w => ({
        question: w.statement,
        selected_answer: w.userAnswer,
        correct_answer: w.correctAnswer
      })),
      answer_log: wrongAnswers.map(w => ({
        question: w.statement,
        selected_answer: w.userAnswer,
        correct_answer: w.correctAnswer,
        is_correct: false
      })),
      completed_at: new Date().toISOString()
    });
    queryClient.invalidateQueries({ queryKey: ['attempts'] });
    setSwipeMode(false);
    setSelectedQuiz(null);
    setView(currentFolderId ? 'subjects' : selectedSubject ? 'list' : selectedCourse ? 'subjects' : 'home');
  };

  const handleHome = () => {
    setSelectedQuiz(null);
    setSelectedSubject(null);
    setSelectedCourse(null);
    setCurrentFolderId(null);
    setView('home');
    setShowUploader(false);
  };

  const handleReviewWrongBySubject = async (subjectId) => {
    // Obtener todos los quizzes de la materia
    const subjectQuizIds = quizzes.filter(q => sameId(q.subject_id, subjectId)).map(q => q.id);

    // Obtener todas las preguntas incorrectas de esa materia
    const wrongQuestionsMap = new Map();
    attempts
      .filter(a => subjectQuizIds.includes(a.quiz_id))
      .forEach(attempt => {
        attempt.wrong_questions?.forEach(wq => {
          if (!wrongQuestionsMap.has(wq.question)) {
            wrongQuestionsMap.set(wq.question, {
              question: wq.question,
              answerOptions: wq.answerOptions || [],
              hint: wq.hint
            });
          }
        });
      });

    const wrongQuestions = Array.from(wrongQuestionsMap.values());

    if (wrongQuestions.length === 0) {
      alert('No hay preguntas incorrectas para repasar');
      return;
    }

    // Crear quiz temporal con preguntas incorrectas
    const reviewQuiz = {
      id: `review-${subjectId}`,
      title: `Repaso: ${subjects.find(s => s.id === subjectId)?.name || 'Materia'}`,
      subject_id: subjectId,
      questions: wrongQuestions.map(q => ({
        ...normalizeQuestionOptions(q),
        answerOptions: shuffleAnswerOptions(normalizeQuestionOptions(q).answerOptions)
      }))
    };

    const attempt = await saveAttemptMutation.mutateAsync({
      quiz_id: reviewQuiz.id,
      subject_id: subjectId,
      ...buildAttemptIdentity(),
      score: 0,
      total_questions: reviewQuiz.questions.length,
      answered_questions: 0,
      is_completed: false,
      wrong_questions: [],
      answer_log: []
    });

    setCurrentAttemptId(attempt.id);
    setSelectedQuiz(reviewQuiz);
    setCurrentQuestionIndex(0);
    setScore(0);
    setWrongAnswers([]);
    setCorrectAnswers([]);
    setAnswerLog([]);
    setMarkedQuestions(new Set());
    setResponseTimes([]);
    setQuestionStartTime(Date.now());
    setView('quiz');
  };

  const getSubjectStats = (subjectId) => {
    const subj = subjects.find(s => sameId(s.id, subjectId)) || { id: subjectId };
    const subjectQuizzes = visibleQuizzes.filter(q => sameId(q.subject_id, subjectId) || quizBelongsToSubject(q, subj));
    const subjectQuizIds = new Set(subjectQuizzes.map(q => q.id));

    const subjectAttempts = attempts.filter(a =>
      sameId(a.subject_id, subjectId) || (a.quiz_id && subjectQuizIds.has(a.quiz_id))
    );

    if (subjectAttempts.length === 0) return { totalCorrect: 0, totalWrong: 0, totalAnswered: 0 };

    // Group attempts by quiz_id to use the best performance attempt per quiz
    const attemptsByQuiz = new Map();
    subjectAttempts.forEach(a => {
      const key = a.quiz_id || a.id;
      if (!attemptsByQuiz.has(key)) attemptsByQuiz.set(key, []);
      attemptsByQuiz.get(key).push(a);
    });

    let totalCorrect = 0;
    let totalWrong = 0;

    attemptsByQuiz.forEach(quizAttempts => {
      let best = quizAttempts[0];
      let bestRatio = -1;

      quizAttempts.forEach(a => {
        const correct = Number(a.score || 0);
        const answered = Math.max(
          Number(a.answered_questions || 0),
          correct + (Array.isArray(a.wrong_questions) ? a.wrong_questions.length : 0)
        );
        const ratio = answered > 0 ? correct / answered : 0;
        if (ratio > bestRatio || (ratio === bestRatio && answered > (Number(best.answered_questions) || 0))) {
          bestRatio = ratio;
          best = a;
        }
      });

      const correct = Number(best.score || 0);
      const answered = Math.max(
        Number(best.answered_questions || 0),
        correct + (Array.isArray(best.wrong_questions) ? best.wrong_questions.length : 0)
      );
      const wrong = Math.max(0, answered - correct);

      totalCorrect += correct;
      totalWrong += wrong;
    });

    const totalAnswered = totalCorrect + totalWrong;
    return { totalCorrect, totalWrong, totalAnswered };
  };

  const getRecursiveQuizCount = (id) => catalogDescendants(id, accessibleContainers, visibleQuizzes).length;

  const quizProgressById = Object.fromEntries(quizzes.map(quiz => [quiz.id,
  summarizeQuizProgress(quiz, attempts, getActiveQuizSession(currentUser, quiz.id))]));

  const scopeQuizzes = currentContainerId
    ? catalogDescendants(currentContainerId, accessibleContainers, visibleQuizzes)
    : visibleQuizzes;
  const catalogFiltering = !!catalogSearch.trim() || catalogStatus !== 'all';
  const catalogResults = filterQuizCatalog(scopeQuizzes.map(quiz => ({ ...quiz,
    catalog_path: getCatalogPath(quizOwner(quiz), accessibleContainers).map(node => node.name).join(' / ')
  })), { search: catalogSearch, status: catalogStatus, sort: catalogSort, progress: quizProgressById });
  const scopeCompleted = scopeQuizzes.filter(quiz => quizProgressById[quiz.id]?.status === 'completed').length;
  const getFolderProgress = (id) => ({ completed: catalogDescendants(id, accessibleContainers, visibleQuizzes)
    .filter(quiz => quizProgressById[quiz.id]?.status === 'completed').length });
  const catalogVisible = ['home', 'subjects', 'list'].includes(view) && !editingCourse && !editingSubject && !editingFolder && !editingQuiz && !explorerMode && activeTab === 'quizzes';

  // Auto-assign alias if missing (students get a persistent random alias)
  if (currentUser && !currentUser.username && currentUser.role !== 'admin') {
    updateUsernameMutation.mutateAsync(getOrCreateStudentAlias());
  }
  if (!currentUser) {
    return <UsernamePrompt onSubmit={(username) => updateUsernameMutation.mutateAsync(username)} />;
  }

  // Back button for navigation
  const BackNav = () => {
    const getBackAction = () => {
      if (editingCourse) return { label: "contenido", action: () => setEditingCourse(null) };
      if (editingSubject) return { label: "contenido", action: () => setEditingSubject(null) };
      if (editingFolder) return { label: "contenido", action: () => setEditingFolder(null) };
      if (editingQuiz) return { label: "contenido", action: () => setEditingQuiz(null) };
      if (explorerMode) return { label: "catálogo", action: () => setExplorerMode(false) };
      if (showUploader || showBulkUploader || showAIGenerator) return null;

      if (view === 'list' || view === 'subjects') {
        const parent = breadcrumbs.at(-2);
        return parent ? { label: parent.name, action: () => navigateToContainer(parent) } : { label: 'Cursos', action: handleHome };
      }
      return null;
    };
    const back = getBackAction();
    if (!back) return null;
    return (
      <button onClick={back.action} type="button" aria-label={'Volver a ' + back.label} title={'Volver a ' + back.label} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary group">
        <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
        <span>Volver</span>
      </button>
    );
  };

  return (
    <div className="min-h-dvh">
      {view !== 'quiz' && <TopBar />}

      <div>
        <DragDropContext onDragEnd={handleDragEnd}>
          <div className={view === 'quiz' ? "h-dvh overflow-y-auto overscroll-contain" : "min-h-dvh"}>
            <div className={view === 'quiz' ? "" : "max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 pt-5 pb-8"}>
              {catalogVisible && catalogFiltering && <section className="space-y-4" aria-label="Resultados de cuestionarios">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="text-xl font-bold text-slate-900" aria-live="polite">{catalogResults.length} {catalogResults.length === 1 ? 'cuestionario encontrado' : 'cuestionarios encontrados'}</h1>
                  <Button variant="outline" className="min-h-11" onClick={() => { setCatalogSearch(''); setCatalogStatus('all'); }}><X className="mr-2 h-4 w-4" />Limpiar filtros</Button>
                </div>
                {catalogResults.map(quiz => <div key={quiz.id} className="space-y-2">
                  <p className="text-sm text-slate-600">{quiz.catalog_path || 'Sin carpeta asignada'}</p>
                  <QuizListItem quiz={quiz} progress={quizProgressById[quiz.id]} attempts={attempts.filter(attempt => sameId(attempt.quiz_id, quiz.id))} isAdmin={canEdit}
                    onStart={(item, count, deck, records) => { const owner = accessibleContainers.find(node => sameId(node.id, quizOwner(item))); if (owner) navigateToContainer(owner); handleStartQuiz(item, count, deck, records); }}
                    onEdit={setEditingQuiz} onDelete={id => deleteQuizMutation.mutate(id)} />
                </div>)}
                {catalogResults.length === 0 && <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600">No hay cuestionarios que coincidan. Prueba con otro tema o cambia el filtro de avance.</p>}
              </section>}
              <AnimatePresence mode="wait">
                {/* Course Editor */}
                {editingCourse && (
                  <motion.div key="course-editor" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0 } }}>
                    <CourseEditor
                      course={editingCourse}
                      users={allUsers}
                      onSave={(data) => updateCourseMutation.mutate({ id: editingCourse.id, data })}
                      onCancel={() => setEditingCourse(null)}
                    />
                  </motion.div>
                )}

                {/* Subject Editor */}
                {editingSubject && !editingCourse && (
                  <motion.div key="subject-editor" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0 } }}>
                    <SubjectEditor
                      subject={editingSubject}
                      users={allUsers}
                      onSave={(data) => updateSubjectMutation.mutate({ id: editingSubject.id, data })}
                      onCancel={() => setEditingSubject(null)}
                    />
                  </motion.div>
                )}

                {/* Folder Editor */}
                {editingFolder && !editingSubject && !editingCourse && (
                  <motion.div key="folder-editor" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0 } }}>
                    <FolderEditor
                      folder={editingFolder}
                      users={allUsers}
                      onSave={(data) => updateFolderMutation.mutate({ id: editingFolder.id, data })}
                      onCancel={() => setEditingFolder(null)}
                    />
                  </motion.div>
                )}

                {/* Quiz Editor */}
                {editingQuiz && !editingFolder && !editingSubject && !editingCourse && (
                  <motion.div key="quiz-editor" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0 } }}>
                    <QuizEditor
                      quiz={editingQuiz}
                      subjects={subjects}
                      onSave={(data) => editingQuiz.id
                        ? updateQuizMutation.mutateAsync({ id: editingQuiz.id, data })
                        : createQuizMutation.mutateAsync(data)}
                      onCancel={() => setEditingQuiz(null)}
                    />
                  </motion.div>
                )}

                {/* Home View - Courses + Unassigned Subjects */}
                {view === 'home' && !catalogFiltering && !editingCourse && !editingSubject && !editingFolder && !editingQuiz && !explorerMode && (
                  <motion.div key="courses" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0 } }}>


                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
                      <div>
                        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                          {isAdmin ? 'Todos los cursos' : 'Mis cursos'}
                        </h1>
                        <p className="text-base text-slate-600 mt-1">
                          {isAdmin
                            ? 'Administra cursos, materias, carpetas y cuestionarios.'
                            : 'Explora los temas, retoma tu avance y practica a tu ritmo.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {isAdmin && <Button
                          onClick={() => openQuizImporter()}
                          variant="outline"
                          className="text-xs sm:text-sm h-9 border-indigo-200 text-indigo-700 bg-indigo-50/50 hover:bg-indigo-100/80"
                        >
                          <Upload className="w-4 h-4 mr-2" />
                          Importar JSON
                        </Button>}
                        {!canEdit && (
                          <Button
                            onClick={() => setShowJoinModal(true)}
                            variant="outline"
                            className="text-xs sm:text-sm h-9"
                          >
                            <BookOpen className="w-4 h-4 mr-2" />
                            Ingresar código
                          </Button>
                        )}

                        {canEdit && (
                          <Dialog open={showCourseDialog} onOpenChange={setShowCourseDialog}>
                            <DialogTrigger asChild>
                              <Button className="bg-primary hover:bg-primary/90 text-xs sm:text-sm h-9">
                                <Plus className="w-4 h-4 mr-2" /><span>Nuevo curso</span>
                              </Button>
                            </DialogTrigger>
                            <DialogContent>
                              <DialogHeader><DialogTitle>Crear nuevo curso</DialogTitle></DialogHeader>
                              <div className="space-y-4 mt-4">
                                <div>
                                  <Label>Nombre</Label>
                                  <Input value={newItem.name} onChange={(e) => setNewItem({ ...newItem, name: e.target.value })} placeholder="Ej: Semestre Selectivo" />
                                </div>

                                <div>
                                  <Label>Color</Label>
                                  <input type="color" value={newItem.color} onChange={(e) => setNewItem({ ...newItem, color: e.target.value })} className="w-full h-10 rounded-md border cursor-pointer" />
                                </div>
                                <Button onClick={() => createCourseMutation.mutate(newItem)} className="w-full bg-primary hover:bg-primary/90">
                                  Crear curso
                                </Button>
                              </div>
                            </DialogContent>
                          </Dialog>
                        )}

                      </div>
                    </div>

                    {/* Course Cards */}
                    {visibleCourses.length > 0 && (
                      <div className="mb-5">
                        <DroppableArea droppableId="root-courses" type="COURSE" className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {visibleCourses.map((course, index) => (
                            <DraggableItem key={course.id} id={course.id} index={index} isAdmin={canEdit}>
                              <CourseCard
                                course={course}
                                quizCount={getRecursiveQuizCount(course.id)}
                                subjectCount={subjects.filter(s => sameId(s.course_id, course.id) && accessibleIds.has(String(s.id))).length}
                                isAdmin={canEdit}
                                onEdit={setEditingCourse}
                                onDelete={(id) => deleteCourseMutation.mutate(id)}
                                onClick={() => navigateToContainer({ ...course, type: 'course' })}
                              />
                            </DraggableItem>
                          ))}
                        </DroppableArea>
                      </div>
                    )}

                    {/* Materias sin curso (Oculto por requerimiento) */}
                    {/* {unassignedSubjects.length > 0 && (
                  <div className="mb-5">
                    <h2 className="text-lg font-semibold text-gray-700 mb-3 flex items-center gap-2">
                      <BookOpen className="w-5 h-5" /> Materias
                    </h2>
                    <DroppableArea droppableId="root-subjects" type="SUBJECT" className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {unassignedSubjects.map((subject, index) => (
                        <DraggableItem key={subject.id} id={subject.id} index={index} isAdmin={canEdit}>
                          <SubjectCard
                            subject={subject}
                            quizCount={getRecursiveQuizCount(subject.id)}
                            stats={getSubjectStats(subject.id)}
                            isAdmin={canEdit}
                            onDelete={(id) => deleteSubjectMutation.mutate(id)}
                            onEdit={setEditingSubject}
                            onClick={() => { setSelectedSubject(subject); setView('list'); }}
                            onReviewWrong={handleReviewWrongBySubject}
                          />
                        </DraggableItem>
                      ))}
                    </DroppableArea>
                  </div>
                )} */}

                    {visibleCourses.length === 0 && (
                      <div className="flex flex-col items-center justify-center py-14 px-4 rounded-xl bg-white border border-slate-200">
                        <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center mb-5">
                          <BookOpen className="w-7 h-7 text-slate-400" />
                        </div>
                        <h3 className="text-lg font-bold text-slate-800 mb-1.5">
                          {coursesLoading ? 'Cargando cursos…' : coursesError ? 'No se pudieron cargar los cursos' : isAdmin ? 'Sin contenido aún' : 'Sin cursos asignados'}
                        </h3>
                        <p className="text-sm text-slate-500 mb-6 text-center max-w-sm leading-relaxed">
                          {coursesLoading ? 'Espera mientras consultamos tus cursos.' : coursesError ? coursesError.message : currentUser?.managed_student ? 'Tu cuenta no tiene cursos asignados. Contacta al administrador para que revise tu acceso.' : isAdmin
                            ? 'Crea tu primer curso para comenzar a organizar el contenido.'
                            : 'Ingresa un código de curso para acceder al contenido.'}
                        </p>
                        {coursesError && <Button onClick={() => reloadCourses()}>Reintentar</Button>}
                        {!coursesLoading && !coursesError && !isAdmin && !currentUser?.managed_student && (
                          <Button
                            onClick={() => setShowJoinModal(true)}
                            className="bg-primary hover:bg-primary/90"
                          >
                            <Plus className="w-4 h-4 mr-2" />
                            Ingresar código
                          </Button>
                        )}
                      </div>
                    )}
                  </motion.div>
                )}

                {/* Explorer Mode - Unified */}
                {explorerMode && !editingCourse && !editingSubject && !editingFolder && !editingQuiz && (
                  <motion.div key="explorer-unified" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0 } }}>
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                      <div>
                        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">Explorador</h1>
                        <p className="text-sm text-slate-500 mt-1">Arrastra elementos para organizarlos</p>
                      </div>
                      <Button
                        onClick={() => setExplorerMode(false)}
                        variant="outline"
                        className="text-xs sm:text-sm h-9"
                      >
                        Salir
                      </Button>
                    </div>

                    <FileExplorer
                      onImportQuiz={openQuizImporter}
                      quizProgressById={quizProgressById}
                      containers={buildContainers(courses, folders, subjects)}
                      quizzes={quizzes}
                      isAdmin={isAdmin}
                      currentContainerId={null}
                      onMoveItems={async (items, targetId, targetType) => {
                        await moveItemsInBackend(items, targetId, targetType, {
                          containers: catalogContainers,
                          quizzes,
                          updateFolder: (params) => updateFolderMutation.mutateAsync(params),
                          updateSubject: (params) => updateSubjectMutation.mutateAsync(params),
                          updateQuiz: (params) => updateQuizMutation.mutateAsync(params)
                        });
                        queryClient.invalidateQueries({ queryKey: ['quizzes'] });
                        queryClient.invalidateQueries({ queryKey: ['subjects'] });
                        queryClient.invalidateQueries({ queryKey: ['folders'] });
                        queryClient.invalidateQueries({ queryKey: ['courses'] });
                      }}
                      onChangeType={async (itemId, fromType, toType) => {
                        try {
                          let originalItem;
                          if (fromType === 'course') {
                            originalItem = courses.find(c => c.id === itemId);
                          } else if (fromType === 'folder') {
                            originalItem = folders.find(f => f.id === itemId);
                          } else if (fromType === 'subject') {
                            originalItem = subjects.find(s => s.id === itemId);
                          }

                          if (!originalItem) return;

                          const { id, created_date, updated_date, created_by, ...commonData } = originalItem;

                          if (fromType === 'course') {
                            await client.entities.Course.delete(itemId);
                          } else if (fromType === 'folder') {
                            await client.entities.Folder.delete(itemId);
                          } else if (fromType === 'subject') {
                            await client.entities.Subject.delete(itemId);
                          }

                          if (toType === 'course') {
                            await client.entities.Course.create(commonData);
                          } else if (toType === 'folder') {
                            await client.entities.Folder.create(commonData);
                          } else if (toType === 'subject') {
                            await client.entities.Subject.create(commonData);
                          }

                          queryClient.invalidateQueries({ queryKey: ['courses'] });
                          queryClient.invalidateQueries({ queryKey: ['folders'] });
                          queryClient.invalidateQueries({ queryKey: ['subjects'] });
                        } catch (error) {
                          console.error('Error cambiando tipo:', error);
                        }
                      }}
                      onItemClick={(type, item) => {
                        if (type === 'quiz') {
                          const quiz = quizzes.find(q => q.id === item.id);
                          if (quiz) {
                            setExplorerMode(false);
                            handleStartQuiz(quiz, quiz.total_questions, 'all', attempts.filter(a => a.quiz_id === quiz.id));
                          }
                        }
                      }}
                    />
                  </motion.div>
                )}

                {/* Subjects View (inside a course or folder) */}
                {view === 'subjects' && !catalogFiltering && (selectedCourse || currentFolderId) && !editingCourse && !editingSubject && !editingFolder && !editingQuiz && !showBulkUploader && !showAIGenerator && !showUploader && !explorerMode && (
                  <motion.div key="subjects" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0 } }}>

                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
                      <div>
                        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                          {currentFolderId
                            ? folders.find(f => sameId(f.id, currentFolderId))?.name
                            : selectedSubject
                              ? selectedSubject.name
                              : selectedCourse?.name
                          }
                        </h1>
                      </div>
                      {isAdmin && (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="outline"
                            className="text-xs sm:text-sm h-9"
                            onClick={() => openQuizImporter()}
                          >
                            <Upload className="w-4 h-4 mr-2" />
                            Importar JSON
                          </Button>
                          <Dialog open={showFolderDialog} onOpenChange={setShowFolderDialog}>
                            <DialogTrigger asChild>
                              <Button variant="outline" className="text-xs sm:text-sm h-9">
                                <Folder className="w-4 h-4 mr-2" /> Nueva carpeta
                              </Button>
                            </DialogTrigger>
                            <DialogContent>
                              <DialogHeader><DialogTitle>Crear carpeta (parcial)</DialogTitle></DialogHeader>
                              <div className="space-y-4 mt-4">
                                <div>
                                  <Label>Nombre</Label>
                                  <Input value={newItem.name} onChange={(e) => setNewItem({ ...newItem, name: e.target.value })} placeholder="Ej: Parcial 1" />
                                </div>
                                <Button onClick={() => createFolderMutation.mutate({ ...newItem, course_id: selectedCourse?.id, parent_id: currentFolderId })} className="w-full bg-primary hover:bg-primary/90">
                                  Crear carpeta
                                </Button>
                              </div>
                            </DialogContent>
                          </Dialog>
                          {!currentFolderId && (
                            <Dialog open={showSubjectDialog} onOpenChange={setShowSubjectDialog}>
                              <DialogTrigger asChild>
                                <Button className="bg-primary hover:bg-primary/90 text-xs sm:text-sm h-9">
                                  <Plus className="w-4 h-4 mr-2" /> Nueva materia
                                </Button>
                              </DialogTrigger>
                              <DialogContent>
                                <DialogHeader><DialogTitle>Crear nueva materia</DialogTitle></DialogHeader>
                                <div className="space-y-4 mt-4">
                                  <div>
                                    <Label>Nombre</Label>
                                    <Input value={newItem.name} onChange={(e) => setNewItem({ ...newItem, name: e.target.value })} placeholder="Ej: Anatomía" />
                                  </div>

                                  <div>
                                    <Label>Color</Label>
                                    <input type="color" value={newItem.color} onChange={(e) => setNewItem({ ...newItem, color: e.target.value })} className="w-full h-10 rounded-md border cursor-pointer" />
                                  </div>
                                  <Button onClick={() => createSubjectMutation.mutate({ ...newItem, course_id: selectedCourse?.id, folder_id: currentFolderId })} className="w-full bg-primary hover:bg-primary/90">
                                    Crear materia
                                  </Button>
                                </div>
                              </DialogContent>
                            </Dialog>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Tabs for Quizzes/Resources - Folder Level */}
                    {(currentFolderId || selectedCourse) && (
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                        <div className="flex flex-wrap gap-1 bg-slate-100 rounded-lg p-1 w-fit max-w-full">
                          <button
                            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all cursor-pointer ${activeTab === 'quizzes' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-700'}`}
                            onClick={() => setActiveTab('quizzes')}
                          >
                            Contenido del curso
                          </button>
                          <button
                            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all cursor-pointer ${activeTab === 'resources' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-700'}`}
                            onClick={() => setActiveTab('resources')}
                          >
                            Recursos ({currentLevelResources.length})
                          </button>
                        </div>

                        {activeTab === 'resources' && canEdit && (
                          <Button
                            size="sm"
                            onClick={() => {
                              setEditingResource(null);
                              setShowResourceEditor(true);
                            }}
                            className="bg-primary hover:bg-primary/90 text-xs sm:text-sm h-9 cursor-pointer"
                          >
                            <Upload className="w-4 h-4 mr-2" /> Subir Recurso
                          </Button>
                        )}
                      </div>
                    )}

                    {/* Resources Tab - Folder Level */}
                    {activeTab === 'resources' ? (
                      <div className="mb-6">
                        {currentLevelResources.length > 0 ? (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                            {currentLevelResources.map(resource => (
                              <ResourceCard
                                key={resource.id}
                                resource={resource}
                                canEdit={canEdit}
                                onClick={(r) => setViewingResource(r)}
                                onEdit={(r) => {
                                  setEditingResource(r);
                                  setShowResourceEditor(true);
                                }}
                                onDelete={(id) => {
                                  if (confirm('¿Estás seguro de eliminar este recurso?')) {
                                    deleteResourceMutation.mutate(id);
                                  }
                                }}
                              />
                            ))}
                          </div>
                        ) : (
                          <div className="text-center py-16 px-4 rounded-2xl bg-white/60 border border-slate-200/50">
                            <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-4">
                              <Video className="w-6 h-6 text-slate-400" />
                            </div>
                            <h3 className="text-base font-bold text-slate-800 mb-1">Sin recursos en esta carpeta</h3>
                            <p className="text-sm text-slate-500 mb-4 max-w-sm mx-auto">
                              {canEdit ? 'Añade videos, documentos o enlaces para complementar el estudio.' : 'Cuando tu docente añada material de estudio, aparecerá aquí.'}
                            </p>
                            {canEdit && (
                              <Button size="sm" onClick={() => { setEditingResource(null); setShowResourceEditor(true); }} className="bg-primary hover:bg-primary/90 cursor-pointer">
                                <Upload className="w-4 h-4 mr-2" /> Subir recurso
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      /* Quizzes / Folders Tab Content */
                      <>
                        <DroppableArea
                          droppableId={(currentFolderId ? `folder-${currentFolderId}` : `course-${selectedCourse?.id}`) + '|FOLDER'}
                          type="FOLDER"
                          className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4"
                        >
                          {currentCourseFolders.map((folder, index) => (
                            <DraggableItem key={folder.id} id={folder.id} index={index} isAdmin={canEdit}>
                              <FolderCard
                                folder={folder}
                                itemCount={getRecursiveQuizCount(folder.id)}
                                progress={getFolderProgress(folder.id)}
                                isAdmin={canEdit}
                                onDelete={(id) => deleteFolderMutation.mutate(id)}
                                onEdit={setEditingFolder}
                                onClick={() => navigateToContainer({ ...folder, type: 'folder' })}
                              />
                            </DraggableItem>
                          ))}
                        </DroppableArea>
                        <DroppableArea
                          droppableId={(currentFolderId ? `folder-${currentFolderId}` : `course-${selectedCourse?.id}`) + '|SUBJECT'}
                          type="SUBJECT"
                          className="grid grid-cols-1 md:grid-cols-2 gap-3"
                        >
                          {currentFolderSubjects.map((subject, index) => (
                            <DraggableItem key={subject.id} id={subject.id} index={index} isAdmin={canEdit}>
                              <SubjectCard
                                subject={subject}
                                quizCount={getRecursiveQuizCount(subject.id)}
                                stats={getSubjectStats(subject.id)}
                                isAdmin={canEdit}
                                onDelete={(id) => deleteSubjectMutation.mutate(id)}
                                onEdit={setEditingSubject}
                                onClick={() => navigateToContainer({ ...subject, type: 'subject' })}
                                onReviewWrong={handleReviewWrongBySubject}
                              />
                            </DraggableItem>
                          ))}
                        </DroppableArea>

                        {/* Quizzes dentro de carpeta */}
                        {(currentFolderQuizzes.length > 0 || (currentCourseFolders.length === 0 && currentFolderSubjects.length === 0)) && (
                          <div className="mt-6">
                            <div className="space-y-4">
                              <div className="flex items-center justify-between">
                                <h2 className="text-lg font-semibold text-gray-700 flex items-center gap-2">
                                  <BookOpen className="w-5 h-5 text-indigo-600" /> Cuestionarios ({currentFolderQuizzes.length})
                                </h2>
                              </div>
                              {currentFolderQuizzes.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-12 px-4 rounded-2xl bg-white/60 border border-slate-200/50">
                                  <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mb-4">
                                    <BookOpen className="w-6 h-6 text-slate-400" />
                                  </div>
                                  <h3 className="text-base font-bold text-slate-800 mb-1">Sin cuestionarios</h3>
                                  <p className="text-sm text-slate-600 mb-4">{canEdit ? 'Importa un cuestionario para comenzar.' : 'Tu docente aún no ha publicado cuestionarios en esta sección.'}</p>
                                  {canEdit && (
                                    <Button onClick={() => openQuizImporter()} size="sm" className="bg-primary hover:bg-primary/90">
                                      <Upload className="w-4 h-4 mr-2" /> Importar JSON
                                    </Button>
                                  )}
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  {currentFolderQuizzes.map((quiz) => (
                                    <QuizListItem
                                      key={quiz.id}
                                      quiz={quiz}
                                      attempts={attempts.filter(a => sameId(a.quiz_id, quiz.id))}
                                      progress={quizProgressById[quiz.id]}
                                      isAdmin={canEdit}
                                      onStart={handleStartQuiz}
                                      onEdit={setEditingQuiz}
                                      onMove={(q) => { setMovingQuiz(q); setMoveTargetKey(''); }}
                                      onDelete={(id) => deleteQuizMutation.mutate(id)}
                                    />
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </>
                    )}

                  </motion.div>
                )}



                {/* Quiz List View */}
                {view === 'list' && !catalogFiltering && selectedSubject && !showUploader && !editingQuiz && !editingFolder && !editingSubject && !editingCourse && !showAIGenerator && !explorerMode && (
                  <div>
                    <motion.div key="list" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0 } }}>

                      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
                        <div>
                          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">{selectedSubject.name}</h1>
                          <p className="text-sm text-slate-500 mt-0.5">
                            {activeTab === 'resources'
                              ? `${currentLevelResources.length} ${currentLevelResources.length === 1 ? 'recurso' : 'recursos'}`
                              : `${getRecursiveQuizCount(selectedSubject.id)} cuestionarios en esta materia`
                            }
                          </p>
                        </div>
                        {isAdmin && (
                          <div className="flex flex-wrap gap-2">
                            {activeTab === 'resources' ? (
                              <Button
                                onClick={() => { setEditingResource(null); setShowResourceEditor(true); }}
                                className="bg-primary hover:bg-primary/90 text-xs sm:text-sm h-9 cursor-pointer"
                              >
                                <Upload className="w-4 h-4 mr-2" /> Subir Recurso
                              </Button>
                            ) : (
                              <>
                                <Button onClick={() => openQuizImporter()} variant="outline" className="text-xs sm:text-sm h-9">
                                  <Upload className="w-4 h-4 mr-2" /> Importar JSON
                                </Button>

                                <Button onClick={() => setEditingQuiz({ title: '', subject_id: selectedSubject.id, questions: [] })} className="bg-primary hover:bg-primary/90 text-xs sm:text-sm h-9">
                                  <Plus className="w-4 h-4 mr-2" /> Nuevo
                                </Button>

                                <Dialog open={showFolderDialog} onOpenChange={setShowFolderDialog}>
                                  <DialogTrigger asChild>
                                    <Button variant="outline" className="text-xs sm:text-sm h-9">
                                      <FolderPlus className="w-4 h-4 mr-2" /> Carpeta
                                    </Button>
                                  </DialogTrigger>
                                  <DialogContent>
                                    <DialogHeader><DialogTitle>Crear carpeta en {selectedSubject.name}</DialogTitle></DialogHeader>
                                    <div className="space-y-4 mt-4">
                                      <div>
                                        <Label>Nombre</Label>
                                        <Input value={newItem.name} onChange={(e) => setNewItem({ ...newItem, name: e.target.value })} placeholder="Ej: Módulo 1" />
                                      </div>
                                      <Button onClick={() => createFolderMutation.mutate({ ...newItem, subject_id: selectedSubject.id })} className="w-full bg-primary hover:bg-primary/90">
                                        Crear carpeta
                                      </Button>
                                    </div>
                                  </DialogContent>
                                </Dialog>
                              </>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Tabs for Quizzes / Resources - Subject Level */}
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                        <div className="flex flex-wrap gap-1 bg-slate-100 rounded-lg p-1 w-fit max-w-full">
                          <button
                            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all cursor-pointer ${activeTab === 'quizzes' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-700'}`}
                            onClick={() => setActiveTab('quizzes')}
                          >
                            Cuestionarios ({getRecursiveQuizCount(selectedSubject.id)})
                          </button>
                          <button
                            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all cursor-pointer ${activeTab === 'resources' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-700'}`}
                            onClick={() => setActiveTab('resources')}
                          >
                            Recursos ({currentLevelResources.length})
                          </button>
                        </div>
                      </div>

                      {/* Resources Tab Content for Subject */}
                      {activeTab === 'resources' ? (
                        <div className="mb-6">
                          {currentLevelResources.length > 0 ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                              {currentLevelResources.map(resource => (
                                <ResourceCard
                                  key={resource.id}
                                  resource={resource}
                                  canEdit={canEdit}
                                  onClick={(r) => setViewingResource(r)}
                                  onEdit={(r) => {
                                    setEditingResource(r);
                                    setShowResourceEditor(true);
                                  }}
                                  onDelete={(id) => {
                                    if (confirm('¿Estás seguro de eliminar este recurso?')) {
                                      deleteResourceMutation.mutate(id);
                                    }
                                  }}
                                />
                              ))}
                            </div>
                          ) : (
                            <div className="text-center py-16 px-4 rounded-2xl bg-white/60 border border-slate-200/50">
                              <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-4">
                                <Video className="w-6 h-6 text-slate-400" />
                              </div>
                              <h3 className="text-base font-bold text-slate-800 mb-1">Sin recursos en {selectedSubject.name}</h3>
                              <p className="text-sm text-slate-500 mb-4 max-w-sm mx-auto">
                                {canEdit ? 'Añade videos, documentos o enlaces para complementar esta materia.' : 'Cuando tu docente añada material de estudio, aparecerá aquí.'}
                              </p>
                              {canEdit && (
                                <Button size="sm" onClick={() => { setEditingResource(null); setShowResourceEditor(true); }} className="bg-primary hover:bg-primary/90 cursor-pointer">
                                  <Upload className="w-4 h-4 mr-2" /> Subir recurso
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <>
                          {/* Carpetas dentro de la materia con droppable */}
                          {subjectFolders.length > 0 && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
                              {subjectFolders.map((folder) => (
                                <DroppableArea key={folder.id} droppableId={`folder-${folder.id}`} type="QUIZ" className="h-full">
                                  <FolderCard
                                    folder={folder}
                                    itemCount={getRecursiveQuizCount(folder.id)}
                                    progress={getFolderProgress(folder.id)}
                                    isAdmin={isAdmin}
                                    onDelete={(id) => deleteFolderMutation.mutate(id)}
                                    onEdit={setEditingFolder}
                                    onClick={() => navigateToContainer({ ...folder, type: 'folder' })}
                                  />
                                </DroppableArea>
                              ))}
                            </div>
                          )}

                          {subjectQuizzes.length === 0 && subjectFolders.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-16 px-4 rounded-2xl bg-white/60 border border-slate-200/50">
                              <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mb-4">
                                <BookOpen className="w-6 h-6 text-slate-400" />
                              </div>
                              <h3 className="text-base font-bold text-slate-800 mb-1">Sin cuestionarios</h3>
                              <p className="text-sm text-slate-500 mb-5 text-center max-w-xs">
                                {isAdmin ? 'Importa un archivo JSON o crea un cuestionario.' : 'Tu docente aún no ha publicado cuestionarios en esta materia.'}
                              </p>
                              {isAdmin && (
                                <div className="flex flex-wrap gap-2 justify-center">
                                  <Button onClick={() => openQuizImporter()} variant="outline" size="sm">
                                    <Upload className="w-4 h-4 mr-2" /> Importar JSON
                                  </Button>
                                  <Button size="sm" className="bg-primary hover:bg-primary/90" onClick={() => setEditingQuiz({ title: '', subject_id: selectedSubject.id, questions: [] })}>
                                    <Plus className="w-4 h-4 mr-2" /> Crear
                                  </Button>
                                </div>
                              )}
                            </div>
                          ) : (
                            <DroppableArea droppableId={`subject-${selectedSubject.id}`} type="QUIZ" className="space-y-2.5">
                              {subjectQuizzes.map((quiz, index) => (
                                <DraggableItem key={quiz.id} id={quiz.id} index={index} isAdmin={isAdmin}>
                                  <QuizListItem
                                    quiz={quiz}
                                    attempts={attempts.filter(a => sameId(a.quiz_id, quiz.id))}
                                    progress={quizProgressById[quiz.id]}
                                    isAdmin={isAdmin}
                                    onStart={handleStartQuiz}
                                    onEdit={setEditingQuiz}
                                    onMove={(q) => { setMovingQuiz(q); setMoveTargetKey(''); }}
                                    onDelete={(id) => deleteQuizMutation.mutate(id)}
                                  />
                                </DraggableItem>
                              ))}
                            </DroppableArea>
                          )}
                        </>
                      )}
                    </motion.div>
                  </div>
                )}





                {/* Quiz View */}
                {view === 'quiz' && selectedQuiz && !swipeMode && (
                  <motion.div key="quiz" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0 } }}>
                    <QuestionView
                      key={currentQuestionIndex}
                      question={selectedQuiz.questions[currentQuestionIndex]}
                      questionNumber={currentQuestionIndex + 1}
                      totalQuestions={selectedQuiz.questions.length}
                      correctAnswers={score}
                      wrongAnswers={wrongAnswers.length}
                      onAnswer={handleAnswer}
                      onCorrectAnswer={inputs => handleCorrectAnswer(currentQuestionIndex, inputs)}
                      onNext={handleNextQuestion}
                      savedAnswer={answerLog[currentQuestionIndex]}
                      answerLog={answerLog}
                      onBack={handleExitQuiz}
                      previousAttempts={attempts.filter(a => a.quiz_id === selectedQuiz.id)}
                      quizId={selectedQuiz.id}
                      userEmail={currentUser?.email}
                      settings={quizSettings}
                      quizTitle={selectedQuiz.title}
                      subjectId={selectedQuiz.subject_id}
                      sessionId={currentSessionId}
                      onMarkForReview={handleMarkForReview}
                      initialIsMarked={markedQuestions.has(selectedQuiz.questions[currentQuestionIndex].id || selectedQuiz.questions[currentQuestionIndex].question)}
                    />
                  </motion.div>
                )}

                {/* Swipe Quiz Mode */}
                {view === 'quiz' && selectedQuiz && swipeMode && (
                  <motion.div key="swipe-quiz" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0 } }}>
                    <SwipeQuizMode
                      questions={selectedQuiz.questions}
                      onComplete={handleSwipeComplete}
                      onExit={handleExitQuiz}
                    />
                  </motion.div>
                )}

                {/* Results View */}
                {view === 'results' && selectedQuiz && (
                  <motion.div key="results" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, transition: { duration: 0 } }}>
                    <ResultsView
                      score={score}
                      totalQuestions={selectedQuiz.questions.length}
                      wrongAnswers={wrongAnswers}
                      onCorrectAnswer={handleCorrectAnswer}
                      correctAnswers={correctAnswers}
                      answeredQuestions={score + wrongAnswers.length}
                      isPartial={score + wrongAnswers.length < selectedQuiz.questions.length}
                      onRetry={handleRetry}
                      onRetryWrong={handleRetryWrongQuestions}
                      onHome={() => { setSelectedQuiz(null); setView(currentFolderId ? 'subjects' : selectedSubject ? 'list' : selectedCourse ? 'subjects' : 'home'); }}
                    />
                    <details className="mx-auto mb-8 max-w-lg rounded-xl border bg-white p-4 [overflow-wrap:anywhere]">
                      <summary className="cursor-pointer font-medium">Reportar errores en las preguntas</summary>
                      {selectedQuiz.questions.map((q, i) => (
                        <div key={questionIdentity(q) || i} className="space-y-2 border-t py-4">
                          <p className="text-sm">{q.question || q.prompt}</p>
                          <ReportQuestionButton quizId={selectedQuiz.id} question={q} />
                        </div>
                      ))}
                    </details>
                  </motion.div>
                )}
              </AnimatePresence>


              {/* Course Join Modal */}
              <CourseJoinModal
                open={showJoinModal}
                onClose={() => setShowJoinModal(false)}
                currentUser={currentUser}
              />

              {/* Resume Quiz Modal */}
              <ResumeQuizModal
                open={resumeModalState.open}
                onClose={() => setResumeModalState(prev => ({ ...prev, open: false }))}
                onResume={handleResumeFromModal}
                onRestart={handleRestartFromModal}
                quizTitle={resumeModalState.quiz?.title || resumeModalState.quiz?.m?.t || 'Cuestionario'}
                currentQuestion={resumeModalState.currentQuestion}
                totalQuestions={resumeModalState.totalQuestions}
                score={resumeModalState.score}
              />
            </div>
          </div>
        </DragDropContext >

        {/* Resource Editor Modal */}
        {
          showResourceEditor && (
            <ResourceEditor
              open={showResourceEditor}
              onOpenChange={setShowResourceEditor}
              resource={editingResource}
              parentContext={{
                course_id: selectedCourse?.id,
                subject_id: selectedSubject?.id,
                folder_id: currentFolderId
              }}
              onSave={async (data) => {
                if (editingResource) {
                  await updateResourceMutation.mutateAsync({ id: editingResource.id, data });
                } else {
                  await createResourceMutation.mutateAsync(data);
                }
              }}
            />
          )
        }

        {/* Resource Viewer Modal */}
        {
          viewingResource && (
            <ResourceViewer
              open={!!viewingResource}
              onOpenChange={(open) => !open && setViewingResource(null)}
              resource={viewingResource}
            />
          )
        }
        {/* Move Quiz to Specific Folder / Subject / Course Dialog */}
        <Dialog open={Boolean(movingQuiz)} onOpenChange={(open) => { if (!open) { setMovingQuiz(null); setMoveTargetKey(''); } }}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <FolderInput className="h-5 w-5 text-primary" aria-hidden="true" />
                Mover cuestionario
              </DialogTitle>
            </DialogHeader>
            {movingQuiz && (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
                  <p className="font-semibold text-slate-900">{movingQuiz.title || 'Cuestionario'}</p>
                  <p className="mt-0.5 text-xs text-slate-500">Elige el curso, materia o carpeta destino.</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="move-quiz-destination">Carpeta o destino</Label>
                  <select
                    id="move-quiz-destination"
                    value={moveTargetKey}
                    onChange={(e) => setMoveTargetKey(e.target.value)}
                    disabled={isMovingQuiz}
                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <option value="">Selecciona un destino…</option>
                    <option value="root">Directorio general (sin carpeta)</option>
                    {[...catalogContainers]
                      .sort((a, b) => contentPath(a, catalogContainers).localeCompare(contentPath(b, catalogContainers), 'es', { sensitivity: 'base' }))
                      .map((entry) => (
                        <option key={`${entry.type}-${entry.id}`} value={`${entry.type}-${entry.id}`}>
                          {contentPath(entry, catalogContainers)}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="outline" disabled={isMovingQuiz} onClick={() => { setMovingQuiz(null); setMoveTargetKey(''); }}>
                    Cancelar
                  </Button>
                  <Button
                    disabled={!moveTargetKey || isMovingQuiz}
                    onClick={async () => {
                      setIsMovingQuiz(true);
                      try {
                        const target = moveTargetKey === 'root' ? { id: null, type: null } : parseContentKey(moveTargetKey);
                        await moveItemsInBackend([{ id: movingQuiz.id, type: 'quiz' }], target.id, target.type, {
                          updateFolder: updateFolderMutation.mutateAsync,
                          updateSubject: updateSubjectMutation.mutateAsync,
                          updateQuiz: updateQuizMutation.mutateAsync,
                          containers: catalogContainers,
                          quizzes
                        });
                        queryClient.invalidateQueries({ queryKey: ['quizzes'] });
                        toast.success('Cuestionario movido correctamente');
                        setMovingQuiz(null);
                        setMoveTargetKey('');
                      } catch (error) {
                        toast.error(error?.message || 'No se pudo mover el cuestionario');
                      } finally {
                        setIsMovingQuiz(false);
                      }
                    }}
                  >
                    {isMovingQuiz ? 'Moviendo…' : 'Mover aquí'}
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Global Import JSON Dialog */}
        <Dialog open={showGlobalUploaderDialog} onOpenChange={setShowGlobalUploaderDialog}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold text-slate-900 flex items-center gap-2">
                <Upload className="w-5 h-5 text-indigo-600" />
                Importar / Cargar Cuestionario desde JSON
              </DialogTitle>
            </DialogHeader>
            <p className="text-sm text-slate-600">Destino: {importDestination?.name || 'Directorio general'}. Se guardará como borrador para revisar antes de publicarlo.</p>
            <Tabs defaultValue="import" className="mt-2">
              <TabsList>
                <TabsTrigger value="import">Importar</TabsTrigger>
                <TabsTrigger value="template">Estructura base</TabsTrigger>
              </TabsList>
              <TabsContent value="template" className="mt-4">
                <QuizTemplatePanel />
              </TabsContent>
              <TabsContent value="import" forceMount className="mt-4 data-[state=inactive]:hidden">
                <FileUploader
                  onUploadSuccess={async (data) => {
                    if (!isAdmin || !importDestination) return;
                    const { name, ...destination } = importDestination;
                    const payload = prepareQuizImport(data, destination, true);
                    await client.entities.Quiz.create(payload);
                    setShowGlobalUploaderDialog(false);
                    queryClient.invalidateQueries({ queryKey: ['quizzes'] });
                    toast.success('Borrador importado en ' + name);
                  }}
                  jsonOnly={true}
                />
              </TabsContent>
            </Tabs>
          </DialogContent>
        </Dialog>
      </div >
    </div >
  );
}
