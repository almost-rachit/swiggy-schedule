import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, LogIn, Sparkles, Utensils } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { markWelcomeSeen } from '../utils/welcome.js';
import Button from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { FieldLabel, TextInput } from '../components/ui/Input.jsx';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login, demoLogin, isDemoMode } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      markWelcomeSeen();
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Invalid email or password');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoLogin() {
    setError('');
    setSubmitting(true);
    try {
      await demoLogin();
      markWelcomeSeen();
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Demo login failed');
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

        <h1 className="mt-6 text-2xl font-bold tracking-tight text-savor-fg">Welcome back</h1>
        <p className="mt-1 text-sm text-savor-secondary">
          Sign in to manage your recurring lunch &amp; dinner schedules.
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

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <FieldLabel htmlFor="login-email">Email</FieldLabel>
            <TextInput
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <FieldLabel htmlFor="login-password" className="mb-0">
                Password
              </FieldLabel>
              <Link
                to="/forgot-password"
                className="text-xs font-semibold text-savor-primary hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <TextInput
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          <Button type="submit" size="lg" loading={submitting} className="w-full">
            {!submitting && <LogIn className="h-4 w-4" aria-hidden="true" />}
            Sign In
          </Button>
        </form>

        <div className="mt-4 border-t border-savor-border pt-4">
          <Button
            variant="secondary"
            size="lg"
            disabled={submitting}
            onClick={handleDemoLogin}
            className="w-full bg-savor-subtle"
          >
            <Sparkles className="h-4 w-4 text-savor-primary" aria-hidden="true" />
            {isDemoMode ? 'Continue as guest' : 'Continue as guest'}
          </Button>
          <p className="mt-1.5 text-center text-[11px] text-savor-muted">
            Explore as Rachit (Guest) with sample campus meals.
          </p>
        </div>

        <p className="mt-5 text-center text-xs text-savor-secondary">
          New to Swiggy Scheduled Meals?{' '}
          <Link to="/register" className="font-semibold text-savor-primary hover:underline">
            Create an account
          </Link>
        </p>
      </Card>
    </main>
  );
}
