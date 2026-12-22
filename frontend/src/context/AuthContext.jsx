import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { apiRequest, getDemoToken, setDemoToken } from '../services/apiClient.js';

const AuthContext = createContext(null);

function mapSupabaseUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    email: u.email,
    name: u.user_metadata?.name || u.email?.split('@')[0] || 'User',
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const isDemoMode = !supabase;

  const logout = useCallback(async () => {
    setDemoToken('');
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    setUser(null);
  }, []);

  useEffect(() => {
    function onUnauthorized() {
      setDemoToken('');
      setUser(null);
    }
    window.addEventListener('swiggy:unauthorized', onUnauthorized);
    return () => window.removeEventListener('swiggy:unauthorized', onUnauthorized);
  }, []);

  useEffect(() => {
    let mounted = true;

    if (supabase) {
      supabase.auth
        .getSession()
        .then(async ({ data }) => {
          if (!mounted) return;
          if (data?.session?.user) {
            setUser(mapSupabaseUser(data.session.user));
            setLoading(false);
            return;
          }
          // Keep active Guest session when Supabase session is null
          const guestToken = getDemoToken();
          if (guestToken) {
            try {
              const res = await apiRequest('/auth/me', { token: guestToken, skipAuthEvent: true });
              if (mounted && res?.user) {
                setUser(res.user);
                setLoading(false);
                return;
              }
            } catch {
              setDemoToken('');
            }
          }
          if (mounted) {
            setUser(null);
            setLoading(false);
          }
        })
        .catch(() => {
          if (mounted) setLoading(false);
        });

      const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
        if (!mounted) return;
        if (session?.user) {
          setDemoToken('');
          setUser(mapSupabaseUser(session.user));
          return;
        }
        // Do not wipe an active Guest session on INITIAL_SESSION/null events
        if (event !== 'SIGNED_OUT' && getDemoToken()) {
          return;
        }
        if (event === 'SIGNED_OUT' && getDemoToken()) {
          return;
        }
        setUser(null);
      });

      return () => {
        mounted = false;
        listener?.subscription?.unsubscribe();
      };
    }

    // Demo Mode session restoration
    const token = getDemoToken();
    if (!token) {
      setLoading(false);
      return;
    }

    apiRequest('/auth/me', { token, skipAuthEvent: true })
      .then((res) => {
        if (mounted) setUser(res.user);
      })
      .catch(() => {
        setDemoToken('');
        if (mounted) setUser(null);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  async function login(email, password) {
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message);
      const mapped = mapSupabaseUser(data.user);
      setUser(mapped);
      return mapped;
    }

    const res = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuthEvent: true,
    });
    setDemoToken(res.access_token);
    setUser(res.user);
    return res.user;
  }

  async function register(name, email, password) {
    if (supabase) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { name } },
      });
      if (error) throw new Error(error.message);
      if (data.session) {
        const mapped = mapSupabaseUser(data.user);
        setUser(mapped);
        return { user: mapped, needsEmailConfirm: false };
      }
      return { user: mapSupabaseUser(data.user), needsEmailConfirm: true };
    }

    const res = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
      skipAuthEvent: true,
    });
    setDemoToken(res.access_token);
    setUser(res.user);
    return { user: res.user, needsEmailConfirm: false };
  }

  async function demoLogin() {
    const res = await apiRequest('/auth/demo-login', {
      method: 'POST',
      skipAuthEvent: true,
    });
    setDemoToken(res.access_token);
    setUser(res.user);
    return res.user;
  }

  async function forgotPassword(email) {
    if (supabase) {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw new Error(error.message);
      return {
        sent: true,
        message: 'If an account exists for that email, a password reset link has been sent.',
      };
    }

    return apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
      skipAuthEvent: true,
    });
  }

  async function resetPassword(newPassword) {
    if (!supabase) {
      throw new Error('Password reset via email link is only available in Supabase Auth mode.');
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
    return true;
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isDemoMode,
        login,
        register,
        demoLogin,
        forgotPassword,
        resetPassword,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
