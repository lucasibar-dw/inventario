import React, { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useLoginMutation } from '../../entities/auth/api/authApi';
import { setCredentials, selectIsAuthenticated } from '../../entities/auth/model/authSlice';
import { api } from '../../shared/api';
import { Card, Btn, Input, Spinner } from '../../shared/ui';
import { resolveUserHome } from '../../app/routes/defaultRoutes';

const LoginPage: React.FC = () => {
    const [username, setUsername] = useState(() => localStorage.getItem('saved-username') || '');
    const [password, setPassword] = useState(() => localStorage.getItem('saved-password') || '');
    const [rememberMe, setRememberMe] = useState(() => localStorage.getItem('remember-me') === 'true');
    const [errorMsg, setErrorMsg] = useState('');

    const navigate = useNavigate();
    const dispatch = useDispatch();
    const isAuthenticated = useSelector(selectIsAuthenticated);
    const user = useSelector((state: any) => state.auth.user);
    const [login, { isLoading }] = useLoginMutation();

    const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
    const isLight = currentTheme === 'light';

    useEffect(() => {
        if (isAuthenticated && user) {
            navigate(resolveUserHome(user, 'login'));
        }
    }, [isAuthenticated, user, navigate]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg('');

        if (!username || !password) {
            setErrorMsg('Por favor, completa todos los campos.');
            return;
        }

        try {
            const userData = await login({ username, pass: password }).unwrap();
            if (rememberMe) {
                localStorage.setItem('saved-username', username);
                localStorage.setItem('saved-password', password);
                localStorage.setItem('remember-me', 'true');
            } else {
                localStorage.removeItem('saved-username');
                localStorage.removeItem('saved-password');
                localStorage.removeItem('remember-me');
            }
            dispatch(api.util.resetApiState());
            dispatch(setCredentials({ user: userData.user, token: userData.access_token }));
            navigate(resolveUserHome(userData.user, 'login'));
        } catch (err: any) {
            console.error('Login failed', err);
            // Extraemos el mensaje del error de NestJS si existe
            const message = err.data?.message || 'Error de conexión con el servidor';
            setErrorMsg(Array.isArray(message) ? message[0] : message);
        }
    };

    return (
        <div style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: isLight
                ? 'radial-gradient(circle at top right, #fef3c7 0%, #f0f2f5 100%)'
                : 'radial-gradient(circle at top right, rgba(245, 158, 11, 0.14) 0%, var(--bg-primary, #0f1117) 58%)',
            padding: '20px'
        }}>
            <div style={{ width: '100%', maxWidth: '400px', animation: 'fadeIn 0.45s ease-out' }}>
                <div style={{ textAlign: 'center', marginBottom: '28px' }}>
                    <div style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '6px 14px',
                        borderRadius: '999px',
                        background: 'rgba(245, 158, 11, 0.12)',
                        border: '1px solid rgba(245, 158, 11, 0.3)',
                        color: '#f59e0b',
                        fontSize: '11px',
                        fontWeight: 800,
                        letterSpacing: '0.12em',
                        textTransform: 'uppercase',
                        marginBottom: '12px',
                    }}>
                        Centro Operativo WMS
                    </div>
                    <h1 style={{ color: isLight ? 'var(--border-strong, #1e293b)' : 'var(--text-primary, #f3f4f6)', fontSize: '26px', margin: 0, fontWeight: 800, letterSpacing: '-0.4px' }}>Inventario Pro</h1>
                    <p style={{ color: isLight ? 'var(--text-muted, #64748b)' : 'var(--text-muted, #9ca3af)', fontSize: '13px', marginTop: '6px', marginBottom: 0 }}>Ingresá tus credenciales para continuar</p>
                </div>

                <Card style={{
                    padding: '28px',
                    background: isLight ? '#ffffff' : 'rgba(255, 255, 255, 0.03)',
                    border: isLight ? '1px solid #e2e8f0' : '1px solid rgba(255, 255, 255, 0.08)',
                    borderTop: '2px solid #f59e0b',
                    boxShadow: isLight ? '0 20px 25px -5px rgba(0, 0, 0, 0.08)' : '0 24px 48px rgba(0, 0, 0, 0.55)',
                    backdropFilter: 'blur(12px)',
                }}>
                    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

                        {errorMsg && (
                            <div style={{
                                background: 'rgba(239, 68, 68, 0.12)',
                                border: '1px solid rgba(239, 68, 68, 0.3)',
                                color: '#f87171',
                                padding: '10px 12px',
                                borderRadius: '8px',
                                fontSize: '13px',
                                textAlign: 'center',
                                fontWeight: 600,
                            }}>
                                ⚠️ {errorMsg}
                            </div>
                        )}

                        <Input
                            label="Nombre de Usuario"
                            value={username}
                            onChange={setUsername}
                            placeholder="admin"
                            style={{ width: '100%' }}
                        />

                        <Input
                            label="Contraseña"
                            type="password"
                            value={password}
                            onChange={setPassword}
                            placeholder="••••••••"
                            style={{ width: '100%' }}
                        />

                        <label
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                cursor: 'pointer',
                                fontSize: '13px',
                                color: isLight ? 'var(--text-muted, #64748b)' : 'var(--text-muted, #9ca3af)',
                                userSelect: 'none',
                            }}
                        >
                            <input
                                type="checkbox"
                                checked={rememberMe}
                                onChange={(e) => setRememberMe(e.target.checked)}
                                style={{
                                    width: '16px',
                                    height: '16px',
                                    accentColor: '#f59e0b',
                                    cursor: 'pointer',
                                }}
                            />
                            Recordar credenciales
                        </label>

                        <Btn
                            type="submit"
                            style={{
                                height: '44px',
                                marginTop: '4px',
                                fontSize: '14px',
                                fontWeight: 800,
                                background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                                color: '#000000',
                            }}
                            disabled={isLoading}
                        >
                            {isLoading ? <Spinner /> : 'Iniciar Sesión'}
                        </Btn>

                        {isLoading && (
                            <div style={{ color: isLight ? 'var(--text-muted, #64748b)' : 'var(--text-muted, #9ca3af)', fontSize: '12px', textAlign: 'center', marginTop: '4px', lineHeight: '1.4' }}>
                                ℹ️ El servidor gratuito de Render tarda aproximadamente 50 segundos en despertar tras un periodo de inactividad. Por favor, aguarda un instante...
                            </div>
                        )}
                    </form>
                </Card>

                <div style={{ textAlign: 'center', marginTop: '24px', color: isLight ? 'var(--text-subtle, #94a3b8)' : 'var(--text-dimmed, #4b5563)', fontSize: '12px' }}>
                    &copy; El mejor sistema de gestión de inventarios. Todos los derechos reservados.
                </div>
            </div>

            <style>{`
                @keyframes fadeIn {
                    from { opacity: 0; transform: translateY(20px); }
                    to { opacity: 1; transform: translateY(0); }
                }
            `}</style>
        </div>
    );
};

export default LoginPage;
export { LoginPage }; // Keep both for compatibility
