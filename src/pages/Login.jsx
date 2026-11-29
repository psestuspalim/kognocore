import { useState } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useNavigate } from 'react-router-dom';
import { KeyRound, ShieldCheck, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { client } from '@/api/client';
import { getOrCreateLearnerId, getOrCreateStudentAlias } from '@/lib/learner-id';

const Login = () => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [activeTab, setActiveTab] = useState('student');
    const { login, loginStudent, checkAppState, passwordRecovery, updatePassword } = useAuth();
    const navigate = useNavigate();

    const resolveCourseByCode = async (normalized) => {
        // 1) Full auth: Vercel /api/redeem (returns token + courseId)
        try {
            const response = await fetch('/api/redeem', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code: normalized })
            });

            if (response.status === 429) return { rateLimited: true };
            if (response.ok) {
                const data = await response.json();
                if (data?.courseId && data?.token) {
                    return {
                        courseId: data.courseId,
                        courseName: null,
                        token: data.token,
                        source: 'server'
                    };
                }
            }
        } catch (_err) {
            // continue to next fallback
        }

        return null;
    };

    const createLocalStudentSession = async (inputCode) => {
        const normalized = (inputCode || '').trim().toUpperCase();
        const learnerId = getOrCreateLearnerId();
        const studentAlias = getOrCreateStudentAlias();

        const resolved = await resolveCourseByCode(normalized);
        if (resolved?.rateLimited) throw new Error('RATE_LIMITED');
        if (!resolved) {
            throw new Error('INVALID_CODE');
        }
        const targetCourseId = resolved.courseId || 'course_enarm2026';
        const targetCourseName = resolved.courseName || 'ENARM 2026';

        if (!resolved.token) throw new Error('INVALID_CODE');

        localStorage.removeItem('kc_admin_token');
        localStorage.removeItem('app_mock_token');
        try {
            const { supabase } = await import('@/lib/supabase');
            await supabase.auth.signOut();
        } catch (_err) { /* ignore signOut errors during code login */ }
        localStorage.setItem('kc_token', resolved.token);

        try {
            const existing = await client.entities.CourseEnrollment.filter({
                learner_id: learnerId,
                course_id: targetCourseId
            });
            if (existing.length === 0) {
                await client.entities.CourseEnrollment.create({
                    user_email: `learner+${learnerId}@kognocore.local`,
                    username: studentAlias,
                    learner_id: learnerId,
                    course_id: targetCourseId,
                    course_name: targetCourseName,
                    access_code: normalized,
                    status: 'approved'
                });
            } else if (existing[0].username !== studentAlias) {
                await client.entities.CourseEnrollment.update(existing[0].id, { username: studentAlias });
            }
        } catch (_err) {
            // The validated session remains usable if enrollment sync is temporarily unavailable.
        }

        await checkAppState();
    };

    const handleLogin = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');

        try {
            await (activeTab === 'student' ? loginStudent(username, password) : login(username, password));
            window.location.assign(activeTab === 'admin' ? '/AdminHome' : '/Quizzes');
        } catch (err) {
            setError(String(err?.message || '') || 'Error al iniciar sesión. Intenta de nuevo.');
        } finally {
            setIsLoading(false);
        }
    };

    const handlePasswordUpdate = async (e) => {
        e.preventDefault();
        setError('');

        if (newPassword.length < 10) {
            setError('La contraseña debe tener al menos 10 caracteres.');
            return;
        }
        if (newPassword !== confirmPassword) {
            setError('Las contraseñas no coinciden.');
            return;
        }

        setIsLoading(true);
        try {
            await updatePassword(newPassword);
            toast.success('Contraseña actualizada.');
        } catch (err) {
            setError(String(err?.message || '') === 'ADMIN_REQUIRED'
                ? 'Esta cuenta no tiene permisos de administrador.'
                : 'No se pudo actualizar la contraseña. Solicita un enlace nuevo e inténtalo otra vez.');
        } finally {
            setIsLoading(false);
        }
    };

    const handleCodeLogin = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');

        const normalizedCode = code.trim().toUpperCase();
        if (normalizedCode.length < 4) {
            setError('El código debe tener al menos 4 caracteres');
            setIsLoading(false);
            return;
        }

        try {
            await createLocalStudentSession(normalizedCode);
            const alias = getOrCreateStudentAlias();
            toast.success(`Bienvenido. Tu usuario es: ${alias}`, { duration: 6000 });
            navigate('/');
        } catch (err) {
            if (String(err?.message || '') === 'INVALID_CODE') {
                setError('Código de acceso inválido. Verifica que el código sea correcto.');
            } else if (String(err?.message || '') === 'RATE_LIMITED') {
                setError('Demasiados intentos fallidos. Espera 15 minutos e inténtalo de nuevo.');
            } else if (String(err?.message || '').startsWith('SERVER_CONFIG:')) {
                setError('Servidor de códigos no configurado en Vercel');
            } else {
                setError('Error de ingreso. Intenta de nuevo.');
            }
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="relative min-h-dvh overflow-x-hidden bg-[linear-gradient(150deg,#f8f6ee_0%,#eef5f7_42%,#f8f0d9_100%)] px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
            <div className="pointer-events-none absolute -left-24 top-20 h-72 w-72 rounded-full bg-amber-300/35 blur-3xl animate-float-slow" />
            <div className="pointer-events-none absolute -right-32 -top-16 h-96 w-96 rounded-full bg-cyan-300/30 blur-3xl animate-float-slow" />
            <div className="pointer-events-none absolute -bottom-24 left-1/3 h-96 w-96 rounded-full bg-blue-200/25 blur-3xl" />

            <div className="relative mx-auto grid min-h-[calc(100dvh-3rem)] w-full max-w-7xl items-start gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
                <section className="order-2 min-w-0 lg:order-1 animate-fade-up rounded-4xl border border-white/60 bg-white/55 p-6 shadow-[0_25px_80px_rgba(15,23,42,0.12)] backdrop-blur-md sm:p-8 lg:p-9">
                    <div className="mb-6 flex items-center justify-between gap-4">
                        <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-slate-700">
                            <Sparkles className="h-3.5 w-3.5 text-cyan-700" />
                            Kognocore
                        </div>
                        <div className="hidden rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-white sm:block">
                            Plataforma Académica
                        </div>
                    </div>

                    <h1 className="font-display text-[clamp(2.1rem,5.4vw,4.5rem)] font-bold leading-[1.08] tracking-tight text-slate-950">
                        Bienvenido a
                        <span className="mt-1 block pb-2 leading-[1.08] bg-[linear-gradient(110deg,#0f2d47,#1d4f7f,#0b7aa4)] bg-clip-text text-transparent">
                            Kognocore.
                        </span>
                    </h1>

                    <p className="mt-5 max-w-2xl text-[clamp(1rem,1.5vw,1.35rem)] leading-relaxed text-slate-700">
                        Ingresa con tu código para abrir tu curso al instante o accede como administrador para gestionar contenido, monitorear progreso y coordinar evaluaciones.
                    </p>

                    <div className="mt-7 grid gap-3 sm:grid-cols-3">
                        <div className="rounded-2xl border border-white/70 bg-white p-4 shadow-[0_10px_35px_rgba(15,23,42,0.08)]">
                            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Marca</p>
                            <p className="mt-1 text-2xl font-bold text-slate-900">Kognocore</p>
                        </div>
                        <div className="rounded-2xl border border-white/70 bg-white p-4 shadow-[0_10px_35px_rgba(15,23,42,0.08)]">
                            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Cursos</p>
                            <p className="mt-1 text-2xl font-bold text-slate-900">Modulares</p>
                        </div>
                        <div className="rounded-2xl border border-white/70 bg-white p-4 shadow-[0_10px_35px_rgba(15,23,42,0.08)]">
                            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Seguimiento</p>
                            <p className="mt-1 text-2xl font-bold text-slate-900">En vivo</p>
                        </div>
                    </div>

                    <div className="mt-5 rounded-2xl border border-white/70 bg-white/85 p-4 text-sm text-slate-700">
                        Flujo: <strong>1)</strong> ingresa con tu usuario o código de acceso, <strong>2)</strong> abre tu curso y responde quizzes.
                    </div>
                </section>

                <Card className="order-1 min-w-0 lg:order-2 hero-glow animate-fade-up w-full max-w-xl justify-self-center rounded-4xl border border-white/65 bg-white/90 shadow-[0_25px_80px_rgba(15,23,42,0.16)]">
                    <CardHeader className="space-y-2 pb-3">
                        <CardTitle className="font-display text-3xl text-center text-slate-950">Acceso Kognocore</CardTitle>
                        <CardDescription className="text-center text-base text-slate-600">
                            Selecciona el método de ingreso.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Tabs
                            defaultValue="code"
                            value={activeTab}
                            onValueChange={(value) => {
                                setActiveTab(value);
                                setError('');
                            }}
                            className="w-full"
                        >
                            <TabsList className="mb-6 grid h-14 w-full grid-cols-3 rounded-2xl bg-slate-100 p-1">
                                <TabsTrigger value="student" className="rounded-xl font-semibold">Alumno</TabsTrigger>
                                <TabsTrigger value="code" className="gap-2 rounded-xl text-base font-semibold data-[state=active]:bg-slate-900 data-[state=active]:text-white data-[state=active]:shadow-lg">
                                    <KeyRound className="h-4 w-4" />
                                    Código
                                </TabsTrigger>
                                <TabsTrigger value="admin" className="gap-2 rounded-xl text-base font-semibold data-[state=active]:bg-slate-900 data-[state=active]:text-white data-[state=active]:shadow-lg">
                                    <ShieldCheck className="h-4 w-4" />
                                    Admin
                                </TabsTrigger>
                            </TabsList>

                            <TabsContent value="student">
                                <form onSubmit={handleLogin} className="space-y-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="student-username">Usuario</Label>
                                        <Input
                                            id="student-username"
                                            name="student-username"
                                            type="text"
                                            autoComplete="username"
                                            placeholder="Usuario"
                                            value={username}
                                            onChange={(e) => setUsername(e.target.value)}
                                            required
                                            className="h-12 rounded-xl"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="student-password">Contraseña</Label>
                                        <Input
                                            id="student-password"
                                            name="student-password"
                                            type="password"
                                            autoComplete="current-password"
                                            placeholder="••••••••"
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            required
                                            className="h-12 rounded-xl"
                                        />
                                    </div>
                                    {error && (
                                        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                                            {error}
                                        </div>
                                    )}
                                    <Button type="submit" size="lg" className="h-12 w-full rounded-xl bg-slate-900 hover:bg-slate-800" disabled={isLoading || !username}>
                                        {isLoading ? 'Entrando...' : 'Entrar como alumno'}
                                    </Button>
                                </form>
                            </TabsContent>
                            <TabsContent value="code">
                                <form onSubmit={handleCodeLogin} className="space-y-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="code" className="text-base font-semibold text-slate-800">Código de Acceso</Label>
                                        <Input
                                            id="code"
                                            type="text"
                                            placeholder="Ej: X7VBN9Q2"
                                            value={code}
                                            onChange={(e) => setCode(e.target.value.toUpperCase())}
                                            required
                                            className="h-14 rounded-2xl border-slate-300 uppercase text-center font-mono text-xl sm:text-2xl tracking-[0.2em] sm:tracking-[0.35em] shadow-inner focus-visible:ring-2 focus-visible:ring-cyan-500"
                                        />
                                        <p className="text-xs text-slate-500 text-center">Se te asignará un usuario anónimo automáticamente</p>
                                    </div>
                                    {error && (
                                        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                                            {error}
                                        </div>
                                    )}
                                    <Button type="submit" size="lg" className="h-14 w-full rounded-2xl bg-slate-900 text-lg font-semibold hover:bg-slate-800" disabled={isLoading || !code}>
                                        {isLoading ? 'Verificando...' : 'Ingresar al Curso'}
                                    </Button>
                                </form>
                            </TabsContent>

                            <TabsContent value="admin">
                                {passwordRecovery ? (
                                    <form onSubmit={handlePasswordUpdate} className="space-y-4">
                                        <div className="rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-sm text-cyan-900">
                                            Define una contraseña nueva para tu cuenta de administrador.
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="new-password">Nueva contraseña</Label>
                                            <Input
                                                id="new-password"
                                                type="password"
                                                value={newPassword}
                                                onChange={(e) => setNewPassword(e.target.value)}
                                                required
                                                minLength={10}
                                                className="h-12 rounded-xl"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="confirm-password">Confirmar contraseña</Label>
                                            <Input
                                                id="confirm-password"
                                                type="password"
                                                value={confirmPassword}
                                                onChange={(e) => setConfirmPassword(e.target.value)}
                                                required
                                                minLength={10}
                                                className="h-12 rounded-xl"
                                            />
                                        </div>
                                        {error && (
                                            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                                                {error}
                                            </div>
                                        )}
                                        <Button type="submit" size="lg" className="h-12 w-full rounded-xl bg-slate-900 hover:bg-slate-800" disabled={isLoading}>
                                            {isLoading ? 'Actualizando...' : 'Guardar contraseña'}
                                        </Button>
                                    </form>
                                ) : (
                                <form onSubmit={handleLogin} className="space-y-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="username">Usuario</Label>
                                        <Input
                                            id="username"
                                            name="username"
                                            type="text"
                                            autoComplete="username"
                                            placeholder="Usuario"
                                            value={username}
                                            onChange={(e) => setUsername(e.target.value)}
                                            required
                                            className="h-12 rounded-xl"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="password">Contraseña</Label>
                                        <Input
                                            id="password"
                                            name="password"
                                            type="password"
                                            autoComplete="current-password"
                                            placeholder="••••••••"
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            required
                                            className="h-12 rounded-xl"
                                        />
                                    </div>
                                    {error && (
                                        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                                            {error}
                                        </div>
                                    )}
                                    <Button type="submit" size="lg" className="h-12 w-full rounded-xl bg-slate-900 hover:bg-slate-800" disabled={isLoading || !username}>
                                        {isLoading ? 'Entrando...' : 'Entrar (Admin)'}
                                    </Button>
                                </form>
                                )}
                            </TabsContent>
                        </Tabs>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
};

export default Login;
