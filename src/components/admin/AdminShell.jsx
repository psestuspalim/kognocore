import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, BookOpen, Shield } from 'lucide-react';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetTrigger } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import LogoutButton from '@/components/auth/LogoutButton';
import { adminNavigation, isAdminDestinationActive } from './adminNavigation';
import { preloadPages } from '@/pages.config';

function AdminNavigation({ pathname, onNavigate }) {
  return (
    <nav aria-label="Administración" className="space-y-6 px-3 py-5">
      {adminNavigation.map(section => (
        <div key={section.section}>
          <p className="mb-2 px-3 text-sm font-semibold text-slate-500">{section.section}</p>
          <ul className="space-y-1">
            {section.items.map(item => {
              const Icon = item.icon;
              const active = isAdminDestinationActive(item, pathname);
              return (
                <li key={item.href}>
                  <Link
                    to={createPageUrl(item.href)}
                    onClick={onNavigate}
                    onFocus={() => preloadPages([item.href])}
                    onMouseEnter={() => preloadPages([item.href])}
                    aria-current={active ? 'page' : undefined}
                    className={cn('flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                      active ? 'bg-primary font-semibold text-primary-foreground' : 'text-slate-700 hover:bg-slate-100')}
                  >
                    <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export default function AdminShell({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  useEffect(() => { setSidebarOpen(false); }, [location.pathname, location.search]);

  return (
    <div className="min-h-dvh bg-slate-50">
      <a href="#admin-main" className="sr-only fixed left-4 top-4 z-[100] rounded-lg bg-primary px-4 py-3 text-white focus:not-sr-only">Saltar al contenido</a>

      {/* Barra superior móvil: botón izquierdo va directo a los cursos, botón derecho abre menú lateral */}
      <header className="fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 lg:hidden">
        <Button asChild variant="outline" className="min-h-11 gap-2">
          <Link to="/Quizzes">
            <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Ver cursos</span>
          </Link>
        </Button>
        <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" className="min-h-11 gap-2" aria-label="Abrir menú de administración">
              <Menu className="h-5 w-5" aria-hidden="true" /> Menú
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="flex w-[min(22rem,calc(100vw-1rem))] flex-col overflow-y-auto bg-white p-0">
            <SheetHeader className="border-b p-5 pr-14 text-left">
              <SheetTitle>Kognocore · Administración</SheetTitle>
              <SheetDescription>Contenido, estudiantes y seguimiento.</SheetDescription>
            </SheetHeader>
            <AdminNavigation pathname={location.pathname} onNavigate={() => setSidebarOpen(false)} />
            <div className="mt-auto border-t p-4"><LogoutButton className="w-full justify-start" /></div>
          </SheetContent>
        </Sheet>
      </header>

      {/* Barra lateral fija en el lado DERECHO en escritorio */}
      <aside className="fixed inset-y-0 right-0 hidden w-72 flex-col border-l border-slate-200 bg-white lg:flex">
        <Link to="/AdminHome" className="flex min-h-20 items-center gap-3 border-b border-slate-200 px-6">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10"><Shield className="h-5 w-5 text-primary" aria-hidden="true" /></span>
          <span><span className="block text-lg font-bold text-slate-900">Kognocore</span><span className="text-sm text-slate-500">Administración</span></span>
        </Link>
        <div className="min-h-0 flex-1 overflow-y-auto"><AdminNavigation pathname={location.pathname} /></div>
        <div className="border-t border-slate-200 p-4">
          <LogoutButton className="w-full justify-start" />
        </div>
      </aside>

      {/* Contenido principal con margen derecho para la barra lateral y botón superior izquierdo para ir a Cursos */}
      <main id="admin-main" tabIndex={-1} className="min-w-0 pt-16 focus:outline-none lg:mr-72 lg:pt-0">
        <div className="mx-auto max-w-[1440px] p-4 sm:p-6 lg:p-8">
          <div className="mb-4 hidden items-center justify-between lg:flex">
            <Button asChild variant="outline" className="min-h-10 gap-2 border-slate-300 bg-white text-slate-800 hover:bg-slate-100">
              <Link to="/Quizzes">
                <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Ver cursos</span>
              </Link>
            </Button>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
