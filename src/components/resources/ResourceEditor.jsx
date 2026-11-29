import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2, Save, UploadCloud, Video, FileText, Link as LinkIcon, Image as ImageIcon, Code } from 'lucide-react';

export default function ResourceEditor({ open, onOpenChange, resource = null, onSave, parentContext }) {
  const [loading, setLoading] = useState(false);
  const [localFileName, setLocalFileName] = useState('');
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    type: 'video', // video, document, link, image, html, mermaid
    content: '',
  });

  useEffect(() => {
    if (open) {
      if (resource) {
        setFormData({
          title: resource.title || '',
          description: resource.description || '',
          type: resource.type || 'video',
          content: resource.content || '',
        });
        setLocalFileName('');
      } else {
        setFormData({
          title: '',
          description: '',
          type: 'video',
          content: '',
        });
        setLocalFileName('');
      }
    }
  }, [open, resource]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLocalFileName(file.name);
    if (!formData.title.trim()) {
      const nameWithoutExt = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
      setFormData(prev => ({ ...prev, title: nameWithoutExt }));
    }

    const reader = new FileReader();
    reader.onload = () => {
      setFormData(prev => ({ ...prev, content: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.content.trim()) return;
    setLoading(true);
    try {
      await onSave({
        ...formData,
        ...parentContext // contains course_id, subject_id, or folder_id
      });
      onOpenChange(false);
    } catch (error) {
      console.error('Error saving resource:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">
            {resource ? 'Editar Recurso' : 'Subir Nuevo Recurso'}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          <div className="space-y-1.5">
            <Label htmlFor="type" className="text-xs font-semibold text-slate-700">Tipo de Recurso</Label>
            <Select
              value={formData.type}
              onValueChange={(value) => {
                setFormData({ ...formData, type: value });
                setLocalFileName('');
              }}
            >
              <SelectTrigger className="h-10">
                <SelectValue placeholder="Selecciona un tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="video">
                  <div className="flex items-center gap-2">
                    <Video className="w-4 h-4 text-red-500" />
                    <span>Video (YouTube, Vimeo, Google Drive, MP4)</span>
                  </div>
                </SelectItem>
                <SelectItem value="document">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-indigo-500" />
                    <span>Documento / PDF / Material de lectura</span>
                  </div>
                </SelectItem>
                <SelectItem value="link">
                  <div className="flex items-center gap-2">
                    <LinkIcon className="w-4 h-4 text-emerald-500" />
                    <span>Enlace Web / Artículo</span>
                  </div>
                </SelectItem>
                <SelectItem value="image">
                  <div className="flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-blue-500" />
                    <span>Imagen / Infografía</span>
                  </div>
                </SelectItem>
                <SelectItem value="html">
                  <div className="flex items-center gap-2">
                    <Code className="w-4 h-4 text-orange-500" />
                    <span>HTML Interactivo / Animación</span>
                  </div>
                </SelectItem>
                <SelectItem value="mermaid">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-purple-500" />
                    <span>Diagrama Mermaid / Mapa conceptual</span>
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="title" className="text-xs font-semibold text-slate-700">Título del recurso</Label>
            <Input
              id="title"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder={
                formData.type === 'video' ? 'Ej: Clase magistral - Fisiología Respiratoria' :
                  formData.type === 'document' ? 'Ej: Resumen Guyton Capítulo 38 - Ventilación' :
                    'Ej: Enlace a casos clínicos interactivos'
              }
              required
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="content" className="text-xs font-semibold text-slate-700">
                {formData.type === 'video' ? 'Enlace del Video (YouTube, Vimeo, Google Drive o MP4)' :
                  formData.type === 'document' ? 'Enlace a PDF / Drive o Archivo' :
                    formData.type === 'image' ? 'URL de la Imagen o Archivo' :
                      formData.type === 'mermaid' ? 'Código Mermaid' :
                        formData.type === 'html' ? 'Código HTML' :
                          'URL o Enlace Web'}
              </Label>

              {['document', 'image', 'video'].includes(formData.type) && (
                <div>
                  <input
                    type="file"
                    id="resource-file-input"
                    className="hidden"
                    accept={
                      formData.type === 'document' ? '.pdf,.doc,.docx,.ppt,.pptx,.txt' :
                        formData.type === 'image' ? 'image/*' :
                          formData.type === 'video' ? 'video/mp4,video/webm' : undefined
                    }
                    onChange={handleFileChange}
                  />
                  <button
                    type="button"
                    onClick={() => document.getElementById('resource-file-input')?.click()}
                    className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>{localFileName ? 'Cambiar archivo' : 'Cargar archivo local'}</span>
                  </button>
                </div>
              )}
            </div>

            {localFileName && (
              <div className="text-xs bg-indigo-50 text-indigo-700 border border-indigo-200 px-3 py-1.5 rounded-lg flex items-center justify-between">
                <span className="truncate max-w-[280px]">Archivo cargado: <strong>{localFileName}</strong></span>
                <button
                  type="button"
                  onClick={() => { setLocalFileName(''); setFormData(prev => ({ ...prev, content: '' })); }}
                  className="text-indigo-500 hover:text-indigo-700 text-xs ml-2"
                >
                  Quitar
                </button>
              </div>
            )}

            {formData.type === 'mermaid' || formData.type === 'html' ? (
              <Textarea
                id="content"
                value={formData.content}
                onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                className="font-mono text-sm h-32"
                placeholder={formData.type === 'mermaid' ? 'graph TD\n  A[Ventilación] --> B[Alvéolo]' : '<div>Contenido HTML</div>'}
                required
              />
            ) : (
              <Input
                id="content"
                value={formData.content}
                onChange={(e) => {
                  setFormData({ ...formData, content: e.target.value });
                  setLocalFileName('');
                }}
                placeholder={
                  formData.type === 'video' ? 'https://www.youtube.com/watch?v=... o https://drive.google.com/file/d/...' :
                    formData.type === 'document' ? 'https://drive.google.com/file/d/... o enlace a PDF' :
                      'https://...'
                }
                required
              />
            )}
            <p className="text-[11px] text-slate-500">
              {formData.type === 'video' && 'Soporta enlaces de YouTube (incluyendo Shorts), Vimeo, Google Drive y videos directos MP4.'}
              {formData.type === 'document' && 'Puedes pegar un enlace de Google Drive, Dropbox, PDF online o subir un archivo local.'}
              {formData.type === 'link' && 'Pega el enlace web del recurso o página externa.'}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description" className="text-xs font-semibold text-slate-700">Descripción o notas para los alumnos (Opcional)</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              rows={2}
              placeholder="Ej: Revisar antes de realizar el simulacro de la sesión 3."
              className="text-sm"
            />
          </div>

          <DialogFooter className="pt-2 gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
              Cancelar
            </Button>
            <Button type="submit" disabled={loading} className="bg-primary hover:bg-primary/90 text-white font-semibold">
              {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Guardar Recurso
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
