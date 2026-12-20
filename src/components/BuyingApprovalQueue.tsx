import { useEffect, useState, type FormEvent } from 'react';
import { requestProcurement, type PendingBuyer } from '../lib/business-procurement';

const fieldClass = 'mt-2 block w-full rounded-lg border border-[#334155] bg-[#0B1220] px-3 py-2';

function ApprovalCard({ item, onApproved }: { item: PendingBuyer; onApproved: () => void }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const organisation = item.organization_snapshot;

  async function approve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reason.trim()) return;
    setBusy(true);
    setError('');
    try {
      await requestProcurement('queue', {
        action: 'approve', organizationId: item.organization_id, caseId: item.id, reason,
      });
      onApproved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not approve buying access.');
    } finally {
      setBusy(false);
    }
  }

  return <article className="rounded-2xl border border-[#334155] bg-[#101828] p-5">
    <h2 className="font-semibold">{organisation.name}</h2>
    {organisation.legal_name && <p className="mt-1 text-sm text-[#94A3B8]">{organisation.legal_name}</p>}
    <p className="mt-2 text-sm text-[#CBD5E1]">Merchant verification complete. Buying approval lets the owner submit RFQs in Preview.</p>
    <form onSubmit={approve} className="mt-4 space-y-3">
      <label className="block text-sm font-medium">Reason shown to the organisation owner
        <textarea rows={3} maxLength={1000} required value={reason} onChange={event => setReason(event.target.value)} className={fieldClass} />
      </label>
      {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
      <button type="submit" disabled={busy || !reason.trim()} className="rounded-lg bg-[#087F5B] px-4 py-2 text-sm font-semibold disabled:opacity-50">
        {busy ? 'Saving…' : 'Approve buying access'}
      </button>
    </form>
  </article>;
}

export function BuyingApprovalQueue() {
  const [items, setItems] = useState<PendingBuyer[]>([]);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void requestProcurement<{ cases: PendingBuyer[] }>('queue')
      .then(({ cases }) => { if (active) setItems(cases); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Could not load commercial applications.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);

  return <section className="space-y-4">
    <div className="flex flex-wrap items-center gap-4">
      <button type="button" onClick={() => setRevision(value => value + 1)} disabled={loading} className="rounded-lg border border-[#475569] px-4 py-2 text-sm font-semibold disabled:opacity-50">Refresh applications</button>
      <a className="text-sm text-[#C8F75A] hover:underline" href="/auth">Manage Novera sign-in</a>
    </div>
    {message && <p role="status" className="text-sm text-[#C8F75A]">{message}</p>}
    {loading ? <p className="text-sm text-[#94A3B8]">Loading commercial applications…</p>
      : error ? <p role="alert" className="text-sm text-rose-200">{error}</p>
      : items.length === 0 ? <p className="text-sm text-[#94A3B8]">No verified buyers are waiting for commercial approval.</p>
      : items.map(item => <ApprovalCard key={item.id} item={item} onApproved={() => {
        setItems(current => current.filter(entry => entry.id !== item.id));
        setMessage('Buying access approved.');
        setRevision(value => value + 1);
      }} />)}
  </section>;
}
