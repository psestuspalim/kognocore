import { fromCompactFormat, isSimplifiedFormat, fromSimplifiedFormat } from './quiz-formats.js';
import { normalizeExpandedQuiz, normalizeQuizQuestion, validateNormalizedQuiz } from './quiz-normalization.js';

export const processJsonData = (data, fileName = 'Quiz') => {
    if (!data || typeof data !== 'object') throw new Error('El JSON debe contener un cuestionario.');
    const rawQuestions = Array.isArray(data) ? data : data.items || data.preguntas || data.questions || data.q || data.quiz || (data.pregunta ? [data] : []);
    if (Array.isArray(rawQuestions)) {
      const missingPrompts = rawQuestions.flatMap((question, index) => !String(question?.question ?? question?.prompt ?? question?.pregunta ?? question?.enunciado ?? question?.text ?? question?.texto ?? question?.x ?? '').trim()
        ? [{ text: `P${index + 1}: falta el enunciado.`, qIndex: index + 1 }] : []);
      if (missingPrompts.length) {
        const error = new Error(missingPrompts.map((item) => item.text).join(' '));
        error.validationErrors = missingPrompts;
        throw error;
      }
    }
    let questions = [];
    let title = fileName.replace(/\.(json|txt)$/i, '');
    let description = '';

    // FORMATO SIMPLIFICADO ESPAÑOL { id, pregunta, opciones, correcta, justificacion, serie }
    if (isSimplifiedFormat(data)) {
      const simplified = fromSimplifiedFormat(data);
      title = simplified.title !== 'Cuestionario' ? simplified.title : title;
      description = simplified.description || '';
      questions = simplified.questions;
    }

    // FORMATO NUEVO {t, q} con estructura compacta
    else if ((data.t || data.m || (!data.metadata && data.q?.[0]?.x)) && Array.isArray(data.q)) {
      const expanded = fromCompactFormat(data);
      title = expanded.title || title;
      description = expanded.description || '';
      questions = expanded.questions;
    }
    // FORMATO ARRAY DIRECTO
    else if (Array.isArray(data)) {
      questions = data.map(normalizeQuizQuestion);
    }
    // FORMATO METADATA NUEVO {metadata, q}
    else if (data.metadata && data.q && Array.isArray(data.q)) {
      title = data.metadata.title || title;
      description = `Tema: ${data.metadata.tp || ''} (${data.metadata.total} preguntas)`;
      const difMap = { 1: 'fácil', 2: 'moderado', 3: 'difícil' };

      questions = data.q.map((q, index) => normalizeQuizQuestion({
        ...q,
        question: q.x,
        type: q.qt || 'multiple-choice',
        difficulty: difMap[q.dif] || 'moderado',
        bloomLevel: 'Comprender',
        tags: [data.metadata.sj, data.metadata.tp, q.sb].filter(Boolean),
        answerOptions: q.o
      }, index));
    }
    // FORMATO CON WRAPPER 'quiz'
    else if (data.quiz && Array.isArray(data.quiz)) {
      title = data.title || title;
      description = data.description || '';
      questions = data.quiz.map(normalizeQuizQuestion);
    }
    // FORMATO COMPLETO ESTÁNDAR
    else if (data.bloque || data.items || data.preguntas) {
      title = data.title || data.titulo || data.bloque?.titulo || title;
      description = data.description || (data.bloque ? `Sesión: ${data.bloque.sesion || ''} | Páginas: ${data.bloque.paginas || ''}` : '');
      const raw = data.items || data.preguntas || data.questions || [];
      if (!Array.isArray(raw)) throw new Error('Las preguntas deben estar en un array.');
      questions = raw.map((q, idx) => normalizeQuizQuestion(q, idx));
    }
    else if (data.questions && Array.isArray(data.questions)) {
      title = data.title || title;
      description = data.description || '';
      questions = data.questions.map(normalizeQuizQuestion);
    }
    else {
      throw new Error('Formato JSON no reconocido');
    }

    const normalized = normalizeExpandedQuiz({ ...(Array.isArray(data) ? {} : data), title, description, questions }, title);
    if (data.bloque) normalized.bloque = data.bloque;
    const validationErrors = validateNormalizedQuiz(normalized);
    if (validationErrors.length > 0) {
      const error = new Error(validationErrors.map((item) => item.text).join(' '));
      error.validationErrors = validationErrors;
      throw error;
    }
    return normalized;
  };

export function prepareQuizImport(data, destination, isHidden = true) {
  const { id, created_date, updated_date, created_by, ...quiz } = data;
  return { ...quiz, ...destination, is_hidden: isHidden, total_questions: quiz.questions.length };
}
