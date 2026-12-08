import React, { useEffect, useState } from 'react';
import { X, Eye, EyeOff } from 'lucide-react';
import { AuthField, FormError, GoogleButton, OrDivider } from './AuthShell';
import { DemoAccounts } from './DemoAccounts';
import { useAuth } from '../../context/AuthContext';
import { forgotPasswordApi } from '../../services/authApi';

export const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    closeAuthModal,
    authModalView,
    openAuthModal,
    login,
    register,
    loginWithGoogle,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeAuthModal();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [authModalOpen, closeAuthModal]);

  if (!authModalOpen) return null;

  const handleGoogleAuth = async () => {
    setError(null);
    setLoading(true);
    try {
      // Check if we can do one-click simulated / direct Google flow or backend OAuth redirect
      await loginWithGoogle();
    } catch (err: any) {
      setError(err?.message || 'Google authentication failed');
      setLoading(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string, demoPassword: string) => {
    setError(null);
    setLoading(true);
    try {
      await login(demoEmail, demoPassword);
    } catch (err: any) {
      setError(err?.message || 'Demo sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (authModalView === 'login') {
      if (!email.trim() || !password) {
        setError('Please enter both email and password.');
        return;
      }
      setLoading(true);
      try {
        await login(email.trim(), password);
      } catch (err: any) {
        setError(err?.message || 'Failed to sign in. Please verify your credentials.');
      } finally {
        setLoading(false);
      }
    } else if (authModalView === 'register') {
      if (!firstName.trim() || !email.trim() || !password) {
        setError('Please complete all required fields.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      if (!agreeTerms) {
        setError('Please accept our terms of service to continue.');
        return;
      }
      setLoading(true);
      try {
        await register({
          firstName: firstName.trim(),
          lastName: lastName.trim() || undefined,
          email: email.trim(),
          password,
        });
      } catch (err: any) {
        setError(err?.message || 'Registration failed. This email may already be in use.');
      } finally {
        setLoading(false);
      }
    } else if (authModalView === 'forgot') {
      if (!email.trim()) {
        setError('Please enter your email address.');
        return;
      }
      setLoading(true);
      try {
        const msg = await forgotPasswordApi(email.trim());
        setSuccessMsg(msg || 'If an account exists for this email, a reset link has been sent.');
      } catch (err: any) {
        setError(err?.message || 'Could not process request.');
      } finally {
        setLoading(false);
      }
    }
  };

  const view = authModalView;
  const title = view === 'login' ? 'Sign in' : view === 'register' ? 'Create an account' : 'Reset your password';
  const intro =
    view === 'login'
      ? 'Sign in to add to your bag, save pieces and check out.'
      : view === 'register'
        ? 'Track orders, save pieces for later and check out faster.'
        : 'Enter your email and we will send you a link to choose a new password.';
  const toggle = (
    <button
      type="button"
      onClick={() => setShowPassword(!showPassword)}
      className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:text-ink"
      aria-label={showPassword ? 'Hide password' : 'Show password'}
    >
      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
    </button>
  );

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/40" onClick={closeAuthModal} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="relative max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white px-6 pb-8 pt-7 shadow-[0_24px_64px_-24px_rgba(0,0,0,0.35)] sm:max-w-[440px] sm:rounded-3xl sm:px-8"
      >
        <button
          onClick={closeAuthModal}
          className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-body hover:bg-paper hover:text-ink"
          aria-label="Close"
        >
          <X className="h-5 w-5" strokeWidth={1.5} />
        </button>

        <h2 id="auth-modal-title" className="pr-10 font-display text-[36px] leading-none text-ink">
          {title}
        </h2>
        <p className="mt-2 text-sm text-body">{intro}</p>

        {view !== 'forgot' && (
          <div className="mt-6">
            <GoogleButton onClick={handleGoogleAuth} />
            <OrDivider label="or with email" />
          </div>
        )}

        <div className={view === 'forgot' ? 'mt-6' : ''}>
          {error && <FormError>{error}</FormError>}
          {successMsg && (
            <div role="status" className="mb-5 rounded-lg bg-[#e8f5ee] px-4 py-3 text-[13px] text-[#167a45]">
              {successMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {view === 'register' && (
              <div className="grid grid-cols-2 gap-3">
                <AuthField
                  id="am-first"
                  label="First name"
                  autoComplete="given-name"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                />
                <AuthField
                  id="am-last"
                  label="Last name"
                  autoComplete="family-name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                />
              </div>
            )}
            <AuthField
              id="am-email"
              label="Email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
            />
            {view !== 'forgot' && (
              <AuthField
                id="am-password"
                label="Password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={view === 'login' ? 'current-password' : 'new-password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={view === 'register' ? 'At least 6 characters' : undefined}
                trailing={toggle}
                aside={
                  view === 'login' ? (
                    <button
                      type="button"
                      onClick={() => openAuthModal('forgot')}
                      className="text-[13px] text-body underline underline-offset-4 hover:text-ink"
                    >
                      Forgot password?
                    </button>
                  ) : undefined
                }
              />
            )}
            {view === 'register' && (
              <>
                <AuthField
                  id="am-confirm"
                  label="Confirm password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
                <label className="flex cursor-pointer items-start gap-3 text-[13px] text-body">
                  <input
                    type="checkbox"
                    checked={agreeTerms}
                    onChange={(e) => setAgreeTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-ink"
                  />
                  <span>I agree to the Terms of Service and Privacy Policy.</span>
                </label>
              </>
            )}
            <button
              type="submit"
              disabled={loading}
              className="min-h-12 w-full rounded-full bg-ink text-[15px] font-medium text-white transition-colors hover:bg-[#2a2a2a] disabled:opacity-60"
            >
              {loading
                ? 'Please wait…'
                : view === 'login'
                  ? 'Sign in'
                  : view === 'register'
                    ? 'Create account'
                    : 'Send reset link'}
            </button>
          </form>

          {import.meta.env.DEV && view === 'login' && (
            <DemoAccounts onLogin={(e, p) => handleDemoLogin(e, p)} disabled={loading} />
          )}
        </div>

        <p className="mt-6 border-t border-line pt-5 text-sm text-body">
          {view === 'login' && (
            <>
              New to Nova?{' '}
              <button type="button" onClick={() => openAuthModal('register')} className="text-ink underline underline-offset-4">
                Create an account
              </button>
            </>
          )}
          {view === 'register' && (
            <>
              Already have an account?{' '}
              <button type="button" onClick={() => openAuthModal('login')} className="text-ink underline underline-offset-4">
                Sign in
              </button>
            </>
          )}
          {view === 'forgot' && (
            <button type="button" onClick={() => openAuthModal('login')} className="text-ink underline underline-offset-4">
              Back to sign in
            </button>
          )}
        </p>
      </div>
    </div>
  );
};
