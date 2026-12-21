import { useEffect, useState, type FormEvent } from 'react';
import {
  requestSourcing, type BuyerQuote, type Invitation, type SourcingRequest, type PurchaseOrderDraft, type PurchaseOrderSnapshot, type IssuedPurchaseOrder,
  type PurchaseOrderDelivery, type PurchaseOrderDeliveryAction,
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
            setNotice('Supplier invitation saved.');
            refresh();
          }} />)}
  </section>;
}

function QuoteForm({ item, onQuote }: { item: SupplierInvitation; onQuote: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [catalogueId, setCatalogueId] = useState('');
  const listing = item.catalogue_items?.find(candidate => candidate.id === catalogueId);
  const revising = item.quote_status === 'rejected';
  const canQuote = item.accepting_quotes && (!item.quote_status || revising);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      await requestSourcing('supplier', {
        action: 'quote', invitationId: item.id, priorQuoteId: item.latest_quote_id, catalogueId: listing?.id,
        currency: listing?.currency ?? String(fields.get('currency')),
        unitPrice: listing?.unit_price ?? String(fields.get('price')), delivery: String(fields.get('delivery')),
        leadTime: Number(fields.get('days')), note: String(fields.get('note')),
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
    {item.quote_status ? <>
      <p className="mt-3 text-sm text-[#C8F75A]">{
        item.quote_status === 'accepted' ? 'Quote accepted by the buyer'
          : item.quote_status === 'rejected' ? 'Quote declined by the buyer' : 'Quote submitted'
      }</p>
      {item.buyer_decision_reason && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#94A3B8]">{item.buyer_decision_reason}</p>}
    </> : !item.accepting_quotes && <p className="mt-3 text-sm text-[#94A3B8]">This RFQ is closed to new quotes.</p>}
    {item.quote_history.length > 0 && <details className="mt-4 rounded-lg border border-[#334155] p-3 text-sm">
      <summary className="cursor-pointer font-semibold">Quote history</summary>
      <ul className="mt-3 space-y-3">
        {item.quote_history.map(version => <li key={version.id}>
          <p>Version {version.revision_number} · {version.status === 'rejected' ? 'Declined' : version.status === 'accepted' ? 'Accepted' : 'Submitted'}</p>
          <p className="text-[#94A3B8]">{formatMoney(version.quote_currency, version.unit_price)} per unit · Product subtotal {formatMoney(version.quote_currency, version.subtotal)}{version.shipping_amount !== null && <>{' · Delivery '}{formatMoney(version.quote_currency, version.shipping_amount)}</>}</p>
          {version.buyer_decision_reason && <p className="whitespace-pre-wrap break-words text-[#94A3B8]">{version.buyer_decision_reason}</p>}
        </li>)}
      </ul>
    </details>}
    {canQuote && <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-3">
        {revising && <h4 className="font-semibold sm:col-span-3">Revise declined quote</h4>}
        {!!item.catalogue_items?.length && <label className="text-sm sm:col-span-3">Approved catalogue listing
          <select value={catalogueId} onChange={event => setCatalogueId(event.target.value)} className={inputClass}>
            <option value="">Enter a custom quote</option>
            {item.catalogue_items.map(candidate => <option key={candidate.id} value={candidate.id}>
              {candidate.sku} · {candidate.product_name} · {candidate.currency} {candidate.unit_price}
            </option>)}
          </select>
        </label>}
        {listing ? <p className="text-sm sm:col-span-2">Approved unit price: {formatMoney(listing.currency, listing.unit_price)} ({listing.currency})</p> : <>
        <label className="text-sm">Currency
          <select required name="currency" defaultValue={item.quote_history[0]?.quote_currency ?? ''} className={inputClass}>
            <option value="">Choose currency</option>
            {currencies.map(code => <option key={code} value={code}>{code}</option>)}
          </select>
        </label>
        <label className="text-sm">Unit price<input required name="price" inputMode="decimal" pattern="[0-9]+([.][0-9]{1,2})?" maxLength={9} className={inputClass} /></label>
        </>}
        <label className="text-sm">Delivery lead time (days)<input required name="days" type="number" min="0" max="3650" step="1" className={inputClass} /></label>
        <label className="text-sm">Delivery charge
          <input required name="delivery" inputMode="decimal" pattern="[0-9]+([.][0-9]{1,2})?" maxLength={9} className={inputClass} />
          <span className="mt-1 block text-xs text-[#94A3B8]">Enter 0 if delivery is included.</span>
        </label>
        <label className="text-sm sm:col-span-3">Notes to buyer (optional)
          <textarea rows={3} maxLength={1000} name="note" className={inputClass} />
        </label>
        {error && <p role="alert" className="text-sm text-rose-200 sm:col-span-3">{error}</p>}
        <button type="submit" disabled={busy} className={buttonClass + ' justify-self-start'}>{busy ? 'Submitting…' : revising ? 'Submit revised quote' : 'Submit quote'}</button>
      </form>}
  </article>;
}

function OrderDelivery({ order, view }: {
  order: PurchaseOrderDelivery & { id: string }; view: 'buyer' | 'supplier';
}) {
  const [saved, setSaved] = useState<PurchaseOrderDelivery | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const acknowledgedAt = order.acknowledged_at ?? saved?.acknowledged_at;
  const dispatchedAt = order.dispatched_at ?? saved?.dispatched_at;
  const receivedAt = order.received_at ?? saved?.received_at;

  async function update(action: PurchaseOrderDeliveryAction) {
    setBusy(true);
    setError('');
    try {
      setSaved(await requestSourcing<PurchaseOrderDelivery>(view, { action, orderId: order.id }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update delivery status.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="space-y-2">
    {acknowledgedAt
      ? <DeliveryStatus label="Acknowledged" at={acknowledgedAt} />
      : <p className="text-sm text-[#94A3B8]">Awaiting supplier acknowledgement</p>}
    {acknowledgedAt && (dispatchedAt
      ? <DeliveryStatus label="Dispatched" at={dispatchedAt} />
      : <p className="text-sm text-[#94A3B8]">Awaiting supplier dispatch</p>)}
    {dispatchedAt && (receivedAt
      ? <DeliveryStatus label="Received" at={receivedAt} />
      : <p className="text-sm text-[#94A3B8]">Awaiting buyer receipt confirmation</p>)}
    {view === 'supplier' && !acknowledgedAt && <button type="button" className={buttonClass} disabled={busy}
      onClick={() => void update('acknowledge-purchase-order')}>{busy ? 'Acknowledging…' : 'Acknowledge receipt'}</button>}
    {view === 'supplier' && acknowledgedAt && !dispatchedAt && <button type="button" className={buttonClass} disabled={busy}
      onClick={() => void update('dispatch-purchase-order')}>{busy ? 'Recording dispatch…' : 'Mark as dispatched'}</button>}
    {view === 'buyer' && dispatchedAt && !receivedAt && <button type="button" className={buttonClass} disabled={busy}
      onClick={() => void update('receive-purchase-order')}>{busy ? 'Confirming receipt…' : 'Confirm delivery received'}</button>}
    {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
  </div>;
}

function DeliveryStatus({ label, at }: { label: string; at: string }) {
  return <p role="status" className="text-sm font-semibold text-[#C8F75A]">{label} · {new Date(at).toLocaleString()}</p>;
}

function IssuedOrderCard({ order }: { order: IssuedPurchaseOrder }) {
  return <article className={cardClass + ' space-y-3'}>
    <h4 className="break-all font-semibold text-[#C8F75A]">{order.issued_reference}</h4>
    <p className="text-xs text-[#94A3B8]">Issued {new Date(order.issued_at).toLocaleDateString()}</p>
    <PurchaseOrderDetails order={order.snapshot} />
    <OrderDelivery order={order} view="supplier" />
  </article>;
}

export function SupplierInvitations() {
  const { data, loading, error, refresh } = useSourcing<{ invitations: SupplierInvitation[]; orders: IssuedPurchaseOrder[] }>('supplier');
  const [notice, setNotice] = useState('');
  return <section className="mt-8 space-y-5 rounded-3xl border border-white/10 bg-[#101828] p-6 sm:p-8">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-bold">Supplier workspace</h2>
      <button type="button" onClick={refresh} className={buttonClass} disabled={loading}>Refresh supplier workspace</button>
    </div>
    {notice && <p role="status" className="text-sm text-[#C8F75A]">{notice}</p>}
    {loading ? <p className="text-sm text-[#94A3B8]">Loading supplier workspace…</p>
      : error ? <p role="alert" className="text-sm text-rose-200">{error}</p>
      : <>
        <section className="space-y-3">
          <h3 className="font-semibold">Issued purchase orders</h3>
          {data?.orders.length ? data.orders.map(order => <IssuedOrderCard key={order.id} order={order} />)
            : <p className="text-sm text-[#94A3B8]">No issued purchase orders.</p>}
        </section>
        <section className="space-y-3 border-t border-[#334155] pt-4">
          <h3 className="font-semibold">Supplier RFQ invitations</h3>
          {data?.invitations.length ? data.invitations.map(item => <QuoteForm key={item.id} item={item} onQuote={() => {
              setNotice('Quote submitted.');
              refresh();
            }} />) : <p className="text-sm text-[#94A3B8]">No RFQ invitations for your verified supplier organisations.</p>}
        </section>
      </>}
  </section>;
}

type Decision = 'accepted' | 'rejected';

const formatMoney = (currency: string, value: string) =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(Number(value));

function PurchaseOrderDetails({ order }: { order: PurchaseOrderSnapshot }) {
  const money = (value: string) => formatMoney(order.currency, value);
  return <>
    <p className="text-sm text-[#CBD5E1]">{order.buyer_legal_name || order.buyer_name} · {order.supplier_name || 'Supplier'}</p>
    <p className="break-all text-xs text-[#94A3B8]">{order.rfq_reference} · Quote version {order.quote_version}</p>
    <ul className="space-y-1 text-sm text-[#CBD5E1]">
      {order.items.map((item, index) => <li key={index}>{item.product} · {Number(item.quantity).toLocaleString()} × {money(item.unit_price)}</li>)}
    </ul>
    <dl className="grid gap-3 text-sm sm:grid-cols-3">
      <div><dt className="text-[#94A3B8]">Product subtotal</dt><dd>{money(order.subtotal)}</dd></div>
      <div><dt className="text-[#94A3B8]">Delivery charge</dt><dd>{order.delivery_charge !== null ? money(order.delivery_charge) : 'See supplier note'}</dd></div>
      {order.other_fees && Number(order.other_fees) > 0 && <div><dt className="text-[#94A3B8]">Other fees</dt><dd>{money(order.other_fees)}</dd></div>}
      <div><dt className="text-[#94A3B8]">Total</dt><dd>{order.total !== null ? money(order.total) : 'Delivery not itemised'}</dd></div>
      <div><dt className="text-[#94A3B8]">Delivery country</dt><dd>{order.delivery_country}</dd></div>
      {order.lead_time_days !== null && <div><dt className="text-[#94A3B8]">Delivery lead time</dt><dd>{order.lead_time_days} days</dd></div>}
    </dl>
    {order.delivery_detail && <p className="text-sm text-[#CBD5E1]">{order.delivery_detail}</p>}
    {order.supplier_note && <p className="whitespace-pre-wrap break-words text-sm text-[#94A3B8]">{order.supplier_note}</p>}
  </>;
}

function DraftPurchaseOrder({ quote }: { quote: BuyerQuote }) {
  const [saved, setSaved] = useState<PurchaseOrderDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const order = saved ?? quote.purchase_order_draft;

  async function create() {
    setBusy(true);
    setError('');
    try {
      const { draft } = await requestSourcing<{ draft: PurchaseOrderDraft }>('buyer', { action: 'draft-purchase-order', quoteId: quote.id });
      setSaved(draft);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create the draft purchase order.');
    } finally {
      setBusy(false);
    }
  }

  async function transition(action: 'approve-purchase-order' | 'issue-purchase-order', orderId: string) {
    setBusy(true);
    setError('');
    try {
      const { order } = await requestSourcing<{ order: PurchaseOrderDraft }>('buyer', { action, orderId });
      setSaved(order);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the purchase order.');
    } finally {
      setBusy(false);
    }
  }

  if (!order) return <div className="mt-4">
    <button type="button" className={buttonClass} disabled={busy} onClick={() => void create()}>
      {busy ? 'Creating draft…' : 'Create draft purchase order'}
    </button>
    {error && <p role="alert" className="mt-2 text-sm text-rose-200">{error}</p>}
  </div>;

  const label = order.status === 'issued' ? 'Purchase order issued' : order.status === 'approved' ? 'Purchase order approved' : 'Draft purchase order';
  return <section className="mt-4 space-y-3 rounded-lg border border-[#334155] p-4">
    <div>
      <h5 role="status" className="font-semibold text-[#C8F75A]">{label}</h5>
      <p className="mt-1 break-all text-xs text-[#94A3B8]">{order.issued_reference ?? order.reference}</p>
    </div>
    <PurchaseOrderDetails order={order.snapshot} />
    {order.status === 'draft' && <button type="button" className={buttonClass} disabled={busy}
      onClick={() => void transition('approve-purchase-order', order.id)}> {busy ? 'Approving…' : 'Approve purchase order'} </button>}
    {order.status === 'approved' && <>
      <p className="text-xs text-[#94A3B8]">{order.snapshot.total !== null
        ? 'Issuing makes this purchase order visible in the supplier’s workspace.'
        : 'An itemised total is required before issuance.'}</p>
      <button type="button" className={buttonClass} disabled={busy || order.snapshot.total === null}
        onClick={() => void transition('issue-purchase-order', order.id)}>{busy ? 'Issuing…' : 'Issue to supplier'}</button>
    </>}
    {order.status === 'issued' && order.issued_at && <>
      <p className="text-xs text-[#94A3B8]">Issued {new Date(order.issued_at).toLocaleDateString()}.</p>
      <OrderDelivery order={order} view="buyer" />
    </>}
    {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
  </section>;
}

function BuyerQuoteCard({ quote, onDecided }: { quote: BuyerQuote; onDecided: (decision: Decision) => void }) {
  const [decision, setDecision] = useState<Decision | ''>('');
  const [note, setNote] = useState('');
  const [acknowledgesUnitemisedDelivery, setAcknowledgement] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const legacyDelivery = quote.shipping_amount === null;
  const needsAcknowledgement = decision === 'accepted' && legacyDelivery;
  const money = (value: string) => formatMoney(quote.quote_currency, value);

  async function record(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!decision || (needsAcknowledgement && !acknowledgesUnitemisedDelivery)) return;
    setBusy(true);
    setError('');
    try {
      await requestSourcing('buyer', { action: 'decide', quoteId: quote.id, decision, note, acknowledgesUnitemisedDelivery });
      onDecided(decision);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not record your quote decision.');
    } finally {
      setBusy(false);
    }
  }

  return <article className={cardClass}>
    <h4 className="font-semibold">{quote.supplier_name_snapshot || 'Supplier'} · {quote.quoted_product_name}</h4>
    <p className="mt-1 break-all text-xs text-[#94A3B8]">{quote.reference} · Quote version {quote.revision_number}</p>
    {quote.catalogue_snapshot && <details className="text-sm">
      <summary>Approved listing · {quote.catalogue_snapshot.sku}</summary>
      <p className="whitespace-pre-wrap break-words">{quote.catalogue_snapshot.specifications}</p>
      <p className="whitespace-pre-wrap break-words">{quote.catalogue_snapshot.delivery_terms}</p>
    </details>}
    <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
      <div><dt className="text-[#94A3B8]">Product subtotal</dt><dd>{money(quote.subtotal)} · {money(quote.unit_price)} × {Number(quote.quantity).toLocaleString()}</dd></div>
      <div><dt className="text-[#94A3B8]">Delivery charge</dt><dd>{legacyDelivery ? 'See supplier note' : money(quote.shipping_amount!)}</dd></div>
      {quote.other_fees && Number(quote.other_fees) > 0 && <div><dt className="text-[#94A3B8]">Other fees</dt><dd>{money(quote.other_fees)}</dd></div>}
      <div><dt className="text-[#94A3B8]">Quoted total</dt><dd>{quote.quoted_total ? money(quote.quoted_total) : 'Delivery not itemised'}</dd></div>
      <div><dt className="text-[#94A3B8]">Delivery lead time</dt><dd>{quote.lead_time_days} days</dd></div>
    </dl>
    {quote.supplier_note && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#94A3B8]">{quote.supplier_note}</p>}
    {quote.status === 'submitted' ? <form onSubmit={record} className="mt-4 space-y-3 border-t border-[#334155] pt-4">
      <label className="block text-sm">Quote decision
        <select className={inputClass} required value={decision} onChange={e => setDecision(e.target.value as Decision | '')}>
          <option value="">Select a decision</option>
          <option value="accepted" disabled={quote.rfq_has_accepted_quote}>Accept quote</option>
          <option value="rejected">Decline quote</option>
        </select>
      </label>
      {quote.rfq_has_accepted_quote && <p className="text-xs text-[#94A3B8]">This RFQ already has an accepted quote.</p>}
      {needsAcknowledgement && <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" required checked={acknowledgesUnitemisedDelivery} onChange={e => setAcknowledgement(e.target.checked)} />
        I reviewed the delivery details in the supplier note.
      </label>}
      <label className="block text-sm">Reason shown to the supplier (optional)
        <textarea className={inputClass} rows={2} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} />
      </label>
      {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
      <button type="submit" className={buttonClass} disabled={busy || !decision || (needsAcknowledgement && !acknowledgesUnitemisedDelivery)}>
        {busy ? 'Recording…' : 'Record decision'}
      </button>
    </form> : <div className="mt-4 border-t border-[#334155] pt-3">
      <p className="text-sm font-semibold text-[#C8F75A]">{quote.status === 'accepted' ? 'Quote accepted' : quote.status === 'rejected' ? 'Quote declined' : quote.status}</p>
      {quote.buyer_decision_at && <p className="mt-1 text-xs text-[#94A3B8]">{new Date(quote.buyer_decision_at).toLocaleDateString()}</p>}
      {quote.buyer_decision_reason && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[#94A3B8]">{quote.buyer_decision_reason}</p>}
      {quote.status === 'accepted' && <DraftPurchaseOrder quote={quote} />}
    </div>}
  </article>;
}

function QuoteComparisons({ quotes }: { quotes: BuyerQuote[] }) {
  const requests = new Map<string, Map<string, BuyerQuote>>();
  for (const quote of quotes) {
    const suppliers = requests.get(quote.reference) ?? new Map<string, BuyerQuote>();
    const previous = suppliers.get(quote.supplier_organization_id);
    if (!previous || quote.revision_number > previous.revision_number) {
      suppliers.set(quote.supplier_organization_id, quote);
    }
    requests.set(quote.reference, suppliers);
  }

  return [...requests].filter(([, suppliers]) => suppliers.size > 1).map(([reference, suppliers]) => (
    <section key={reference} className={cardClass + ' space-y-3'}>
      <h4 className="font-semibold">Compare supplier quotes</h4>
      <p className="break-all text-xs text-[#94A3B8]">{reference}</p>
      <p className="text-sm text-[#CBD5E1]">Latest version from each supplier. Compare currency and delivery terms before deciding.</p>
      <div className="overflow-x-auto" tabIndex={0} aria-label={`Quotes for ${reference}`}>
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Supplier quotations for {reference}</caption>
          <thead><tr className="border-b border-[#334155]">
            {['Supplier', 'Product', 'Currency', 'Unit price', 'Quantity', 'Delivery', 'Quoted total', 'Lead time', 'Status'].map(label =>
              <th key={label} scope="col" className="p-2">{label}</th>)}
          </tr></thead>
          <tbody>{[...suppliers.values()].map(quote => <tr key={quote.id} className="border-b border-[#334155]">
            <th scope="row" className="p-2">{quote.supplier_name_snapshot ?? 'Supplier'} <span className="whitespace-nowrap text-xs">v{quote.revision_number}</span></th>
            <td className="p-2">{quote.quoted_product_name}
              {quote.catalogue_snapshot && <details className="mt-1 text-xs">
                <summary>Approved listing · {quote.catalogue_snapshot.sku}</summary>
                <p className="break-words">{quote.catalogue_snapshot.specifications}</p>
                <p className="break-words">{quote.catalogue_snapshot.delivery_terms}</p>
                <p>Stock at quote: {quote.catalogue_snapshot.stock_quantity}</p>
                <p>Confirmed {new Date(quote.catalogue_snapshot.confirmed_at).toLocaleDateString()}</p>
              </details>}
            </td>
            <td className="p-2">{quote.quote_currency}</td>
            <td className="p-2">{formatMoney(quote.quote_currency, quote.unit_price)}</td>
            <td className="p-2">{Number(quote.quantity).toLocaleString()}</td>
            <td className="p-2">{quote.shipping_amount === null ? 'See supplier note' : formatMoney(quote.quote_currency, quote.shipping_amount)}</td>
            <td className="p-2">{quote.quoted_total === null ? 'Awaiting delivery cost' : formatMoney(quote.quote_currency, quote.quoted_total)}</td>
            <td className="p-2">{quote.lead_time_days === null ? 'Unspecified' : `${quote.lead_time_days} days`}</td>
            <td className="p-2 capitalize">{quote.status.replaceAll('_', ' ')}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </section>
  ));
}

export function BuyerQuotes() {
  const { data, loading, error, refresh } = useSourcing<{ quotes: BuyerQuote[] }>('buyer');
  const [notice, setNotice] = useState('');
  return <section className="mt-6 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="font-semibold">Supplier quotes</h3>
      <button type="button" className="text-sm text-[#C8F75A] hover:underline" onClick={refresh} disabled={loading}>Refresh quotes</button>
    </div>
    {notice && <p role="status" className="text-sm text-[#C8F75A]">{notice}</p>}
    {loading ? <p className="text-sm text-[#94A3B8]">Loading quotes…</p>
      : error ? <p role="alert" className="text-sm text-rose-200">{error}</p>
      : !data?.quotes.length ? <p className="text-sm text-[#94A3B8]">No supplier quotes received yet.</p>
      : <>
      <QuoteComparisons quotes={data.quotes} />
      {data.quotes.map(quote => <BuyerQuoteCard key={quote.id} quote={quote} onDecided={decision => {
          setNotice(decision === 'accepted' ? 'Quote accepted.' : 'Quote declined.');
          refresh();
        }} />)}
      </>}
  </section>;
}
