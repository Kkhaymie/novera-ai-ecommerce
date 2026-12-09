import React, { useMemo, useState } from 'react';
import {
  ArrowRight, BadgeCheck, Building2, CheckCircle2, ClipboardList,
  FileSearch, Handshake, PackageSearch, ShieldCheck, Sparkles, Store,
  Truck, Users, Wallet, X
} from 'lucide-react';

type Mode = 'buyer' | 'supplier';
type SavedRecord = {
  id: string;
  type: Mode;
  createdAt: string;
  payload: Record<string, string>;
};

const STORAGE_KEY = 'novera-business-pilot-v1';

const inputClass = 'w-full rounded-xl border border-[#334155] bg-[#0B1220] px-4 py-3 text-sm text-white placeholder:text-[#64748B] outline-none transition focus:border-[#087F5B] focus:ring-2 focus:ring-[#087F5B]/20';
const labelClass = 'mb-2 block text-xs font-semibold uppercase tracking-wide text-[#CBD5E1]';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block min-w-0"><span className={labelClass}>{label}</span>{children}</label>;
}

function makeReference(prefix: string) {
  const suffix = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().slice(0, 8).toUpperCase()
    : Math.random().toString(36).slice(2, 10).toUpperCase();
  return `${prefix}-${new Date().getFullYear()}-${suffix}`;
}

