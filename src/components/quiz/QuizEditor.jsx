import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Trash2, Plus, Save, X, ChevronDown, ChevronUp, Settings, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import QuizSettingsPanel from '../admin/QuizSettingsPanel';
import { normalizeExpandedQuiz, validateNormalizedQuiz, OPEN_ENDED_TYPES } from '@/lib/quiz-normalization';

export default function QuizEditor({ quiz, subjects = [], onSave, onCancel }) {
  const [editedQuiz, setEditedQuiz] = useState(() => ({
    ...quiz,
    questions: structuredClone(normalizeExpandedQuiz(quiz).questions),
    is_hidden: quiz?.is_hidden || false
  }));
  const [expandedQuestion, setExpandedQuestion] = useState(null);
  const [validationError, setValidationError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [answerDrafts, setAnswerDrafts] = useState({});

  const updateQuestion = (index, field, value) => {
    const newQuestions = [...editedQuiz.questions];
    newQuestions[index] = { ...newQuestions[index], [field]: value };
    if (field === 'question' && OPEN_ENDED_TYPES.has(newQuestions[index].type)) {
      newQuestions[index].prompt = value;
      if (newQuestions[index].type === 'cloze') newQuestions[index].texto = value;
    }
    setEditedQuiz({ ...editedQuiz, questions: newQuestions });
  };

  const updateAnswerOption = (qIndex, aIndex, field, value) => {
    const newQuestions = [...editedQuiz.questions];
    const newOptions = [...newQuestions[qIndex].answerOptions];
    if (field === 'isCorrect' && value === true && newQuestions[qIndex].type !== 'image-multiple') {
      newOptions.forEach((option, index) => {
        newOptions[index] = { ...option, isCorrect: index === aIndex };
      });
    } else {
      newOptions[aIndex] = { ...newOptions[aIndex], [field]: value };
    }
    newQuestions[qIndex] = { ...newQuestions[qIndex], answerOptions: newOptions };
    setEditedQuiz({ ...editedQuiz, questions: newQuestions });
  };

  const addAnswerOption = (qIndex) => {
    const newQuestions = [...editedQuiz.questions];
    newQuestions[qIndex] = { ...newQuestions[qIndex], answerOptions: [...(newQuestions[qIndex].answerOptions || []), { text: '', isCorrect: false, rationale: '' }] };
    setEditedQuiz({ ...editedQuiz, questions: newQuestions });
  };

  const removeAnswerOption = (qIndex, aIndex) => {
    const newQuestions = [...editedQuiz.questions];
    newQuestions[qIndex] = { ...newQuestions[qIndex], answerOptions: newQuestions[qIndex].answerOptions.filter((_, index) => index !== aIndex) };
    setEditedQuiz({ ...editedQuiz, questions: newQuestions });
  };

  const addQuestion = () => {
    const newQuestion = {
      type: 'text',
      question: '',
      answerOptions: [
        { text: '', isCorrect: true, rationale: '' },
        { text: '', isCorrect: false, rationale: '' }
      ],
      hint: ''
    };
    setEditedQuiz({
      ...editedQuiz,
      questions: [...editedQuiz.questions, newQuestion]
    });
    setExpandedQuestion(editedQuiz.questions.length);
  };

  const removeQuestion = (index) => {
    const newQuestions = editedQuiz.questions.filter((_, i) => i !== index);
    setEditedQuiz({ ...editedQuiz, questions: newQuestions });
    setExpandedQuestion(null);
    setAnswerDrafts({});
  };

  const handleSave = async () => {
    if (isSaving) return;
    let questions;
    try {
      questions = editedQuiz.questions.map((question, index) => {
        if (answerDrafts[index] === undefined) return question;
        const response = JSON.parse(answerDrafts[index]);
        return question.type === 'cloze' ? { ...question, blancos: response, respuesta: { ...question.respuesta, blancos: response } } : { ...question, respuesta: response };
      });
    } catch {
      setValidationError('Hay una respuesta esperada con JSON inválido. Corrígela antes de guardar.');
      return;
    }
    if (!editedQuiz.title?.trim()) {
      setValidationError('Escribe un título para el cuestionario.');
      return;
    }
    const normalized = normalizeExpandedQuiz({
      ...editedQuiz,
      questions,
      total_questions: editedQuiz.questions.length
    });
    // Keep the explicit location; normalization also supports legacy inferred locations.
    normalized.folder_id = editedQuiz.folder_id ?? null;
    normalized.subject_id = editedQuiz.subject_id ?? null;
    normalized.course_id = editedQuiz.course_id ?? null;
    const errors = validateNormalizedQuiz(normalized);
    if (errors.length > 0) {
      setValidationError(errors.map((item) => item.text).join(' '));
      if (errors[0].qIndex) setExpandedQuestion(errors[0].qIndex - 1);
      return;
    }
    setValidationError('');
    setIsSaving(true);
    try { await onSave(normalized); }
    catch (error) { setValidationError(error.message || 'No se pudieron guardar los cambios. Inténtalo de nuevo.'); }
    finally { setIsSaving(false); }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <fieldset disabled={isSaving} className="min-w-0">
      <Tabs defaultValue="general" className="w-full">
        <TabsList className="grid w-full grid-cols-2 mb-4">
          <TabsTrigger value="general">General y Preguntas</TabsTrigger>
          <TabsTrigger value="quiz-settings" disabled={!quiz?.id}>
            <Settings className="w-4 h-4 mr-2" />
            Vista Quiz
          </TabsTrigger>
        </TabsList>
        
        <TabsContent value="general" className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Editar Cuestionario</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="quiz-title">Título</Label>
            <Input
              id="quiz-title"
              value={editedQuiz.title}
              onChange={(e) => setEditedQuiz({ ...editedQuiz, title: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="quiz-description">Descripción</Label>
            <Textarea
              id="quiz-description"
              value={editedQuiz.description || ''}
              onChange={(e) => setEditedQuiz({ ...editedQuiz, description: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="quiz-subject">Materia</Label>
            <Select
              value={editedQuiz.subject_id || ''}
              onValueChange={(value) => setEditedQuiz({ ...editedQuiz, subject_id: value, folder_id: null, course_id: subjects.find((subject) => subject.id === value)?.course_id ?? null })}
            >
              <SelectTrigger id="quiz-subject">
                <SelectValue placeholder="Selecciona una materia" />
              </SelectTrigger>
              <SelectContent>
                {subjects.map(subject => {
                  const isCurrentSubject = subject.id === quiz.subject_id;
                  return (
                    <SelectItem key={subject.id} value={subject.id}>
                      <div className="flex items-center gap-2">
                        <div 
                          className="w-3 h-3 rounded-full" 
                          style={{ backgroundColor: subject.color || '#6366f1' }}
                        />
                        <span>{subject.name}</span>
                        {isCurrentSubject && (
                          <span className="text-xs text-gray-400">(actual)</span>
                        )}
                      </div>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
            {editedQuiz.subject_id !== quiz.subject_id && (
              <p className="text-xs text-amber-600 mt-1">
                El quiz se moverá a la materia seleccionada y saldrá de su carpeta actual al guardar.
              </p>
            )}
          </div>
          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
            <div>
              <Label htmlFor="quiz-hidden">Ocultar cuestionario</Label>
              <p className="text-sm text-gray-500">No será visible para los estudiantes</p>
            </div>
            <Switch
              id="quiz-hidden"
              checked={editedQuiz.is_hidden}
              onCheckedChange={(checked) => setEditedQuiz({ ...editedQuiz, is_hidden: checked })}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Preguntas ({editedQuiz.questions.length})</CardTitle>
          <Button onClick={addQuestion} size="sm">
            <Plus className="w-4 h-4 mr-1" />
            Agregar pregunta
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {editedQuiz.questions.map((question, qIndex) => (
            <div
              key={qIndex}
              className="border rounded-lg overflow-hidden"
            >
              <div className="flex items-center justify-between gap-2 p-4 bg-muted/40">
                <button type="button" className="flex flex-1 items-center gap-3 rounded text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" aria-expanded={expandedQuestion === qIndex} onClick={() => setExpandedQuestion(expandedQuestion === qIndex ? null : qIndex)}>
                  <span className="font-medium">
                    {qIndex + 1}. {question.question?.substring(0, 50) || 'Sin título'}
                    {question.question?.length > 50 ? '...' : ''}
                  </span>
                </button>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Eliminar pregunta ${qIndex + 1}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeQuestion(qIndex);
                    }}
                  >
                    <Trash2 className="w-4 h-4 text-red-500" />
                  </Button>
                  {expandedQuestion === qIndex ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </div>
              </div>

              <AnimatePresence>
                {expandedQuestion === qIndex && (
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: 'auto' }}
                    exit={{ height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="p-4 space-y-4 border-t">
                      {/* Mostrar imagen si existe */}
                      {question.imageUrl && (
                        <div className="rounded-lg overflow-hidden border bg-gray-100">
                          <img 
                            src={question.imageUrl} 
                            alt="Imagen de la pregunta" 
                            className="w-full h-auto max-h-[300px] object-contain"
                          />
                        </div>
                      )}

                      <div>
                        <Label htmlFor={`question-${qIndex}`}>Pregunta</Label>
                        <Textarea
                          id={`question-${qIndex}`}
                          value={question.type === 'cloze' ? question.texto : question.question}
                          onChange={(e) => updateQuestion(qIndex, 'question', e.target.value)}
                        />
                      </div>

                      <div>
                        <Label htmlFor={`hint-${qIndex}`}>Pista (opcional)</Label>
                        <Input
                          id={`hint-${qIndex}`}
                          value={question.hint || ''}
                          onChange={(e) => updateQuestion(qIndex, 'hint', e.target.value)}
                        />
                      </div>

                      <div>
                        <Label htmlFor={`feedback-${qIndex}`}>Explicación de la respuesta</Label>
                        <Textarea
                          id={`feedback-${qIndex}`}
                          value={question.feedback || ''}
                          onChange={(e) => updateQuestion(qIndex, 'feedback', e.target.value)}
                          placeholder="Explicación que se mostrará cuando respondan incorrectamente..."
                          rows={3}
                        />
                      </div>

                      {OPEN_ENDED_TYPES.has(question.type) ? <div className="space-y-2">
                        <Label htmlFor={`answer-${qIndex}`}>Respuesta esperada · {question.type.replaceAll('_', ' ')}</Label>
                        <p className="text-sm text-muted-foreground">Conserva las claves de la respuesta y modifica sus valores. La estructura y las respuestas se validan al guardar.</p>
                        <Textarea id={`answer-${qIndex}`} className="min-h-40 font-mono text-sm" value={answerDrafts[qIndex] ?? JSON.stringify(question.type === 'cloze' ? question.blancos : question.respuesta, null, 2)} onChange={(event) => setAnswerDrafts({ ...answerDrafts, [qIndex]: event.target.value })} />
                      </div> : <div>
                        <div className="flex items-center justify-between mb-2">
                          <Label>Opciones de respuesta</Label>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => addAnswerOption(qIndex)}
                          >
                            <Plus className="w-3 h-3 mr-1" />
                            Opción
                          </Button>
                        </div>
                        <div className="space-y-3">
                          {question.answerOptions?.map((option, aIndex) => (
                            <div key={aIndex} className="flex gap-2 items-start p-3 bg-gray-50 rounded-lg">
                              <div className="flex-1 space-y-2">
                                <Input
                                  aria-label={`Texto de la opción ${aIndex + 1} de la pregunta ${qIndex + 1}`}
                                  value={option.text}
                                  onChange={(e) => updateAnswerOption(qIndex, aIndex, 'text', e.target.value)}
                                  placeholder="Texto de la opción"
                                />
                                <Input
                                  aria-label={`Explicación de la opción ${aIndex + 1} de la pregunta ${qIndex + 1}`}
                                  value={option.rationale || ''}
                                  onChange={(e) => updateAnswerOption(qIndex, aIndex, 'rationale', e.target.value)}
                                  placeholder="Explicación (rationale)"
                                  className="text-sm"
                                />
                              </div>
                              <div className="flex flex-col items-center gap-1">
                                <Switch
                                  aria-label={`Opción ${aIndex + 1} correcta`}
                                  checked={option.isCorrect}
                                  onCheckedChange={(checked) => updateAnswerOption(qIndex, aIndex, 'isCorrect', checked)}
                                />
                                <span className="text-xs text-gray-500">
                                  {option.isCorrect ? 'Correcta' : 'Incorrecta'}
                                </span>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Eliminar opción ${aIndex + 1}`}
                                onClick={() => removeAnswerOption(qIndex, aIndex)}
                                disabled={question.answerOptions.length <= 2}
                              >
                                <X className="w-4 h-4 text-gray-400" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </CardContent>
      </Card>

      {validationError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {validationError}
        </div>
      )}
      <div className="flex gap-3">
        <Button variant="outline" onClick={onCancel} disabled={isSaving} className="flex-1">
          Cancelar
        </Button>
        <Button onClick={handleSave} disabled={isSaving} className="flex-1 bg-indigo-600 hover:bg-indigo-700">
          {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
          {isSaving ? 'Guardando…' : 'Guardar cambios'}
        </Button>
      </div>
        </TabsContent>
        
        <TabsContent value="quiz-settings">
          {quiz?.id && (
            <QuizSettingsPanel
              entityType="quiz"
              entityId={quiz.id}
              entityName={quiz.title}
            />
          )}
        </TabsContent>
      </Tabs>
      </fieldset>
    </div>
  );
}
