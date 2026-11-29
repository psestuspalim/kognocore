import './App.css'
import { lazy, Suspense } from 'react'
import { Toaster } from '@/components/ui/sonner'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { pagesConfig } from './pages.config'
import { BrowserRouter as Router, Navigate, Route, Routes } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import Login from '@/pages/Login';

const AdminUserGenerator = lazy(() => import('@/pages/AdminUserGenerator'));
const AdminQuestionReviews = lazy(() => import('@/pages/AdminQuestionReviews'));

const { Pages, Layout, mainPage } = pagesConfig;
const mainPageKey = mainPage ?? Object.keys(Pages)[0];
const MainPage = mainPageKey ? Pages[mainPageKey] : <></>;

const LayoutWrapper = ({ children, currentPageName }) => Layout ?
  <Layout currentPageName={currentPageName}>{children}</Layout>
  : <>{children}</>;

const ADMIN_PAGES = new Set([
  'AdminContent',
  'AdminHome',
  'AdminJsonManager',
  'AdminProgress',
  'AdminRecentActivity',
  'AdminStudentDetail',
  'AdminStudents',
  'AdminTasks',
  'AdminTrash',
  'CourseManagement'
]);

const PageLoader = () => (
  <div role="status" aria-live="polite" className="fixed inset-0 flex items-center justify-center bg-background">
    <div className="flex flex-col items-center gap-3">
      <div className="h-8 w-8 rounded-full border-2 border-slate-200 border-t-slate-900 animate-spin" />
      <span className="text-sm text-slate-500">Cargando...</span>
    </div>
  </div>
);

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, isAuthenticated, user } = useAuth();

  if (isLoadingPublicSettings || isLoadingAuth) return <PageLoader />;

  return (
    <Suspense fallback={<PageLoader />}>
    <Routes>
      <Route path="/AdminUserGenerator" element={<ProtectedRoute allowedRoles={['admin']}><AdminUserGenerator /></ProtectedRoute>} />
      <Route path="/AdminQuestionReviews" element={<ProtectedRoute allowedRoles={['admin']}><AdminQuestionReviews /></ProtectedRoute>} />
      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to={user?.role === 'admin' ? '/AdminHome' : '/'} replace /> : <Login />}
      />
      <Route path="/" element={
        <ProtectedRoute>
          <LayoutWrapper currentPageName={mainPageKey}>
            <MainPage />
          </LayoutWrapper>
        </ProtectedRoute>
      } />
      {Object.entries(Pages)
        .map(([path, Page]) => (
          <Route
            key={path}
            path={`/${path}`}
            element={
              <ProtectedRoute allowedRoles={ADMIN_PAGES.has(path) ? ['admin'] : undefined}>
                <LayoutWrapper currentPageName={path}>
                  <Page />
                </LayoutWrapper>
              </ProtectedRoute>
            }
          />
        ))}
      <Route path="*" element={<PageNotFound />} />
    </Routes>
    </Suspense>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <AuthenticatedApp />
        </Router>
        <Toaster richColors closeButton position="top-right" />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App
