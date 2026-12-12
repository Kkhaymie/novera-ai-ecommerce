import { useEffect, useState, type FormEvent } from 'react';
import {
  requestSourcing, type BuyerQuote, type Invitation, type SourcingRequest,
  type SupplierInvitation, type SupplierOption,
} from '../lib/business-sourcing';

const inputClass = 'mt-2 block w-full rounded-lg border border-[#334155] bg-[#0B1220] px-3 py-2';
const buttonClass = 'rounded-lg bg-[#087F5B] px-4 py-2 text-sm font-semibold disabled:opacity-50';
const cardClass = 'rounded-xl border border-[#334155] bg-[#0B1220] p-4';
const currencies = Intl.supportedValuesOf('currency');

function useSourcing<T>(view: 'operations' | 'supplier' | 'buyer') {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void requestSourcing<T>(view)
      .then(result => { if (active) setData(result); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Could not load sourcing.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [view, revision]);
  return { data, error, loading, refresh: () => setRevision(value => value + 1) };
}

function InviteForm({ request, suppliers, invites, onInvite }: {
  request: SourcingRequest; suppliers: SupplierOption[]; invites: Invitation[]; onInvite: () => void;
}) {
  const [supplier, setSupplier] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const available = suppliers.filter(s => s.organization_id !== request.buyer_organization_id &&
    !invites.some(i => i.request_id === request.id && i.supplier_organization_id === s.organization_id));

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await requestSourcing('operations', { action: 'invite', requestId: request.id, supplierId: supplier });
      setSupplier('');
      onInvite();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the invitation.');
    } finally {
      setBusy(false);
    }
  }
  return <article className={cardClass}>
    <h2 className="font-semibold">{request.product_name} · {Number(request.quantity).toLocaleString()} units</h2>
    <p className="mt-1 break-all text-sm text-[#94A3B8]">{request.reference} · Delivery country {request.destination_country}</p>
    {!available.length ? <p className="mt-3 text-sm text-[#94A3B8]">No eligible suppliers available to invite.</p> :
      <form className="mt-4 space-y-3" onSubmit={submit}>
        <label className="block text-sm">Verified supplier
          <select className={inputClass} value={supplier} onChange={e => setSupplier(e.target.value)} required>
            <option value="">Select a supplier</option>
            {available.map(item => <option key={item.organization_id} value={item.organization_id}>{item.name}</option>)}
          </select>
        </label>
        <button type="submit" disabled={busy || !supplier} className={buttonClass}>{busy ? 'Saving…' : 'Invite supplier'}</button>
      </form>}
    {error && <p role="alert" className="mt-3 text-sm text-rose-200">{error}</p>}
  </article>;
}

export function SourcingOperations() {
  const { data, loading, error, refresh } = useSourcing<{
    requests: SourcingRequest[]; suppliers: SupplierOption[]; invitations: Invitation[];
  }>('operations');
  const [notice, setNotice] = useState('');
  return <section className="space-y-4">
    <div className="flex flex-wrap items-center gap-4">
      <button type="button" onClick={refresh} className={buttonClass} disabled={loading}>Refresh sourcing</button>
      <a className="text-sm text-[#C8F75A] hover:underline" href="/auth">Manage Novera sign-in</a>
    </div>
    {notice && <p role="status" className="text-sm text-[#C8F75A]">{notice}</p>}
    {loading ? <p className="text-sm text-[#94A3B8]">Loading submitted RFQs…</p>
      : error ? <p role="alert" className="text-sm text-rose-200">{error}</p>
      : !data?.requests.length ? <p className="text-sm text-[#94A3B8]">No RFQs available for supplier invitations.</p>
      : data.requests.map(request => <InviteForm key={request.id} request={request}
          suppliers={data.suppliers} invites={data.invitations} onInvite={() => {
            setNotice('Supplier invitation saved in Preview.');
            refresh();
          }} />)}
  </section>;
}

