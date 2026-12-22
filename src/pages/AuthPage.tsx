import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, ShieldCheck, Store } from 'lucide-react';
import { getNeonAuth, neonAuth } from '../lib/neon-auth';

type AuthMode = 'sign-in' | 'sign-up';

export function AuthPage({ navigate }: { navigate: (path: string) => void }) {
  const [mode, setMode] = useState<AuthMode>(window.location.pathname.endsWith('sign-up') ? 'sign-up' : 'sign-in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verificationEmail, setVerificationEmail] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [session, setSession] = useState<{ user: { name: string; email: string; emailVerified?: boolean }; session: { token: string } } | null>(null);
  const [reviewer, setReviewer] = useState<boolean | null>(null);

  const refreshSession = async () => {
    const result = await getNeonAuth().getSession();
    setReviewer(null);
    if (result.data && 'user' in result.data && result.data.user) setSession(result.data as typeof session);
    else setSession(null);
  };

  useEffect(() => {
    if (neonAuth) void refreshSession().catch(() => setError('Sign-in is temporarily unavailable.'));
  }, []);

  const sessionToken = session?.session?.token;
  useEffect(() => {
    setReviewer(null);
    if (!sessionToken) return;
    const controller = new AbortController();
    void fetch('/api/business/organizations?view=access', {
      headers: { Authorization: `Bearer ${sessionToken}` },
      signal: controller.signal,
    })
      .then(async response => response.ok && (await response.json()).reviewer === true)
      .then(allowed => { if (!controller.signal.aborted) setReviewer(allowed); })
      .catch(() => { if (!controller.signal.aborted) setReviewer(false); });
    return () => controller.abort();
  }, [sessionToken]);

  async function verifyEmail(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const auth = getNeonAuth();
      const result = await auth.$fetch('/email-otp/verify-email', {
        method: 'POST', body: { email: verificationEmail, otp: verificationCode },
      });
      if (result.error) throw new Error(result.error.message || 'Could not verify this code.');
      setVerificationEmail('');
      setVerificationCode('');
      setMode('sign-in');
      setMessage('Email verified. Sign in to continue.');
      await refreshSession();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not verify your email.');
    } finally { setBusy(false); }
  }

  async function resendCode() {
    setBusy(true); setError('');
    try {
      const result = await getNeonAuth().$fetch('/email-otp/send-verification-otp', {
        method: 'POST', body: { email: verificationEmail, type: 'email-verification' },
      });
      if (result.error) throw new Error(result.error.message || 'Could not request a code.');
      setMessage('Check your email for a verification code.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not request a verification code.');
    } finally { setBusy(false); }
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      const auth = getNeonAuth();
      const result = mode === 'sign-up'
        ? await auth.signUp.email({ name: name.trim(), email: email.trim(), password })
        : await auth.signIn.email({ email: email.trim(), password });
      if (result.error?.code === 'EMAIL_NOT_VERIFIED') {
        setVerificationEmail(email.trim().toLowerCase());
        setPassword('');
        setMessage('Use the code in your email or request a new one.');
        return;
      }
      if (result.error) throw new Error(result.error.message || 'Authentication failed.');
      if (mode === 'sign-up' && result.data?.user?.emailVerified === false && !result.data?.token) {
        setVerificationEmail(email.trim().toLowerCase());
        setMessage('Enter the verification code sent to your email.');
      } else {
        await refreshSession();
        setMode('sign-in');
      }
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally { setBusy(false); }
  };

  const signOut = async () => {
    setBusy(true); setError(''); setMessage('');
    const result = await getNeonAuth().signOut();
    if (result.error) setError(result.error.message || 'Could not sign out.');
    else { setSession(null); setReviewer(null); setMessage('You have been signed out.'); }
    setBusy(false);
  };

  return (
    <main className="min-h-[75vh] bg-[#0B0F17] px-4 py-12 text-white sm:py-16">
      <div className="mx-auto grid max-w-6xl overflow-hidden rounded-3xl border border-white/10 bg-[#101828] shadow-2xl lg:grid-cols-[1fr_.9fr]">
        <section className="relative overflow-hidden p-8 sm:p-12">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#087F5B]/25 blur-3xl" />
          <button onClick={() => navigate('/business')} className="relative mb-12 inline-flex items-center gap-2 text-sm text-[#CBD5E1] hover:text-[#C8F75A]"><ArrowLeft className="h-4 w-4" /> Back to business workspace</button>
          <div className="relative inline-flex items-center gap-2 rounded-full border border-[#C8F75A]/25 bg-[#C8F75A]/10 px-3 py-1.5 text-xs font-semibold text-[#C8F75A]"><ShieldCheck className="h-4 w-4" /> NOVERA BUSINESS IDENTITY</div>
          <h1 className="relative mt-6 max-w-xl font-display text-4xl font-extrabold leading-tight sm:text-5xl">One secure identity for your business on Novera.</h1>
          <p className="relative mt-5 max-w-xl text-base leading-8 text-[#CBD5E1]">Sign in to continue to the buyer and supplier workspace. Your account identity is managed by Neon Auth; business membership and permissions are handled separately.</p>
          <div className="relative mt-10 flex items-center gap-3 rounded-2xl border border-white/10 bg-black/20 p-4"><Store className="h-6 w-6 text-[#C8F75A]" /><div><p className="text-sm font-semibold">Buyer and supplier access</p><p className="mt-1 text-xs text-[#94A3B8]">Business onboarding follows account verification.</p></div></div>
        </section>
        <section className="border-t border-white/10 bg-[#0D1523] p-6 sm:p-10 lg:border-l lg:border-t-0">
          {!neonAuth ? <p role="status" className="text-slate-300">Business sign-in is unavailable on this deployment.</p>
          : session && !verificationEmail ? (
            <div className="flex h-full flex-col justify-center">
              <CheckCircle2 className="h-10 w-10 text-[#C8F75A]" />
              <h2 className="mt-5 text-2xl font-bold">You're signed in</h2>
              <p className="mt-2 text-sm text-[#CBD5E1]">{session.user.name} · {session.user.email}</p>
              {message && <p role="status" className="mt-3 text-sm text-[#C8F75A]">{message}</p>}
              {session.user.emailVerified === false && (
                <button type="button" className="mt-4 self-start text-sm text-[#C8F75A] underline"
                  onClick={() => {
                    setError('');
                    setMessage('');
                    setVerificationCode('');
                    setVerificationEmail(session.user.email);
                  }}>Verify email address</button>
              )}
              {reviewer === null
                ? <p role="status" className="mt-4 text-sm text-slate-300">Checking workspace access…</p>
                : reviewer
                  ? <a href="/business/operations#verification" className="mt-8 inline-flex justify-center rounded-xl bg-[#087F5B] px-5 py-3.5 text-sm font-bold">Open reviewer workspace</a>
                  : <button onClick={() => navigate('/business')} className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-[#087F5B] px-5 py-3.5 text-sm font-bold">Continue to business workspace <ArrowRight className="h-4 w-4" /></button>}
              <button disabled={busy} onClick={signOut} className="mt-3 rounded-xl border border-[#334155] px-5 py-3 text-sm font-semibold text-[#CBD5E1] disabled:opacity-50">{busy ? 'Signing out…' : 'Sign out'}</button>
            </div>
          ) : verificationEmail ? (
            <form className="space-y-4" onSubmit={verifyEmail}>
              <h2 className="text-2xl font-bold">Verify your email</h2>
              <p className="text-sm text-slate-300">{verificationEmail}</p>
              <label className="block text-sm font-semibold">Verification code
                <input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code"
                  value={verificationCode} onChange={e => setVerificationCode(e.target.value)}
                  className="mt-2 block w-full rounded-xl border border-slate-600 bg-[#101828] px-4 py-3"/>
              </label>
              {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
              {message && <p role="status" className="text-sm text-[#C8F75A]">{message}</p>}
              <button type="submit" disabled={busy} className="rounded-xl bg-[#087F5B] px-5 py-3 font-semibold disabled:opacity-60">Verify email</button>
              <div className="flex gap-4 text-sm text-[#C8F75A]">
                <button type="button" disabled={busy} onClick={resendCode} className="underline">Send verification code</button>
                <button type="button" disabled={busy} onClick={() => {
                  setVerificationEmail(''); setVerificationCode(''); setError(''); setMessage(''); setMode('sign-in');
                }} className="underline">Back to sign-in</button>
              </div>
            </form>
          ) : (
            <>
              <p className="text-xs font-bold uppercase tracking-[.18em] text-[#C8F75A]">Business account</p>
              <h2 className="mt-3 text-2xl font-bold">{mode === 'sign-in' ? 'Welcome back' : 'Create your account'}</h2>
              <p className="mt-2 text-sm leading-6 text-[#94A3B8]">{mode === 'sign-in' ? 'Sign in to continue to Novera.' : 'Create an individual identity first. You will add or join a business after signing in.'}</p>
              <div className="mt-7 grid grid-cols-2 rounded-xl border border-[#334155] bg-[#101828] p-1">
                <button onClick={() => { setMode('sign-in'); setError(''); setMessage(''); }} className={`rounded-lg px-3 py-2.5 text-sm font-semibold ${mode === 'sign-in' ? 'bg-[#087F5B] text-white' : 'text-[#94A3B8]'}`}>Sign in</button>
                <button onClick={() => { setMode('sign-up'); setError(''); setMessage(''); }} className={`rounded-lg px-3 py-2.5 text-sm font-semibold ${mode === 'sign-up' ? 'bg-[#087F5B] text-white' : 'text-[#94A3B8]'}`}>Create account</button>
              </div>
              <form onSubmit={submit} className="mt-6 space-y-4">
                {mode === 'sign-up' && <label className="block text-xs font-semibold text-[#CBD5E1]">Full name<input required autoComplete="name" value={name} onChange={e => setName(e.target.value)} className="mt-2 w-full rounded-xl border border-[#334155] bg-[#101828] px-4 py-3 text-sm text-white outline-none focus:border-[#087F5B]" placeholder="Your name" /></label>}
                <label className="block text-xs font-semibold text-[#CBD5E1]">Email address<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className="mt-2 w-full rounded-xl border border-[#334155] bg-[#101828] px-4 py-3 text-sm text-white outline-none focus:border-[#087F5B]" placeholder="you@business.com" /></label>
                <label className="block text-xs font-semibold text-[#CBD5E1]">Password<span className="relative mt-2 block"><input required minLength={8} type={showPassword ? 'text' : 'password'} autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'} value={password} onChange={e => setPassword(e.target.value)} className="w-full rounded-xl border border-[#334155] bg-[#101828] px-4 py-3 pr-12 text-sm text-white outline-none focus:border-[#087F5B]" placeholder="At least 8 characters" /><button type="button" onClick={() => setShowPassword(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></span></label>
                {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-200">{error}</p>}
                {message && <p role="status" className="rounded-xl border border-[#087F5B]/40 bg-[#087F5B]/10 p-3 text-sm text-[#C8F75A]">{message}</p>}
                <button disabled={busy} type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#087F5B] px-5 py-3.5 text-sm font-bold text-white hover:bg-[#099268] disabled:cursor-not-allowed disabled:opacity-60">{busy ? 'Please wait…' : mode === 'sign-in' ? 'Sign in securely' : 'Create account'} <ArrowRight className="h-4 w-4" /></button>
              </form>
              <p className="mt-5 text-[11px] leading-5 text-[#64748B]">Do not share your password or verification codes. Business permissions are not assigned until organisation onboarding and access policies are completed.</p>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
