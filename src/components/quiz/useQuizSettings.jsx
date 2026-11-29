import { useState, useEffect } from 'react';
import { client } from '@/api/client';
import { DEFAULT_QUIZ_SETTINGS, resolveQuizSettings } from '@/lib/quiz-settings';

export default function useQuizSettings(quizId, subjectId, folderId, courseId) {
  const [settings, setSettings] = useState(DEFAULT_QUIZ_SETTINGS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    client.entities.QuizSettings.list()
      .then(records => {
        if (active) setSettings(resolveQuizSettings(records, { quizId, subjectId, folderId, courseId }));
      })
      .catch(error => {
        console.error('Error loading quiz settings:', error);
        if (active) setSettings(DEFAULT_QUIZ_SETTINGS);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [quizId, subjectId, folderId, courseId]);

  return { settings, loading };
}
