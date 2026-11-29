import { useState, useRef } from 'react';
import { AlertCircle, Loader2, Search, CornerDownRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { processJsonData } from '@/lib/quiz-import';

export default function FileUploader({ onUploadSuccess, submitLabel = 'Importar cuestionario' }) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState(null);
  const [errorDetails, setErrorDetails] = useState(null); // { message, line, column, position, questionIndex }
  const [jsonText, setJsonText] = useState('');
  const [jsonErrors, setJsonErrors] = useState([]);
  const textareaRef = useRef(null);
  const [preview, setPreview] = useState(null);
  const [fileName, setFileName] = useState('Quiz');

  const parseSyntaxError = (errMessage, text) => {
    let position = null;
    let line = null;
    let column = null;

    // Buscar "position (\d+)" o "at (\d+)"
    const posMatch = errMessage.match(/position\s+(\d+)/i) || errMessage.match(/at\s+(\d+)/i);
    if (posMatch) {
      position = parseInt(posMatch[1], 10);
    }

    // Buscar "line (\d+)" y "column (\d+)"
    const lineMatch = errMessage.match(/line\s+(\d+)/i);
    const colMatch = errMessage.match(/column\s+(\d+)/i);
    if (lineMatch) line = parseInt(lineMatch[1], 10);
    if (colMatch) column = parseInt(colMatch[1], 10);

    // Si tenemos position pero no line, calcular línea
    if (position !== null && line === null) {
      const upToError = text.slice(0, position);
      const lines = upToError.split('\n');
      line = lines.length;
      column = lines[lines.length - 1].length + 1;
    } else if (line !== null && position === null) {
      const lines = text.split('\n');
      let currentPos = 0;
      for (let i = 0; i < Math.min(line - 1, lines.length); i++) {
        currentPos += lines[i].length + 1; // +1 por el \n
      }
      position = currentPos + (column ? Math.max(0, column - 1) : 0);
    }

    return { message: errMessage, line, column, position };
  };

  const validateJsonSchema = (data) => {
    try {
      const quiz = processJsonData(data);
      return { errors: [], warnings: [], info: [{ text: `ℹ️ ${quiz.questions.length} preguntas encontradas` }] };
    } catch (error) {
      return {
        errors: (error.validationErrors || [{ text: error.message, qIndex: null }]).map((item) => ({ ...item, text: `❌ ${item.text}` })),
        warnings: [], info: []
      };
    }
  };

  const updateJsonText = (text, sourceName = fileName) => {
    setJsonText(text);
    setPreview(null);
    setJsonErrors([]);
    setError(null);
    setErrorDetails(null);
    if (!text.trim()) return;
    try {
      const parsed = JSON.parse(text.replace(/^\uFEFF/, ''));
      const validation = validateJsonSchema(parsed);
      if (!validation.errors.length) setPreview(processJsonData(parsed, sourceName));
      setJsonErrors([...validation.errors, ...validation.info]);
      if (validation.errors.length) {
        setError(`${validation.errors.length} error(es) encontrado(s) en la estructura`);
        setErrorDetails({ qIndex: validation.errors[0].qIndex });
      }
    } catch (error) {
      setErrorDetails(parseSyntaxError(error.message, text));
      setError(`Error de sintaxis: ${error.message}`);
    }
  };

  const jumpToErrorPosition = (target) => {
    if (!textareaRef.current) return;
    const textarea = textareaRef.current;
    const text = textarea.value;

    let targetStart = 0;
    let targetEnd = 0;

    // Si tenemos posición de carácter exacta
    if (target?.position !== null && target?.position !== undefined && target.position >= 0) {
      targetStart = Math.min(text.length, target.position);
      targetEnd = Math.min(text.length, target.position + 15);
    } 
    // Si tenemos número de línea
    else if (target?.line) {
      const lines = text.split('\n');
      let charCount = 0;
      for (let i = 0; i < Math.min(target.line - 1, lines.length); i++) {
        charCount += lines[i].length + 1;
      }
      targetStart = charCount;
      targetEnd = charCount + (lines[target.line - 1]?.length || 10);
    } 
    // Si tenemos número de pregunta (ej. P4 o questionId)
    else if (target?.qIndex) {
      // Buscar en el texto `"id": 4` o `"id": "4"` o `"pregunta"` número qIndex
      const idPattern = new RegExp(`"id"\\s*:\\s*["']?${target.qIndex}["']?`, 'i');
      const match = text.match(idPattern);
      if (match && match.index !== undefined) {
        targetStart = match.index;
        targetEnd = match.index + match[0].length + 20;
      } else {
        // Fallback: buscar el patrón de pregunta
        const lines = text.split('\n');
        let questionCount = 0;
        let charCount = 0;
        for (let i = 0; i < lines.length; i++) {
          if (lines[i].includes('"pregunta"') || lines[i].includes('"question"') || lines[i].includes('"x"')) {
            questionCount++;
            if (questionCount === target.qIndex) {
              targetStart = charCount;
              targetEnd = charCount + lines[i].length;
              break;
            }
          }
          charCount += lines[i].length + 1;
        }
      }
    }

    // Enfocar y seleccionar
    textarea.focus();
    textarea.setSelectionRange(targetStart, targetEnd);

    // Calcular scroll en el textarea
    const linesBefore = text.slice(0, targetStart).split('\n').length;
    const lineHeight = 18; // approx font-mono text-sm line height
    textarea.scrollTop = Math.max(0, (linesBefore - 4) * lineHeight);

    // Scroll de la ventana al textarea
    textarea.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handlePasteSubmit = async () => {
    if (!jsonText.trim()) return;

    try {
      setIsProcessing(true);
      setError(null);

      const parsed = JSON.parse(jsonText.replace(/^\uFEFF/, ''));
      const processed = processJsonData(parsed, fileName);

      await onUploadSuccess(processed);
      setJsonText('');
      setPreview(null);
      setJsonErrors([]);
      setErrorDetails(null);
    } catch (err) {
      console.error('Error processing JSON:', err);
      setError(err.message || 'Error al procesar el JSON');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto">
      <Card className="p-6 shadow-xs border border-slate-200">
        <div className="mb-4">
          <h3 className="text-lg font-semibold text-gray-900 mb-1">
            Importar cuestionario
          </h3>
          <p className="text-sm text-slate-500 mb-3">
            Sube un archivo o pega su contenido. Acepta opción múltiple y preguntas abiertas: respuesta corta, numéricas, enumeración, secuencia, completar y relación.
          </p>
        </div>

        <label className="block mb-4 text-sm font-medium text-slate-700">
          Seleccionar archivo JSON o TXT
          <input
            type="file"
            accept=".json,.txt,application/json,text/plain"
            disabled={isProcessing}
            className="block mt-2 w-full text-sm"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              setIsProcessing(true);
              try {
                setFileName(file.name);
                updateJsonText((await file.text()).replace(/^\uFEFF/, ''), file.name);
              } catch {
                setError('No se pudo leer el archivo. Vuelve a seleccionarlo.');
              } finally {
                setIsProcessing(false);
                event.target.value = '';
              }
            }}
          />
        </label>

        <label htmlFor="quiz-json-input" className="mb-2 block text-sm font-medium">Contenido JSON</label>
        {/* Textarea con selector directo */}
        <div className="relative">
          <Textarea
            ref={textareaRef}
            id="quiz-json-input"
            name="quiz-json"
            disabled={isProcessing}
            aria-invalid={Boolean(error)}
            value={jsonText}
            onChange={(e) => updateJsonText(e.target.value)}
            placeholder='Pega aquí tu archivo JSON...'
            className="min-h-[200px] max-h-[500px] font-mono text-sm mb-4 resize-y leading-relaxed bg-slate-50/50 focus:bg-white transition-colors"
            rows={16}
          />
        </div>

        {preview && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950"><p className="font-semibold">{preview.title}</p><p className="mt-1 text-sm">{preview.questions.length} preguntas validadas · {new Set(preview.questions.map((q) => q.type)).size} tipos de pregunta</p><p className="mt-2 text-sm">Primera pregunta: {preview.questions[0]?.question}</p></div>}
        {/* ALERTA DE ERROR CON BOTÓN "IR DIRECTO AL ERROR" */}
        {error && (
          <div role="alert" className="mb-4 p-4 rounded-xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 flex-1">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-rose-900 uppercase tracking-wide">
                  Error detectado
                </p>
                <p className="text-sm text-rose-800 mt-0.5">
                  {error}
                  {errorDetails?.line && ` (Línea ${errorDetails.line}${errorDetails.column ? `, Columna ${errorDetails.column}` : ''})`}
                </p>
              </div>
            </div>

            {errorDetails && (
              <Button
                type="button"
                size="sm"
                onClick={() => jumpToErrorPosition(errorDetails)}
                className="bg-rose-600 hover:bg-rose-700 text-white font-medium text-sm px-3.5 h-9 shrink-0 shadow-xs flex items-center gap-1.5"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Ir directo al error</span>
              </Button>
            )}
          </div>
        )}

        {/* Lista de Errores y Advertencias Detallada */}
        {jsonErrors.length > 0 && (
          <div className="mb-4 p-3.5 rounded-xl max-h-60 overflow-y-auto border bg-slate-50 border-slate-200">
            <p className="text-sm font-bold mb-2 text-slate-800 flex items-center gap-1.5">
              <span>Informe de validación:</span>
            </p>
            <div className="space-y-1.5">
              {jsonErrors.map((item, idx) => {
                const text = item.text || item;
                const isErr = text.startsWith('❌');
                const isWarn = text.startsWith('⚠️');

                return (
                  <div
                    key={idx}
                    className={`flex items-center justify-between gap-2 p-1.5 rounded-lg text-sm ${
                      isErr ? 'bg-rose-100/70 text-rose-900 font-medium' :
                      isWarn ? 'bg-amber-100/70 text-amber-900' :
                      'bg-blue-50 text-blue-800'
                    }`}
                  >
                    <span className="flex-1">{text}</span>
                    {item.qIndex && (
                      <button
                        type="button"
                        onClick={() => jumpToErrorPosition({ qIndex: item.qIndex })}
                        className="px-2 py-0.5 text-sm font-semibold rounded bg-white/80 hover:bg-white text-slate-700 border border-slate-300 flex items-center gap-1 shadow-2xs hover:text-indigo-600 transition-colors"
                      >
                        <CornerDownRight className="w-3 h-3" />
                        <span>Ir a P{item.qIndex}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Acciones */}
        <div className="flex gap-3 pt-2">
          <Button
            onClick={handlePasteSubmit}
            disabled={isProcessing || !preview}
            className="bg-indigo-600 hover:bg-indigo-700 h-10 px-5 text-sm font-semibold rounded-xl"
          >
            {isProcessing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
            {isProcessing ? 'Procesando...' : submitLabel}
          </Button>
        </div>
      </Card>
    </div>
  );
}
