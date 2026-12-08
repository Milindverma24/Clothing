import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { AuthField, AuthShell, FormError, GoogleButton, OrDivider } from '../../components/auth/AuthShell';
import { DemoAccounts } from '../../components/auth/DemoAccounts';
import { useAuth } from '../../context/AuthContext';

export const LoginPage: React.FC = () => {
  const { login, loginWithGoogle, isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const queryParams = new URLSearchParams(location.search);
  const redirectPath = queryParams.get('redirect') || '/account';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // If already authenticated, redirect immediately
  useEffect(() => {
    if (isAuthenticated && !isLoading) {
      navigate(redirectPath, { replace: true });
    }
  }, [isAuthenticated, isLoading, navigate, redirectPath]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Please provide your email and password.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(redirectPath, { replace: true });
    } catch (err: any) {
      setError(err?.message || 'Invalid email or password. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    try {
      await loginWithGoogle();
    } catch (err: any) {
      setError(err?.message || 'Google sign-in failed');
    }
  };

  const handleDemoLogin = async (demoEmail: string, demoPassword: string, admin: boolean) => {
    setError(null);
    setSubmitting(true);
    try {
      await login(demoEmail, demoPassword);
      navigate(admin ? '/admin' : redirectPath, { replace: true });
    } catch (err: any) {
      setError(err?.message || 'Demo sign-in failed');
    } finally {
      setSubmitting(false);
    }
  };

  const registerHref = `/register${redirectPath !== '/account' ? `?redirect=${encodeURIComponent(redirectPath)}` : ''}`;

  return (
    <AuthShell
      title={redirectPath.startsWith('/admin') ? 'Staff sign in' : 'Sign in'}
      intro={
        redirectPath.startsWith('/admin')
          ? 'Use your staff account to open the admin dashboard.'
          : 'Your orders, wishlist and saved addresses, in one place.'
      }
      footer={
        <>
          New to Nova?{' '}
          <Link to={registerHref} className="text-ink underline underline-offset-4">
            Create an account
          </Link>
        </>
      }
    >
      <GoogleButton onClick={handleGoogleLogin} />
      <OrDivider label="or with email" />

      {error && <FormError>{error}</FormError>}

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <AuthField
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="name@example.com"
        />
        <AuthField
          label="Password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aside={
            <Link to="/forgot-password" className="text-[13px] text-body underline underline-offset-4 hover:text-ink">
              Forgot password?
            </Link>
          }
          trailing={
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:text-ink"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
        />
        <button
          type="submit"
          disabled={submitting}
          className="min-h-12 w-full rounded-full bg-ink text-[15px] font-medium text-white transition-colors hover:bg-[#2a2a2a] disabled:opacity-60"
        >
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      {import.meta.env.DEV && <DemoAccounts onLogin={handleDemoLogin} disabled={submitting} />}
    </AuthShell>
  );
};
