import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthField, AuthShell, FormError } from '../../components/auth/AuthShell';
import { forgotPasswordApi } from '../../services/authApi';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await forgotPasswordApi(email.trim());
      setSubmitted(true);
    } catch (err: any) {
      setError(err?.message || 'Could not process request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title={submitted ? 'Check your email' : 'Reset your password'}
      intro={
        submitted ? (
          <>
            If an account exists for <span className="text-ink">{email}</span>, we have sent a link to reset its
            password. The link expires after a short time.
          </>
        ) : (
          'Enter the email you signed up with and we will send you a link to choose a new password.'
        )
      }
      footer={
        <Link to="/login" className="text-ink underline underline-offset-4">
          Back to sign in
        </Link>
      }
    >
      {submitted ? (
        <button
          type="button"
          onClick={() => setSubmitted(false)}
          className="min-h-12 w-full rounded-full border border-line-strong text-sm font-medium hover:border-ink"
        >
          Use a different email
        </button>
      ) : (
        <>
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
            <button
              type="submit"
              disabled={loading}
              className="min-h-12 w-full rounded-full bg-ink text-[15px] font-medium text-white transition-colors hover:bg-[#2a2a2a] disabled:opacity-60"
            >
              {loading ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
        </>
      )}
    </AuthShell>
  );
};
