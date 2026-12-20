import { BuyerQuotes } from './SourcingWorkspace';
import { useEffect, useState, type FormEvent } from 'react';
import { requestProcurement, type BuyerRequest, type BuyingApproval } from '../lib/business-procurement';

type Organisation = { id: string; name: string; primary_operating_country_code: string };
const input = 'mt-2 block w-full rounded-lg border border-[#334155] bg-[#0B1220] px-3 py-2';

function RfqForm({ organisation, countries, onSubmitted }: {
  organisation: Organisation; countries: [string, string][]; onSubmitted: (reference: string) => void;
}) {
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError('');
    try {
      const { reference } = await requestProcurement<{ reference: string }>('owner', {
        action: 'submit-rfq', requestId, organizationId: organisation.id,
        product: String(fields.get('product')), category: String(fields.get('category')),
        quantity: Number(fields.get('quantity')), destination: String(fields.get('destination')),
        requirements: String(fields.get('requirements')),
      });
      form.reset();
      setRequestId(crypto.randomUUID());
      onSubmitted(reference);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not submit your RFQ.');
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={submit} className="mt-5 rounded-xl border border-[#334155] bg-[#0B1220] p-4">
    <h3 className="font-semibold">Request a quotation</h3>
    <div className="mt-4 grid gap-4 sm:grid-cols-2">
      <label className="text-sm">Product<input className={input} required maxLength={160} name="product" /></label>
      <label className="text-sm">Category<input className={input} required maxLength={120} name="category" /></label>
      <label className="text-sm">Quantity (units)<input className={input} type="number" required min="1" max="1000000" step="1" name="quantity" /></label>
      <label className="text-sm">Delivery country
        <select className={input} required name="destination" defaultValue={organisation.primary_operating_country_code}>
          <option value="">Select a country</option>
          {countries.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select>
      </label>
      <label className="text-sm sm:col-span-2">Requirements<textarea className={input} name="requirements" required rows={3} maxLength={2000} /></label>
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-rose-200">{error}</p>}
    <button type="submit" disabled={busy} className="mt-4 rounded-lg bg-[#087F5B] px-4 py-2 text-sm font-semibold disabled:opacity-50">
      {busy ? 'Submitting…' : 'Submit RFQ'}
    </button>
  </form>;
}

export function BuyerRequests({ organisations, countries }: { organisations: Organisation[]; countries: [string, string][] }) {
  const [data, setData] = useState<{ approvals: BuyingApproval[]; requests: BuyerRequest[] } | null>(null);
  const [selected, setSelected] = useState('');
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void requestProcurement<{ approvals: BuyingApproval[]; requests: BuyerRequest[] }>('owner')
      .then(result => { if (active) setData(result); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Could not load your procurement workspace.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);

  const eligible = organisations.filter(org => data?.approvals.some(item => item.organization_id === org.id));
  const organisation = eligible.find(org => org.id === selected) ?? eligible[0];
  const approval = data?.approvals.find(item => item.organization_id === organisation?.id);

  return <section id="procurement" className="mt-8 rounded-3xl border border-white/10 bg-[#101828] p-6 sm:p-8">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-bold">Buyer procurement</h2>
      <button type="button" onClick={() => setRevision(value => value + 1)} disabled={loading} className="rounded-lg border border-[#475569] px-4 py-2 text-sm font-semibold disabled:opacity-50">Refresh buying access</button>
    </div>
    {submitted && <p role="status" className="mt-3 break-all text-sm text-[#C8F75A]">RFQ submitted. Reference {submitted}</p>}
    {loading ? <p className="mt-3 text-sm text-[#94A3B8]">Loading buying access…</p>
      : error ? <p role="alert" className="mt-3 text-sm text-rose-200">{error}</p>
      : !organisation ? <p className="mt-3 text-sm text-[#94A3B8]">Buying approval is required before you can submit an RFQ.</p>
      : <>
        {eligible.length > 1 && <label className="mt-4 block text-sm">Buying organisation
          <select className={input} value={organisation.id} onChange={event => setSelected(event.target.value)}>
            {eligible.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}
          </select>
        </label>}
        <p className="mt-3 text-sm font-semibold text-[#C8F75A]">{organisation.name} · Buying approved</p>
        {approval?.reason && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[#94A3B8]">{approval.reason}</p>}
        <RfqForm key={organisation.id} organisation={organisation} countries={countries} onSubmitted={reference => {
          setSubmitted(reference);
          setRevision(value => value + 1);
        }} />
      </>}
    {!!data?.requests.length && !error && <div className="mt-6">
      <h3 className="font-semibold">Your submitted RFQs</h3>
      <ul className="mt-3 space-y-2">
        {data.requests.map(item => <li key={item.id} className="rounded-lg border border-[#334155] p-3 text-sm">
          <p className="font-semibold">{item.product_name} · {Number(item.quantity).toLocaleString()} units</p>
          <p className="mt-1 break-all text-[#94A3B8]">{item.reference} · {item.destination_country} · {item.status}</p>
        </li>)}
      </ul>
      <BuyerQuotes />
    </div>}
  </section>;
}
