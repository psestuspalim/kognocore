import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ExternalLink, Download, FileText, Video, Link as LinkIcon } from 'lucide-react';
import mermaid from 'mermaid';

export default function ResourceViewer({ open, onOpenChange, resource }) {
  useEffect(() => {
    if (open && resource?.type === 'mermaid') {
      try {
        mermaid.initialize({
          startOnLoad: true,
          securityLevel: 'strict',
          layout: 'dagre',
          theme: 'default',
          look: 'classic',
        });
        setTimeout(() => {
          mermaid.contentLoaded();
        }, 100);
      } catch (err) {
        console.error('Mermaid render error:', err);
      }
    }
  }, [open, resource]);

  if (!resource) return null;

  const renderContent = () => {
    switch (resource.type) {
      case 'video': {
        let embedUrl = resource.content;
        const isYouTube = resource.content.includes('youtube.com') || resource.content.includes('youtu.be');
        const isVimeo = resource.content.includes('vimeo.com');
        const isDrive = resource.content.includes('drive.google.com');

        if (resource.content.includes('youtube.com/watch?v=')) {
          embedUrl = resource.content.replace('watch?v=', 'embed/');
        } else if (resource.content.includes('youtu.be/')) {
          embedUrl = resource.content.replace('youtu.be/', 'youtube.com/embed/');
        } else if (resource.content.includes('youtube.com/shorts/')) {
          embedUrl = resource.content.replace('youtube.com/shorts/', 'youtube.com/embed/');
        } else if (isVimeo) {
          const vimeoId = resource.content.split('vimeo.com/')[1]?.split('?')[0];
          if (vimeoId) embedUrl = `https://player.vimeo.com/video/${vimeoId}`;
        } else if (isDrive) {
          embedUrl = resource.content.replace('/view', '/preview').replace('/edit', '/preview');
        }

        const isDirectVideo = resource.content.startsWith('data:video') || /\.(mp4|webm|ogg)(\?.*)?$/i.test(resource.content);

        return (
          <div className="space-y-4">
            <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black shadow-lg">
              {isDirectVideo ? (
                <video src={resource.content} controls autoPlay className="w-full h-full" />
              ) : (
                <iframe
                  src={embedUrl}
                  className="w-full h-full border-0"
                  allowFullScreen
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  title={resource.title}
                />
              )}
            </div>
            {resource.description && (
              <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-200">
                {resource.description}
              </p>
            )}
            <div className="flex justify-end">
              <Button asChild variant="outline" size="sm">
                <a href={resource.content} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="w-4 h-4 mr-1.5" /> Abrir enlace original
                </a>
              </Button>
            </div>
          </div>
        );
      }

      case 'document': {
        const isDrive = resource.content.includes('drive.google.com');
        const isPdf = resource.content.startsWith('data:application/pdf') || resource.content.toLowerCase().includes('.pdf');
        let docEmbedUrl = resource.content;
        if (isDrive) {
          docEmbedUrl = resource.content.replace('/view', '/preview').replace('/edit', '/preview');
        }

        return (
          <div className="space-y-4">
            {(isDrive || isPdf) ? (
              <div className="w-full h-[70vh] rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 shadow-inner">
                <iframe
                  src={docEmbedUrl}
                  className="w-full h-full border-0"
                  title={resource.title}
                  allow="autoplay"
                />
              </div>
            ) : (
              <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
                <div className="w-14 h-14 bg-indigo-100 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto">
                  <FileText className="w-7 h-7" />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-base">{resource.title}</h4>
                  <p className="text-sm text-slate-500 mt-1">Este material está alojado en una plataforma externa.</p>
                </div>
                {resource.description && (
                  <p className="text-sm text-slate-700 max-w-md mx-auto leading-relaxed">{resource.description}</p>
                )}
                <div>
                  <Button asChild className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">
                    <a href={resource.content} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="w-4 h-4 mr-2" /> Abrir documento o material
                    </a>
                  </Button>
                </div>
              </div>
            )}
            {resource.description && (isDrive || isPdf) && (
              <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                {resource.description}
              </p>
            )}
            {(isDrive || isPdf) && (
              <div className="flex justify-end gap-2">
                <Button asChild variant="outline" size="sm">
                  <a href={resource.content} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="w-4 h-4 mr-1.5" /> Abrir en pestaña nueva
                  </a>
                </Button>
              </div>
            )}
          </div>
        );
      }

      case 'image':
        return (
          <div className="space-y-4">
            <div className="flex justify-center bg-slate-50 p-2 rounded-2xl border border-slate-200">
              <img
                src={resource.content}
                alt={resource.title}
                className="max-h-[70vh] rounded-xl object-contain shadow-xs"
              />
            </div>
            {resource.description && (
              <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                {resource.description}
              </p>
            )}
            <div className="flex justify-end">
              <Button asChild variant="outline" size="sm">
                <a href={resource.content} target="_blank" rel="noopener noreferrer" download>
                  <Download className="w-4 h-4 mr-1.5" /> Ver en tamaño completo
                </a>
              </Button>
            </div>
          </div>
        );

      case 'html': {
        const isUrl = typeof resource.content === 'string' && (resource.content.startsWith('/') || resource.content.startsWith('http://') || resource.content.startsWith('https://'));
        const targetUrl = resource.url || (isUrl ? resource.content : null);

        return (
          <div className="space-y-4">
            <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
              <iframe
                title={resource.title || "Recurso HTML"}
                srcDoc={isUrl ? undefined : resource.content}
                src={isUrl ? resource.content : undefined}
                sandbox=""
                referrerPolicy="no-referrer"
                className="w-full h-[70vh] border-0"
              />
            </div>
            {resource.description && (
              <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                {resource.description}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <a
                href={targetUrl || '#'}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (!targetUrl && resource.content && typeof window !== 'undefined') {
                    e.preventDefault();
                    const blob = new Blob([resource.content], { type: 'text/html' });
                    const blobUrl = URL.createObjectURL(blob);
                    window.open(blobUrl, '_blank');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors shadow-xs"
              >
                <span>↗</span> Abrir en pantalla completa
              </a>
            </div>
          </div>
        );
      }

      case 'mermaid':
        return (
          <div className="space-y-4">
            <div className="mermaid flex justify-center p-6 bg-white rounded-2xl border border-slate-200 overflow-auto">
              {resource.content}
            </div>
            {resource.description && (
              <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                {resource.description}
              </p>
            )}
          </div>
        );

      case 'link':
      default:
        return (
          <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
            <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto">
              <LinkIcon className="w-7 h-7" />
            </div>
            <div>
              <h4 className="font-bold text-slate-900 text-base">{resource.title}</h4>
              <p className="text-sm text-slate-500 mt-1">Recurso o enlace externo</p>
            </div>
            {resource.description && (
              <p className="text-sm text-slate-700 max-w-md mx-auto leading-relaxed">{resource.description}</p>
            )}
            <div>
              <Button asChild className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
                <a href={resource.content} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="w-4 h-4 mr-2" /> Visitar enlace
                </a>
              </Button>
            </div>
          </div>
        );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-slate-900">{resource.title}</DialogTitle>
        </DialogHeader>

        <div className="mt-4">
          {renderContent()}
        </div>
      </DialogContent>
    </Dialog>
  );
}