export function BusinessPage() {
  const [mode, setMode] = useState<Mode>('buyer');
  const [submitted, setSubmitted] = useState<SavedRecord | null>(null);
  const [error, setError] = useState('');
  const [buyer, setBuyer] = useState({
    contactName: '', businessName: '', email: '', category: 'Electronics & computer accessories',
    products: '', quantity: '', destination: 'Nigeria', budget: '', neededBy: 'Within 30 days',
    requirements: ''
  });
  const [supplier, setSupplier] = useState({
    contactName: '', businessName: '', email: '', categories: 'Electronics & computer accessories',
    locations: 'Nigeria', catalogue: '', fulfilment: 'Supplier fulfils orders',
    monthlyCapacity: '', notes: ''
  });

  const savedRecords = useMemo(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) as SavedRecord[] : [];
    } catch { return []; }
  }, [submitted]);

  const saveLocally = (record: SavedRecord) => {
    try {
      const existing = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]') as SavedRecord[];
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify([record, ...existing].slice(0, 25)));
      setSubmitted(record);
      setError('');
    } catch {
      setError('This browser could not save the draft. Please check browser storage settings and try again.');
    }
  };

  const submitBuyer = (event: React.FormEvent) => {
    event.preventDefault();
    if (!buyer.contactName.trim() || !buyer.businessName.trim() || !buyer.email.trim() || !buyer.products.trim() || !buyer.quantity.trim()) {
      setError('Please complete your name, business, email, product requirements and quantity.');
      return;
    }
    saveLocally({
      id: makeReference('RFQ'), type: 'buyer', createdAt: new Date().toISOString(),
      payload: Object.fromEntries(Object.entries(buyer).map(([k, v]) => [k, String(v).trim()]))
    });
  };

  const submitSupplier = (event: React.FormEvent) => {
    event.preventDefault();
    if (!supplier.contactName.trim() || !supplier.businessName.trim() || !supplier.email.trim() || !supplier.catalogue.trim()) {
      setError('Please complete your name, business, email and product catalogue information.');
      return;
    }
    saveLocally({
      id: makeReference('SUP'), type: 'supplier', createdAt: new Date().toISOString(),
      payload: Object.fromEntries(Object.entries(supplier).map(([k, v]) => [k, String(v).trim()]))
    });
  };

  const reset = () => { setSubmitted(null); setError(''); };

  return (
    <div className="min-h-screen bg-[#0B0F17] text-white">
      <section className="relative overflow-hidden border-b border-[#1E293B] novera-hero-illumination">
        <div className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-[#087F5B]/20 blur-3xl" />
        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_.9fr]">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#C8F75A]/25 bg-[#C8F75A]/10 px-3 py-1.5 text-xs font-semibold tracking-wide text-[#C8F75A]">
                <Sparkles className="h-3.5 w-3.5" /> NOVERA BUSINESS · PILOT WORKSPACE
              </div>
              <h1 className="max-w-3xl font-display text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
                Source smarter. <span className="text-[#C8F75A]">Buy with confidence.</span>
              </h1>
              <p className="mt-6 max-w-2xl text-base leading-8 text-[#CBD5E1] sm:text-lg">
                A business purchasing workspace designed to help retailers describe what they need,
                compare supplier offers and make better-informed sourcing decisions.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <button onClick={() => { setMode('buyer'); reset(); document.getElementById('business-workspace')?.scrollIntoView({ behavior: 'smooth' }); }} className="novera-cta-glow inline-flex items-center gap-2 rounded-xl bg-[#087F5B] px-5 py-3.5 text-sm font-bold text-white hover:bg-[#099268]">
                  Create a sourcing request <ArrowRight className="h-4 w-4" />
                </button>
                <button onClick={() => { setMode('supplier'); reset(); document.getElementById('business-workspace')?.scrollIntoView({ behavior: 'smooth' }); }} className="inline-flex items-center gap-2 rounded-xl border border-[#475569] bg-[#101828]/70 px-5 py-3.5 text-sm font-semibold text-white hover:border-[#C8F75A]/60">
                  Join as a supplier <Handshake className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-4 text-xs text-[#94A3B8]">Pilot concept · Supplier responses and live transactions are not yet enabled.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                { icon: FileSearch, title: 'Structured requests', copy: 'Capture specifications, quantities and destination.' },
                { icon: ShieldCheck, title: 'Evidence-led trust', copy: 'Separate verified information from seller claims.' },
                { icon: Wallet, title: 'Cost clarity', copy: 'Compare price, terms and estimated delivery costs.' },
                { icon: PackageSearch, title: 'Supplier discovery', copy: 'Prepare requests for an approved supplier network.' },
              ].map(({ icon: Icon, title, copy }) => (
                <div key={title} className="novera-card-hover rounded-2xl border border-white/10 bg-[#101828]/80 p-4 backdrop-blur">
                  <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-[#087F5B]/20 text-[#C8F75A]"><Icon className="h-5 w-5" /></div>
                  <h3 className="text-sm font-bold text-white">{title}</h3>
                  <p className="mt-2 text-xs leading-5 text-[#94A3B8]">{copy}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[.72fr_1.28fr] lg:px-8 lg:py-16">
        <aside className="space-y-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.2em] text-[#C8F75A]">How it works</p>
            <h2 className="mt-3 font-display text-2xl font-bold">A clearer path from need to purchase.</h2>
          </div>
          {[
            { icon: ClipboardList, title: 'Describe the requirement', copy: 'Tell us what you need, how many units and where they must be delivered.' },
            { icon: Users, title: 'Compare supplier responses', copy: 'The planned workflow will organise price, stock, lead time, warranty and terms side by side.' },
            { icon: CheckCircle2, title: 'Make an informed decision', copy: 'Review evidence and total-cost assumptions before deciding whether to proceed.' },
          ].map(({ icon: Icon, title, copy }, index) => (
            <div className="flex gap-4" key={title}>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#087F5B]/40 bg-[#087F5B]/15 text-[#C8F75A]"><Icon className="h-5 w-5" /></div>
              <div><p className="text-xs font-semibold text-[#C8F75A]">STEP 0{index + 1}</p><h3 className="mt-1 text-sm font-bold">{title}</h3><p className="mt-1 text-sm leading-6 text-[#94A3B8]">{copy}</p></div>
            </div>
          ))}
          <div className="rounded-2xl border border-[#334155] bg-[#101828]/80 p-5">
            <div className="flex items-center gap-2 text-sm font-bold"><BadgeCheck className="h-4 w-4 text-[#C8F75A]" /> Trust is earned with evidence</div>
            <p className="mt-2 text-xs leading-5 text-[#94A3B8]">Supplier approval, product verification, stock confirmation and fulfilment performance will only be displayed when supported by recorded evidence.</p>
          </div>
        </aside>

        <div id="business-workspace" className="scroll-mt-24 rounded-3xl border border-[#334155] bg-[#101828] p-5 shadow-2xl sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.18em] text-[#C8F75A]">Early access workspace</p>
              <h2 className="mt-2 font-display text-2xl font-bold">Start with your business</h2>
              <p className="mt-2 text-sm text-[#94A3B8]">Choose how you would like to participate in the Novera pilot.</p>
            </div>
            <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-[11px] font-semibold text-amber-200">Preview · Not connected to suppliers</span>
          </div>

          <div className="mt-7 grid grid-cols-2 rounded-xl border border-[#334155] bg-[#0B1220] p-1">
            <button onClick={() => { setMode('buyer'); reset(); }} className={`rounded-lg px-3 py-3 text-sm font-semibold transition ${mode === 'buyer' ? 'bg-[#087F5B] text-white shadow' : 'text-[#94A3B8] hover:text-white'}`}><Building2 className="mr-2 inline h-4 w-4" /> I need to source</button>
            <button onClick={() => { setMode('supplier'); reset(); }} className={`rounded-lg px-3 py-3 text-sm font-semibold transition ${mode === 'supplier' ? 'bg-[#087F5B] text-white shadow' : 'text-[#94A3B8] hover:text-white'}`}><Store className="mr-2 inline h-4 w-4" /> I supply products</button>
          </div>

          {submitted ? (
            <div className="mt-7 rounded-2xl border border-[#087F5B]/50 bg-[#087F5B]/10 p-6">
              <div className="flex items-center gap-3"><CheckCircle2 className="h-7 w-7 text-[#C8F75A]" /><h3 className="text-lg font-bold">Draft saved in this browser</h3></div>
              <p className="mt-3 text-sm text-[#CBD5E1]">Reference: <strong className="font-mono text-[#C8F75A]">{submitted.id}</strong></p>
              <p className="mt-3 text-sm leading-6 text-[#94A3B8]">This is a local pilot draft only. It has not been sent to Novera, a supplier or a sales team. No quotation, supplier match or order has been created.</p>
              <button onClick={reset} className="mt-5 inline-flex items-center gap-2 rounded-lg border border-[#475569] px-4 py-2.5 text-sm font-semibold hover:border-[#C8F75A]">Create another draft <ArrowRight className="h-4 w-4" /></button>
            </div>
          ) : mode === 'buyer' ? (
            <form onSubmit={submitBuyer} className="mt-7 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Your name *"><input className={inputClass} value={buyer.contactName} onChange={e => setBuyer({ ...buyer, contactName: e.target.value })} placeholder="Contact person" autoComplete="name" /></Field>
                <Field label="Business name *"><input className={inputClass} value={buyer.businessName} onChange={e => setBuyer({ ...buyer, businessName: e.target.value })} placeholder="Registered or trading name" autoComplete="organization" /></Field>
                <Field label="Business email *"><input type="email" className={inputClass} value={buyer.email} onChange={e => setBuyer({ ...buyer, email: e.target.value })} placeholder="you@business.com" autoComplete="email" /></Field>
                <Field label="Product category"><select className={inputClass} value={buyer.category} onChange={e => setBuyer({ ...buyer, category: e.target.value })}><option>Electronics & computer accessories</option><option>FMCG & retail replenishment</option><option>Home appliances & household equipment</option><option>Other / not sure yet</option></select></Field>
              </div>
              <Field label="What products do you need? *"><textarea className={inputClass + ' min-h-24 resize-y'} value={buyer.products} onChange={e => setBuyer({ ...buyer, products: e.target.value })} placeholder="List products, brands, models or specifications you are looking for." /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Quantity / order size *"><input className={inputClass} value={buyer.quantity} onChange={e => setBuyer({ ...buyer, quantity: e.target.value })} placeholder="e.g. 20 units, mixed carton" /></Field>
                <Field label="Delivery destination"><input className={inputClass} value={buyer.destination} onChange={e => setBuyer({ ...buyer, destination: e.target.value })} placeholder="City, country" /></Field>
                <Field label="Indicative budget (optional)"><input className={inputClass} value={buyer.budget} onChange={e => setBuyer({ ...buyer, budget: e.target.value })} placeholder="Amount and currency" /></Field>
                <Field label="When do you need it?"><select className={inputClass} value={buyer.neededBy} onChange={e => setBuyer({ ...buyer, neededBy: e.target.value })}><option>As soon as possible</option><option>Within 7 days</option><option>Within 30 days</option><option>Planning / price discovery</option></select></Field>
              </div>
              <Field label="Additional requirements"><textarea className={inputClass + ' min-h-20 resize-y'} value={buyer.requirements} onChange={e => setBuyer({ ...buyer, requirements: e.target.value })} placeholder="Warranty, preferred brands, delivery terms, compliance or other details." /></Field>
              {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
              <button type="submit" className="novera-cta-glow inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#087F5B] px-5 py-4 text-sm font-bold text-white hover:bg-[#099268]">Save sourcing request draft <ArrowRight className="h-4 w-4" /></button>
              <p className="text-center text-[11px] leading-5 text-[#64748B]">Required fields are marked *. Your draft stays in this browser only. Do not include bank details or sensitive personal information.</p>
            </form>
          ) : (
            <form onSubmit={submitSupplier} className="mt-7 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Your name *"><input className={inputClass} value={supplier.contactName} onChange={e => setSupplier({ ...supplier, contactName: e.target.value })} placeholder="Contact person" autoComplete="name" /></Field>
                <Field label="Business name *"><input className={inputClass} value={supplier.businessName} onChange={e => setSupplier({ ...supplier, businessName: e.target.value })} placeholder="Registered or trading name" autoComplete="organization" /></Field>
                <Field label="Business email *"><input type="email" className={inputClass} value={supplier.email} onChange={e => setSupplier({ ...supplier, email: e.target.value })} placeholder="you@business.com" autoComplete="email" /></Field>
                <Field label="Product categories"><input className={inputClass} value={supplier.categories} onChange={e => setSupplier({ ...supplier, categories: e.target.value })} placeholder="Categories supplied" /></Field>
                <Field label="Markets / locations"><input className={inputClass} value={supplier.locations} onChange={e => setSupplier({ ...supplier, locations: e.target.value })} placeholder="Where you can supply" /></Field>
                <Field label="Fulfilment model"><select className={inputClass} value={supplier.fulfilment} onChange={e => setSupplier({ ...supplier, fulfilment: e.target.value })}><option>Supplier fulfils orders</option><option>Buyer collects</option><option>Third-party logistics</option><option>Open to discussion</option></select></Field>
              </div>
              <Field label="What products do you supply? *"><textarea className={inputClass + ' min-h-24 resize-y'} value={supplier.catalogue} onChange={e => setSupplier({ ...supplier, catalogue: e.target.value })} placeholder="Product types, brands, SKUs, wholesale quantities and any catalogue link." /></Field>
              <Field label="Indicative monthly supply capacity"><input className={inputClass} value={supplier.monthlyCapacity} onChange={e => setSupplier({ ...supplier, monthlyCapacity: e.target.value })} placeholder="Optional; include units or value and currency" /></Field>
              <Field label="Additional information"><textarea className={inputClass + ' min-h-20 resize-y'} value={supplier.notes} onChange={e => setSupplier({ ...supplier, notes: e.target.value })} placeholder="Trade terms, minimum order, warranty, delivery coverage or verification documents available." /></Field>
              {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
              <button type="submit" className="novera-cta-glow inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#087F5B] px-5 py-4 text-sm font-bold text-white hover:bg-[#099268]">Save supplier interest draft <ArrowRight className="h-4 w-4" /></button>
              <p className="text-center text-[11px] leading-5 text-[#64748B]">This is an early-access draft only. No supplier account is created and no verification has taken place.</p>
            </form>
          )}
        </div>
      </section>

      <section className="border-t border-[#1E293B] bg-[#101828]/70">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-10 sm:grid-cols-3 sm:px-6 lg:px-8">
          <div className="flex gap-3"><ShieldCheck className="h-5 w-5 shrink-0 text-[#C8F75A]" /><div><h3 className="text-sm font-bold">Trust with proof</h3><p className="mt-1 text-xs leading-5 text-[#94A3B8]">Verification badges will be tied to recorded checks, not paid placement.</p></div></div>
          <div className="flex gap-3"><Wallet className="h-5 w-5 shrink-0 text-[#C8F75A]" /><div><h3 className="text-sm font-bold">Transparent commercial terms</h3><p className="mt-1 text-xs leading-5 text-[#94A3B8]">Quotes should disclose price, currency, stock, lead time and exclusions.</p></div></div>
          <div className="flex gap-3"><Truck className="h-5 w-5 shrink-0 text-[#C8F75A]" /><div><h3 className="text-sm font-bold">Destination-aware fulfilment</h3><p className="mt-1 text-xs leading-5 text-[#94A3B8]">Delivery promises will be limited to supported routes and confirmed terms.</p></div></div>
        </div>
      </section>
    </div>
  );
}
