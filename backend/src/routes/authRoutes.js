import crypto from 'crypto';
import { Router } from 'express';
import { env } from '../config/env.js';
import { getSupabaseAnonClient, getSupabaseClient } from '../config/supabase.js';
import { DEMO_USER_ID } from '../db/demoSeed.js';
import { scheduleStore } from '../db/scheduleStore.js';
import { isGuestLoginEnabled, issueDemoToken, requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Validation Error', message: 'Name is required' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
      return res.status(400).json({ error: 'Validation Error', message: 'Valid email is required' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({
        error: 'Validation Error',
        message: 'Password must be at least 6 characters',
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const cleanName = String(name).trim();

    if (env.isDemoMode) {
      const existing = await scheduleStore.getProfileByEmail(normalizedEmail);
      if (existing) {
        return res.status(409).json({
          error: 'Conflict',
          message: 'An account with this email already exists',
        });
      }
      const profile = await scheduleStore.createDemoProfile({
        name: cleanName,
        email: normalizedEmail,
        password: String(password),
      });
      const token = issueDemoToken(profile);
      return res.status(201).json({
        user: { id: profile.id, name: profile.name, email: profile.email },
        access_token: token,
        mode: 'demo',
      });
    }

    const adminClient = getSupabaseClient();
    const anonClient = getSupabaseAnonClient();

    const { data, error } = await adminClient.auth.admin.createUser({
      email: normalizedEmail,
      password: String(password),
      email_confirm: true,
      user_metadata: { name: cleanName },
    });
    if (error) {
      const status = error.message?.toLowerCase().includes('already') ? 409 : 400;
      return res.status(status).json({ error: 'Registration Failed', message: error.message });
    }

    await adminClient.from('profiles').upsert({
      id: data.user.id,
      name: cleanName,
      email: normalizedEmail,
    });

    const { data: signInData, error: signInErr } = await anonClient.auth.signInWithPassword({
      email: normalizedEmail,
      password: String(password),
    });
    if (signInErr) {
      return res.status(400).json({ error: 'Login Failed', message: signInErr.message });
    }

    return res.status(201).json({
      user: { id: data.user.id, name: cleanName, email: normalizedEmail },
      access_token: signInData.session.access_token,
      refresh_token: signInData.session.refresh_token,
      mode: 'supabase',
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({
        error: 'Validation Error',
        message: 'Email and password are required',
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    if (env.isDemoMode) {
      const profile = await scheduleStore.verifyDemoCredentials(normalizedEmail, String(password));
      if (!profile) {
        return res.status(401).json({
          error: 'Unauthorized',
          message: 'Invalid email or password',
        });
      }
      const token = issueDemoToken(profile);
      return res.json({
        user: { id: profile.id, name: profile.name, email: profile.email },
        access_token: token,
        mode: 'demo',
      });
    }

    const anonClient = getSupabaseAnonClient();
    const { data, error } = await anonClient.auth.signInWithPassword({
      email: normalizedEmail,
      password: String(password),
    });
    if (error || !data?.session) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: error?.message || 'Invalid email or password',
      });
    }

    return res.json({
      user: {
        id: data.user.id,
        name: data.user.user_metadata?.name || normalizedEmail.split('@')[0],
        email: data.user.email,
      },
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      mode: 'supabase',
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/demo-login', async (req, res) => {
  if (!isGuestLoginEnabled()) {
    const message = 'Guest login is disabled in this environment.';
    return res.status(403).json({
      error: { code: 'GUEST_LOGIN_DISABLED', message },
      code: 'GUEST_LOGIN_DISABLED',
      message,
      requestId: req.id || null,
    });
  }

  const guestFallback = {
    id: DEMO_USER_ID,
    name: 'Rachit (Guest)',
    email: 'guest@swiggy-schedule.local',
  };

  if (env.isDemoMode) {
    const profile = (await scheduleStore.getProfileById(DEMO_USER_ID)) || guestFallback;
    const token = issueDemoToken({
      ...profile,
      name: profile.name === 'Demo Student' ? 'Rachit (Guest)' : profile.name,
    });
    return res.json({
      user: {
        id: profile.id,
        name: profile.name === 'Demo Student' ? 'Rachit (Guest)' : profile.name,
        email: profile.email,
        is_guest: true,
      },
      access_token: token,
      mode: 'demo',
    });
  }

  // Live Supabase mode: use one dedicated, isolated real Supabase guest account so every Vercel Lambda shares persistent state
  const adminClient = getSupabaseClient();
  const anonClient = getSupabaseAnonClient();
  if (adminClient && anonClient) {
    const guestEmail = guestFallback.email;
    const guestSecretBase =
      process.env.DEMO_TOKEN_SECRET ||
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      'swiggy-schedule-guest-fallback';
    const guestPassword = `Sg!${crypto
      .createHash('sha256')
      .update(`${guestSecretBase}:supabase-guest-account-v1`)
      .digest('hex')
      .slice(0, 28)}`;

    try {
      let signIn = await anonClient.auth.signInWithPassword({
        email: guestEmail,
        password: guestPassword,
      });

      if (signIn.error || !signIn.data?.session) {
        const created = await adminClient.auth.admin.createUser({
          email: guestEmail,
          password: guestPassword,
          email_confirm: true,
          user_metadata: { name: 'Rachit (Guest)', is_guest: true },
        });
        if (created.data?.user?.id) {
          await adminClient.from('profiles').upsert({
            id: created.data.user.id,
            name: 'Rachit (Guest)',
            email: guestEmail,
          });
        } else {
          // ensure password matches if guest account was provisioned earlier with a different secret
          const listed = await adminClient.auth.admin.listUsers({ perPage: 200 });
          const existing = listed.data?.users?.find(
            (u) => String(u.email || '').toLowerCase() === guestEmail
          );
          if (existing?.id) {
            await adminClient.auth.admin.updateUserById(existing.id, {
              password: guestPassword,
              email_confirm: true,
              user_metadata: { name: 'Rachit (Guest)', is_guest: true },
            });
            await adminClient.from('profiles').upsert({
              id: existing.id,
              name: 'Rachit (Guest)',
              email: guestEmail,
            });
          }
        }
        signIn = await anonClient.auth.signInWithPassword({
          email: guestEmail,
          password: guestPassword,
        });
      }

      if (signIn.data?.session && signIn.data?.user) {
        // guarantee profile row exists so FK constraints never fail
        await adminClient.from('profiles').upsert({
          id: signIn.data.user.id,
          name: 'Rachit (Guest)',
          email: guestEmail,
        });
        return res.json({
          user: {
            id: signIn.data.user.id,
            name: 'Rachit (Guest)',
            email: guestEmail,
            is_guest: true,
          },
          access_token: signIn.data.session.access_token,
          refresh_token: signIn.data.session.refresh_token,
          mode: 'guest',
        });
      }
    } catch (err) {
      console.warn('[Guest Supabase Login Fallback]:', err?.message || err);
    }
  }

  // Fallback when Supabase clients are unavailable (e.g. unit test flipping env.isDemoMode = false)
  const token = issueDemoToken(guestFallback);
  return res.json({
    user: {
      ...guestFallback,
      is_guest: true,
    },
    access_token: token,
    mode: 'guest',
  });
});

router.post('/forgot-password', async (req, res, next) => {
  try {
    const { email } = req.body || {};
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
      return res.status(400).json({ error: 'Validation Error', message: 'Valid email is required' });
    }

    if (env.isDemoMode) {
      return res.json({
        sent: true,
        message:
          'Demo mode: password reset emails are simulated. Use your demo credentials or register a new account.',
      });
    }

    const anonClient = getSupabaseAnonClient();
    const redirectTo = `${env.frontendUrl.split(',')[0].trim()}/reset-password`;
    const { error } = await anonClient.auth.resetPasswordForEmail(
      String(email).trim().toLowerCase(),
      { redirectTo }
    );
    if (error) {
      return res.status(400).json({ error: 'Reset Failed', message: error.message });
    }
    return res.json({
      sent: true,
      message: 'If an account exists for that email, a password reset link has been sent.',
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({
    user: req.user,
    mode: env.isDemoMode ? 'demo' : 'supabase',
  });
});

export default router;
