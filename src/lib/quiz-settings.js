export const DEFAULT_QUIZ_SETTINGS = {
  show_options: true,
  show_feedback: true,
  show_reflection: false,
  show_error_analysis: false,
  show_schema: false,
  show_notes: false,
  show_hint: false,
};

// Only explicit switches override inherited values; missing fields keep defaults.
export function resolveQuizSettings(records = [], { quizId, subjectId, folderId, courseId } = {}) {
  const settings = { ...DEFAULT_QUIZ_SETTINGS };
  for (const [type, id] of [['course', courseId], ['folder', folderId], ['subject', subjectId], ['quiz', quizId]]) {
    if (id == null) continue;
    const record = records.find(item => item.entity_type === type && String(item.entity_id) === String(id));
    for (const key of Object.keys(settings)) {
      if (typeof record?.[key] === 'boolean') settings[key] = record[key];
    }
  }
  return settings;
}
