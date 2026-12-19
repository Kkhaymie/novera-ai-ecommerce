import { useState, type FormEvent } from 'react';
import { createAuthClient } from '@neon/auth';
import { BetterAuthReactAdapter } from '@neon/auth/react/adapters';

type Step = 'send-verification' | 'verify' | 'send-password' | 'set-password' | 'done';

const inputClass = 'mt-2 w-full rounded-xl border border-slate-600 bg-[#0B0F17] px-4 py-3 text-white';
const buttonClass = 'w-full rounded-xl bg-[#087F5B] px-4 py-3 font-semibold text-white disabled:opacity-60';

const labels: Record<Step, string> = {
  'send-verification': 'Send verification code',
  verify: 'Verify email',
  'send-password': 'Send password setup code',
  'set-password': 'Save password',
  done: 'Account ready',
};

export function ReviewerSetupPage({ authUrl }: { authUrl: string }) {
  const [auth] = useState(() => createAuthClient(authUrl, {
    adapter: BetterAuthReactAdapter({ fetchOptions: { credentials: 'include' } }),
  }));
  const [step, setStep] = useState<Step>('send-verification');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const address = email.trim().toLowerCase();
  const entersCode = step === 'verify' || step === 'set-password';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      switch (step) {
        case 'send-verification': {
          const result = await auth.$fetch('/email-otp/send-verification-otp', { method: 'POST', body: { email: address, type: 'email-verification' } });
          if (result.error) throw new Error(result.error.message ?? 'Could not request a verification code.');
          setStep('verify');
          break;
        }
        case 'verify': {
          const result = await auth.$fetch('/email-otp/verify-email', { method: 'POST', body: { email: address, otp: code } });
          if (result.error) throw new Error(result.error.message ?? 'Could not verify the email.');
          setCode('');
          setStep('send-password');
          break;
        }
        case 'send-password': {
          const result = await auth.$fetch('/forget-password/email-otp', { method: 'POST', body: { email: address } });
          if (result.error) throw new Error(result.error.message ?? 'Could not request a password setup code.');
          setStep('set-password');
          break;
        }
        case 'set-password': {
          const result = await auth.$fetch('/email-otp/reset-password', { method: 'POST', body: { email: address, otp: code, password } });
          if (result.error) throw new Error(result.error.message ?? 'Could not save the password.');
          setCode('');
          setPassword('');
          setMessage('Your email is verified and your password is set. You can close this page.');
          setStep('done');
          break;
        }
        case 'done':
          break;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }

  function requestFreshCode() {
    setCode('');
    setPassword('');
    setError('');
    setStep(step === 'verify' ? 'send-verification' : 'send-password');
  }

  return <main className="grid min-h-screen place-items-center bg-[#0B0F17] p-5 text-white">
    <section className="w-full max-w-lg rounded-3xl border border-slate-700 bg-[#101828] p-7 sm:p-10">
      <h1 className="font-display text-3xl font-bold">Novera reviewer setup</h1>
      <p className="mt-3 text-slate-300">Verify your production email and set your password.</p>
      {step === 'done' ? <p role="status" className="mt-6 text-[#C8F75A]">{message}</p>
        : <form onSubmit={submit} className="mt-7 space-y-5">
          {step === 'send-verification'
            ? <label className="block text-sm font-medium">Email address
                <input className={inputClass} type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
              </label>
            : <p className="break-all text-sm text-slate-300">{address}</p>}
          {entersCode && <label className="block text-sm font-medium">
            {step === 'verify' ? 'Verification code from Neon' : 'Password setup code from Neon'}
            <input className={inputClass} inputMode="numeric" pattern="[0-9]{6}" maxLength={6}
              autoComplete="one-time-code" value={code} onChange={e => setCode(e.target.value)} required />
          </label>}
          {step === 'set-password' && <label className="block text-sm font-medium">New password (at least 12 characters)
            <input className={inputClass} type="password" minLength={12} maxLength={128} autoComplete="new-password"
              value={password} onChange={e => setPassword(e.target.value)} required />
          </label>}
          {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
          <button className={buttonClass} type="submit" disabled={busy}>{busy ? 'Please wait…' : labels[step]}</button>
          {entersCode && <button type="button" disabled={busy} className="text-sm underline" onClick={requestFreshCode}>
            Request a new code
          </button>}
        </form>}
    </section>
  </main>;
}
