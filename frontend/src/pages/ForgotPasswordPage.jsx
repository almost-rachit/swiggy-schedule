import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Mail, Utensils } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import Button from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { FieldLabel, TextInput } from '../components/ui/Input.jsx';

export default function ForgotPasswordPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { forgotPassword, resetPassword } = useAuth();

  const isResetMode = location.pathname === '/reset-password';

  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const redirectTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);
    try {
      if (isResetMode) {
        if (newPassword.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        await resetPassword(newPassword);
        setMessage('Password updated! Redirecting to dashboard...');
        if (redirectTimerRef.current) window.clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = window.setTimeout(
          () => navigate('/', { replace: true }),
          1200
        );
      } else {
        const res = await forgotPassword(email.trim());
        setMessage(res.message || 'Check your email for a password reset link.');
      }
    } catch (err) {
      setError(err.message || 'Request failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-x-clip bg-savor-bg px-4 py-10">
      <div className="savor-ambient-layer" aria-hidden="true">
        <div className="savor-dot-matrix" />
        <div className="savor-ambient-orb savor-ambient-orb--primary" />
        <div className="savor-ambient-orb savor-ambient-orb--secondary" />
      </div>
      <Card className="savor-route-enter relative z-[1] w-full max-w-md p-6 sm:p-8">
        <div className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-savor-fg">
          <span className="grid h-8 w-8 place-items-center rounded-savor-sm bg-savor-primary text-savor-inverse">
            <Utensils className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <span>
            swiggy<span className="text-sm font-medium text-savor-muted"> schedule</span>
          </span>
        </div>

        <h1 className="mt-6 text-2xl font-bold tracking-tight text-savor-fg">
          {isResetMode ? 'Set a new password' : 'Reset your password'}
        </h1>
        <p className="mt-1 text-sm text-savor-secondary">
          {isResetMode
            ? 'Enter your new password below.'
            : "Enter your account email and we'll send a password reset link."}
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-savor-sm border border-savor-errorBorder bg-savor-errorBg px-3.5 py-2.5 text-xs font-medium text-savor-errorFg"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {message && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-savor-sm border border-savor-successBorder bg-savor-successBg px-3.5 py-2.5 text-xs font-semibold text-savor-successFg"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{message}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {isResetMode ? (
            <div>
              <FieldLabel htmlFor="new-password">New Password (min 6 chars)</FieldLabel>
              <TextInput
                id="new-password"
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>
          ) : (
            <div>
              <FieldLabel htmlFor="forgot-email">Email</FieldLabel>
              <TextInput
                id="forgot-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
          )}

          <Button type="submit" size="lg" loading={submitting} className="w-full">
            {!submitting && <Mail className="h-4 w-4" aria-hidden="true" />}
            {isResetMode ? 'Update Password' : 'Send Reset Link'}
          </Button>
        </form>

        <div className="mt-5 text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-savor-secondary transition-colors hover:text-savor-fg"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Sign In
          </Link>
        </div>
      </Card>
    </main>
  );
}
