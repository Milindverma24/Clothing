import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { AuthField, AuthShell, FormError } from '../../components/auth/AuthShell';
import { resetPasswordApi } from '../../services/authApi';

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const queryParams = new URLSearchParams(location.search);
  const token = queryParams.get('token') || '';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setError('Missing or invalid password reset token.');
      return;
    }
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      await resetPasswordApi({ token, newPassword });
      setSuccess(true);
      setTimeout(() => {
        navigate('/login');
      }, 2500);
    } catch (err: any) {
      setError(err?.message || 'Password reset token has expired or is invalid.');
    } finally {
      setLoading(false);
    }
  };

  const toggle = (
    <button
      type="button"
      onClick={() => setShowPassword(!showPassword)}
      className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:text-ink"
      aria-label={showPassword ? 'Hide passwords' : 'Show passwords'}
    >
      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
    </button>
  );

  return (
    <AuthShell
      title={success ? 'Password updated' : 'Choose a new password'}
      intro={success ? 'Taking you to sign in…' : 'Use at least 6 characters. You will sign in with it next time.'}
      footer={
        <Link to="/login" className="text-ink underline underline-offset-4">
          Back to sign in
        </Link>
      }
    >
      {success ? (
        <Link
          to="/login"
          className="flex min-h-12 w-full items-center justify-center rounded-full bg-ink text-[15px] font-medium text-white"
        >
          Sign in now
        </Link>
      ) : !token ? (
        <FormError>
          This reset link is missing its code. Request a new one from{' '}
          <Link to="/forgot-password" className="underline underline-offset-4">
            the reset page
          </Link>
          .
        </FormError>
      ) : (
        <>
          {error && <FormError>{error}</FormError>}
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <AuthField
              label="New password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              trailing={toggle}
            />
            <AuthField
              label="Confirm new password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            <button
              type="submit"
              disabled={loading}
              className="min-h-12 w-full rounded-full bg-ink text-[15px] font-medium text-white transition-colors hover:bg-[#2a2a2a] disabled:opacity-60"
            >
              {loading ? 'Saving…' : 'Save new password'}
            </button>
          </form>
        </>
      )}
    </AuthShell>
  );
};
