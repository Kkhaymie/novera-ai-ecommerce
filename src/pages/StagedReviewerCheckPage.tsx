import { useState, type FormEvent } from 'react';
import { getNeonAuth, getNeonBearerToken } from '../lib/neon-auth';

const inputClass = 'mt-2 w-full rounded-xl border border-slate-600 bg-[#0B0F17] px-4 py-3 text-white';

export function StagedReviewerCheckPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<number | null>(null);

  async function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const signedIn = await getNeonAuth().signIn.email({ email: email.trim(), password });
      if (signedIn.error) throw new Error(signedIn.error.message || 'Sign-in failed.');
      const token = await getNeonBearerToken();
      const response = await fetch('/api/business/verification?view=queue', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.ok !== true || !Array.isArray(result.cases)) {
        throw new Error(result?.error || 'Could not open the production verification queue.');
      }
      setPending(result.cases.length);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Try again in a moment.');
    } finally {
      setPassword('');
      setBusy(false);
    }
  }

  return <main className="grid min-h-screen place-items-center bg-[#0B0F17] p-5 text-white">
    <section className="w-full max-w-lg rounded-3xl border border-slate-700 bg-[#101828] p-7 sm:p-10">
      <h1 className="font-display text-3xl font-bold">Production reviewer check</h1>
      {pending === null ? <>
        <p className="mt-3 text-slate-300">Sign in with your production reviewer account to check access to the verification queue.</p>
        <form onSubmit={check} className="mt-7 space-y-5">
          <label className="block text-sm font-medium">Email address
            <input className={inputClass} type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required />
          </label>
          <label className="block text-sm font-medium">Password
            <input className={inputClass} type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required />
          </label>
          {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-[#087F5B] px-4 py-3 font-semibold disabled:opacity-60">
            {busy ? 'Checking access…' : 'Sign in and check access'}
          </button>
        </form>
      </> : <div role="status" className="mt-6 text-[#C8F75A]">
        <p>Production database connected. Reviewer access verified.</p>
        <p className="mt-2">{pending === 1 ? '1 pending verification request.' : `${pending} pending verification requests.`}</p>
      </div>}
    </section>
  </main>;
}