function QuoteForm({ item, onQuote }: { item: SupplierInvitation; onQuote: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      await requestSourcing('supplier', {
        action: 'quote', invitationId: item.id, currency: String(fields.get('currency')),
        unitPrice: String(fields.get('price')), leadTime: Number(fields.get('days')), note: String(fields.get('note')),
      });
      onQuote();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not submit the quotation.');
    } finally {
      setBusy(false);
    }
  }

  return <article className={cardClass}>
    <h3 className="font-semibold">{item.product_name} · {Number(item.quantity).toLocaleString()} units</h3>
    <p className="mt-1 break-all text-sm text-[#94A3B8]">{item.reference} · {item.supplier_name} · Delivery country {item.destination_country}</p>
    <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#CBD5E1]">{item.requirements}</p>
    {item.quoted ? <p className="mt-3 text-sm text-[#C8F75A]">Quote submitted</p>
      : !item.accepting_quotes ? <p className="mt-3 text-sm text-[#94A3B8]">This RFQ is closed to new quotes.</p>
      : <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-3">
        <label className="text-sm">Currency
          <select required name="currency" defaultValue="" className={inputClass}>
            <option value="">Choose currency</option>
            {currencies.map(code => <option key={code} value={code}>{code}</option>)}
          </select>
        </label>
        <label className="text-sm">Unit price<input required name="price" inputMode="decimal" pattern="[0-9]+([.][0-9]{1,2})?" maxLength={9} className={inputClass} /></label>
        <label className="text-sm">Delivery lead time (days)<input required name="days" type="number" min="0" max="3650" step="1" className={inputClass} /></label>
        <label className="text-sm sm:col-span-3">Notes to buyer (optional)
          <textarea rows={3} maxLength={1000} name="note" className={inputClass} />
        </label>
        {error && <p role="alert" className="text-sm text-rose-200 sm:col-span-3">{error}</p>}
        <button type="submit" disabled={busy} className={buttonClass + ' justify-self-start'}>{busy ? 'Submitting…' : 'Submit quote'}</button>
      </form>}
  </article>;
}

export function SupplierInvitations() {
  const { data, loading, error, refresh } = useSourcing<{ invitations: SupplierInvitation[] }>('supplier');
  const [notice, setNotice] = useState('');
  return <section className="mt-8 space-y-4 rounded-3xl border border-white/10 bg-[#101828] p-6 sm:p-8">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-bold">Supplier RFQ invitations</h2>
      <button type="button" onClick={refresh} className={buttonClass} disabled={loading}>Refresh invitations</button>
    </div>
    {notice && <p role="status" className="text-sm text-[#C8F75A]">{notice}</p>}
    {loading ? <p className="text-sm text-[#94A3B8]">Loading invitations…</p>
      : error ? <p role="alert" className="text-sm text-rose-200">{error}</p>
      : !data?.invitations.length ? <p className="text-sm text-[#94A3B8]">No RFQ invitations for your verified supplier organisations.</p>
      : data.invitations.map(item => <QuoteForm key={item.id} item={item} onQuote={() => {
          setNotice('Quote submitted.');
          refresh();
        }} />)}
  </section>;
}

export function BuyerQuotes() {
  const { data, loading, error, refresh } = useSourcing<{ quotes: BuyerQuote[] }>('buyer');
  return <section className="mt-6 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="font-semibold">Supplier quotes</h3>
      <button type="button" className="text-sm text-[#C8F75A] hover:underline" onClick={refresh} disabled={loading}>Refresh quotes</button>
    </div>
    {loading ? <p className="text-sm text-[#94A3B8]">Loading quotes…</p>
      : error ? <p role="alert" className="text-sm text-rose-200">{error}</p>
      : !data?.quotes.length ? <p className="text-sm text-[#94A3B8]">No supplier quotes received yet.</p>
      : data.quotes.map(quote => <article key={quote.id} className={cardClass}>
          <h4 className="font-semibold">{quote.supplier_name_snapshot || 'Supplier'} · {quote.quoted_product_name}</h4>
          <p className="mt-1 break-all text-xs text-[#94A3B8]">{quote.reference}</p>
          <p className="mt-2 text-sm text-[#CBD5E1]">
            {quote.quote_currency} {quote.unit_price} per unit · {Number(quote.quantity).toLocaleString()} units · Subtotal {quote.quote_currency} {quote.subtotal} · Lead time {quote.lead_time_days} days
          </p>
          {quote.supplier_note && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#94A3B8]">{quote.supplier_note}</p>}
        </article>)}
  </section>;
}
