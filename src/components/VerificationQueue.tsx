import { useEffect, useState, type FormEvent } from 'react';
import { requestVerification, type ReviewQueueItem } from '../lib/business-verification';

type Decision = 'verified' | 'rejected';

function ReviewCard({ item, onDecided }: { item: ReviewQueueItem; onDecided: () => void }) {
  const [decision, setDecision] = useState<Decision | ''>('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const organisation = item.organization_snapshot;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!decision || !notes.trim()) return;
    setBusy(true);
    setError('');
    try {
      await requestVerification('queue', { action: 'decide', caseId: item.id, decision, notes });
      onDecided();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not record the decision.');
    } finally {
      setBusy(false);
    }
  }

  return <article className="rounded-2xl border border-[#334155] bg-[#101828] p-5">
    <h2 className="font-semibold">{organisation?.name ?? 'Organisation verification request'}</h2>
    {organisation?.legal_name && <p className="mt-1 text-sm text-[#CBD5E1]">{organisation.legal_name}</p>}
    {organisation && <p className="mt-1 text-sm text-[#94A3B8]">
      Registered in {organisation.country_code} · Operates primarily in {organisation.primary_operating_country_code} · {organisation.organization_type}
    </p>}
    {item.submitted_at && <p className="mt-1 text-xs text-[#94A3B8]">Submitted {new Date(item.submitted_at).toLocaleDateString()}</p>}
    <form onSubmit={submit} className="mt-4 grid gap-3">
      <p className="text-sm text-[#CBD5E1]">Review the business evidence through your approved channel before recording a decision.</p>
      <label className="text-sm font-medium">Decision
        <select required value={decision} onChange={e => setDecision(e.target.value as Decision | '')} className="ml-3 rounded-lg border border-[#334155] bg-[#0B1220] px-3 py-2">
          <option value="">Select decision</option>
          <option value="verified">Approve verification</option>
          <option value="rejected">Reject verification</option>
        </select>
      </label>
      <label className="text-sm font-medium">Reason shown to the organisation owner
        <textarea required maxLength={1000} rows={3} value={notes} onChange={e => setNotes(e.target.value)}
          className="mt-2 block w-full rounded-lg border border-[#334155] bg-[#0B1220] px-3 py-2" />
      </label>
      {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
      <button type="submit" disabled={busy || !decision || !notes.trim()} className="justify-self-start rounded-lg bg-[#087F5B] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
        {busy ? 'Recording…' : 'Record decision'}
      </button>
    </form>
  </article>;
}

export function VerificationQueue() {
  const [items, setItems] = useState<ReviewQueueItem[]>([]);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void requestVerification<{ cases: ReviewQueueItem[] }>('queue')
      .then(({ cases }) => { if (active) setItems(cases); })
      .catch(e => { if (active) { setItems([]); setError(e.message); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);

  return <section className="space-y-4">
    <div className="flex flex-wrap items-center gap-4">
      <button type="button" onClick={() => setRefresh(value => value + 1)} disabled={loading} className="rounded-lg border border-[#475569] px-4 py-2 text-sm font-semibold disabled:opacity-50">Refresh queue</button>
      <a className="text-sm text-[#C8F75A] hover:underline" href="/auth">Manage Novera sign-in</a>
    </div>
    {message && <p role="status" className="text-sm text-[#C8F75A]">{message}</p>}
    {loading ? <p className="text-sm text-[#94A3B8]">Loading verification requests…</p>
      : error ? <p role="alert" className="text-sm text-rose-200">{error}</p>
      : items.length === 0 ? <p className="text-sm text-[#94A3B8]">No requests are waiting for your review.</p>
      : items.map(item => <ReviewCard key={item.id} item={item} onDecided={() => {
        setItems(current => current.filter(entry => entry.id !== item.id));
        setMessage('Verification decision recorded.');
        setRefresh(value => value + 1);
      }} />)}
  </section>;
}
