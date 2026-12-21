import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, UserPlus, Utensils } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { markWelcomeSeen } from '../utils/welcome.js';
import Button from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { FieldLabel, TextInput } from '../components/ui/Input.jsx';

export default function RegisterPage() {
  const navigate = useNavigate();
  const { register } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setNotice('');

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await register(name.trim(), email.trim(), password);
      if (res.needsEmailConfirm) {
        setNotice('Account created! Please check your email to confirm, then sign in.');
      } else {
        markWelcomeSeen();
        navigate('/', { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Registration failed');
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

        <h1 className="mt-6 text-2xl font-bold tracking-tight text-savor-fg">Create your account</h1>
        <p className="mt-1 text-sm text-savor-secondary">
          Plan recurring lunches &amp; dinners with full daily control.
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

        {notice && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-savor-sm border border-savor-successBorder bg-savor-successBg px-3.5 py-2.5 text-xs font-semibold text-savor-successFg"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{notice}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <FieldLabel htmlFor="reg-name">Full Name</FieldLabel>
            <TextInput
              id="reg-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Arjun Sharma"
            />
          </div>

          <div>
            <FieldLabel htmlFor="reg-email">Email</FieldLabel>
            <TextInput
              id="reg-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>

          <div>
            <FieldLabel htmlFor="reg-password">Password (min 6 chars)</FieldLabel>
            <TextInput
              id="reg-password"
              type="password"
              required
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          <div>
            <FieldLabel htmlFor="reg-confirm">Confirm Password</FieldLabel>
            <TextInput
              id="reg-confirm"
              type="password"
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          <Button type="submit" size="lg" loading={submitting} className="w-full">
            {!submitting && <UserPlus className="h-4 w-4" aria-hidden="true" />}
            Create Account
          </Button>
        </form>

        <p className="mt-5 text-center text-xs text-savor-secondary">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-savor-primary hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </main>
  );
}
