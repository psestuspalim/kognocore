import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FileText, Image as ImageIcon, Video, Link as LinkIcon, Edit, Trash2, Code, Play } from 'lucide-react';

const getYouTubeId = (url) => {
  if (typeof url !== 'string') return null;
  const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([\w-]{11})/);
  return match ? match[1] : null;
};

const ResourceCard = ({ resource, onClick, onEdit, onDelete, canEdit }) => {
  const ytId = resource.type === 'video' ? getYouTubeId(resource.content) : null;

  const getIcon = (type) => {
    switch (type) {
      case 'video': return <Video className="w-5 h-5 text-red-500" />;
      case 'document': return <FileText className="w-5 h-5 text-indigo-500" />;
      case 'image': return <ImageIcon className="w-5 h-5 text-blue-500" />;
      case 'html': return <Code className="w-5 h-5 text-orange-500" />;
      case 'mermaid': return <FileText className="w-5 h-5 text-purple-500" />;
      case 'link': return <LinkIcon className="w-5 h-5 text-emerald-500" />;
      default: return <FileText className="w-5 h-5 text-slate-500" />;
    }
  };

  const getBadgeColor = (type) => {
    switch (type) {
      case 'video': return 'bg-red-100 text-red-700 hover:bg-red-200 border-red-200';
      case 'document': return 'bg-indigo-100 text-indigo-700 hover:bg-indigo-200 border-indigo-200';
      case 'image': return 'bg-blue-100 text-blue-700 hover:bg-blue-200 border-blue-200';
      case 'html': return 'bg-orange-100 text-orange-700 hover:bg-orange-200 border-orange-200';
      case 'mermaid': return 'bg-purple-100 text-purple-700 hover:bg-purple-200 border-purple-200';
      default: return 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200';
    }
  };

  const getTypeLabel = (type) => {
    switch (type) {
      case 'video': return 'VIDEO';
      case 'document': return 'MATERIAL / PDF';
      case 'image': return 'IMAGEN';
      case 'link': return 'ENLACE';
      case 'html': return 'INTERACTIVO';
      case 'mermaid': return 'DIAGRAMA';
      default: return 'RECURSO';
    }
  };

  return (
    <Card className="hover:shadow-md transition-all group relative flex flex-col h-full overflow-hidden border border-slate-200/80 bg-white rounded-2xl">
      {/* Video YouTube Thumbnail preview if available */}
      {ytId && (
        <div
          onClick={() => onClick(resource)}
          className="relative aspect-video w-full overflow-hidden bg-slate-900 cursor-pointer"
        >
          <img
            src={`https://img.youtube.com/vi/${ytId}/mqdefault.jpg`}
            alt={resource.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
          />
          <div className="absolute inset-0 flex items-center justify-center bg-black/25 group-hover:bg-black/10 transition-colors">
            <div className="w-11 h-11 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
              <Play className="w-5 h-5 ml-0.5 fill-white" />
            </div>
          </div>
        </div>
      )}

      {/* Image preview if image type and valid URL */}
      {!ytId && resource.type === 'image' && resource.content && (
        <div
          onClick={() => onClick(resource)}
          className="relative aspect-video w-full overflow-hidden bg-slate-100 cursor-pointer border-b border-slate-100"
        >
          <img
            src={resource.content}
            alt={resource.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
          />
        </div>
      )}

      <div
        onClick={() => onClick(resource)}
        className="cursor-pointer grow p-4 pb-2 flex flex-col"
      >
        <div className="flex justify-between items-start gap-2 mb-2">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-slate-50 border border-slate-100 rounded-lg">
              {getIcon(resource.type)}
            </div>
            <Badge variant="outline" className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${getBadgeColor(resource.type)}`}>
              {getTypeLabel(resource.type)}
            </Badge>
          </div>
        </div>

        <CardTitle className="text-base font-bold text-slate-900 group-hover:text-indigo-600 transition-colors line-clamp-2 leading-snug">
          {resource.title}
        </CardTitle>

        <p className="text-xs text-slate-500 mt-2 line-clamp-2 leading-relaxed">
          {resource.description || "Sin descripción adicional"}
        </p>
      </div>

      <CardFooter className="pt-2 pb-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between px-4 mt-auto">
        <span
          onClick={() => onClick(resource)}
          className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
        >
          {resource.type === 'video' ? 'Ver video →' : resource.type === 'document' ? 'Abrir material →' : 'Ver recurso →'}
        </span>

        {canEdit && (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 text-slate-500 hover:text-indigo-600 hover:bg-white cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                onEdit(resource);
              }}
              title="Editar recurso"
            >
              <Edit className="w-3.5 h-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 text-slate-500 hover:text-red-600 hover:bg-white cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(resource.id);
              }}
              title="Eliminar recurso"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
        )}
      </CardFooter>
    </Card>
  );
};

export default ResourceCard;
