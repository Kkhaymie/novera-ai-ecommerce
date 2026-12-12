import React, { useMemo, useState } from 'react';
import { SourcingOperations } from '../components/SourcingWorkspace';
import { BuyingApprovalQueue } from '../components/BuyingApprovalQueue';
import { VerificationQueue } from '../components/VerificationQueue';
import {
  Activity, AlertTriangle, ArrowUpRight, BadgeCheck, Building2, ClipboardList,
  FileCheck2, FileSearch, LayoutDashboard, Package, Search, Settings2,
  ShieldCheck, Store, Users, Wallet
} from 'lucide-react';

type Section = 'overview' | 'merchants' | 'verification' | 'catalogue' | 'procurement' | 'audit';

const nav: { id: Section; label: string; icon: React.ElementType; count?: string }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'merchants', label: 'Merchant applications', icon: Store },
  { id: 'verification', label: 'Verification queue', icon: ShieldCheck },
  { id: 'catalogue', label: 'Product catalogue', icon: Package },
  { id: 'procurement', label: 'Procurement & RFQs', icon: ClipboardList },
  { id: 'audit', label: 'Audit trail', icon: Activity },
];

const sectionCopy: Record<Section, { eyebrow: string; title: string; description: string }> = {
  overview: { eyebrow: 'OPERATIONS OVERVIEW', title: 'Good operations start with visibility.', description: 'A single place to review merchant onboarding, evidence checks, product listings and business procurement activity.' },
  merchants: { eyebrow: 'MERCHANT MANAGEMENT', title: 'Merchant applications', description: 'Review verified buyer organisations and approve buying access.' },
  verification: { eyebrow: 'TRUST & SAFETY', title: 'Verification queue', description: 'Review organisation requests and record a decision that the owner can see.' },
  catalogue: { eyebrow: 'CATALOGUE GOVERNANCE', title: 'Product catalogue', description: 'Review supplier listings, product details, availability claims and supporting evidence.' },
  procurement: { eyebrow: 'BUSINESS PROCUREMENT', title: 'Procurement & RFQs', description: 'Invite verified suppliers to respond to submitted RFQs.' },
  audit: { eyebrow: 'ACCOUNTABILITY', title: 'Audit trail', description: 'A chronological record of operational actions, decisions and changes.' },
};

function Metric({ label, value, note, icon: Icon }: { label: string; value: string; note: string; icon: React.ElementType }) {
  return <div className="rounded-2xl border border-white/10 bg-[#101828] p-5">
    <div className="flex items-center justify-between gap-3"><p className="text-xs font-semibold text-[#94A3B8]">{label}</p><Icon className="h-4 w-4 text-[#C8F75A]" /></div>
    <p className="mt-4 text-3xl font-extrabold tracking-tight text-white">{value}</p>
    <p className="mt-2 text-xs text-[#64748B]">{note}</p>
  </div>;
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-[#475569] bg-[#0B1220]/70 px-6 py-10 text-center">
    <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#087F5B]/40 bg-[#087F5B]/10 text-[#C8F75A]"><FileSearch className="h-6 w-6" /></div>
    <h3 className="mt-5 text-base font-bold text-white">{title}</h3>
    <p className="mt-2 max-w-lg text-sm leading-6 text-[#94A3B8]">{description}</p>
    <span className="mt-5 rounded-full border border-amber-300/25 bg-amber-300/10 px-3 py-1 text-[11px] font-semibold text-amber-200">Awaiting secure database connection</span>
  </div>;
}

export function OperationsConsolePage() {
  const [section, setSection] = useState<Section>(() => window.location.hash === '#verification' ? 'verification' : window.location.hash === '#merchants' ? 'merchants' : window.location.hash === '#procurement' ? 'procurement' : 'overview');
  const [query, setQuery] = useState('');
  const [period, setPeriod] = useState('30 days');
  const copy = sectionCopy[section];
  const filteredNav = useMemo(() => nav.filter(item => item.label.toLowerCase().includes(query.toLowerCase())), [query]);

  return <div className="min-h-screen bg-[#0B0F17] text-white">
    <div className="border-b border-[#1E293B] bg-[#101828]">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#087F5B]/20 text-[#C8F75A]"><LayoutDashboard className="h-5 w-5" /></div><div><p className="text-sm font-extrabold tracking-wide">NOVERA <span className="text-[#C8F75A]">OPERATIONS</span></p><p className="text-[11px] text-[#94A3B8]">Business control centre · Preview environment</p></div></div>
        <div className="flex flex-wrap items-center gap-2"><span className="rounded-full border border-amber-300/25 bg-amber-300/10 px-3 py-1.5 text-[11px] font-semibold text-amber-200">Novera Preview</span><a href="/business" className="rounded-xl border border-[#475569] px-4 py-2 text-xs font-semibold text-[#CBD5E1] hover:border-[#C8F75A] hover:text-white">Back to Novera Business <ArrowUpRight className="ml-1 inline h-3.5 w-3.5" /></a></div>
      </div>
    </div>

    <div className="mx-auto grid max-w-[1500px] lg:grid-cols-[260px_1fr]">
      <aside className="border-b border-[#1E293B] bg-[#0D1522] p-4 lg:min-h-[calc(100vh-73px)] lg:border-b-0 lg:border-r lg:p-5">
        <div className="mb-4 flex items-center gap-2 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-[#64748B]"><Settings2 className="h-3.5 w-3.5" /> Workspace</div>
        <div className="mb-3 relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Find a section" className="w-full rounded-xl border border-[#334155] bg-[#101828] py-2.5 pl-9 pr-3 text-xs text-white outline-none focus:border-[#087F5B]" /></div>
        <nav className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">
          {filteredNav.map(item => <button key={item.id} onClick={() => setSection(item.id)} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-left text-xs font-semibold transition ${section === item.id ? 'bg-[#087F5B]/20 text-[#C8F75A] ring-1 ring-inset ring-[#087F5B]/40' : 'text-[#94A3B8] hover:bg-white/5 hover:text-white'}`}><item.icon className="h-4 w-4 shrink-0" />{item.label}</button>)}
        </nav>
        <div className="mt-7 rounded-xl border border-[#334155] bg-[#101828] p-4"><div className="flex items-center gap-2 text-xs font-bold text-white"><ShieldCheck className="h-4 w-4 text-[#C8F75A]" /> Access control</div><p className="mt-2 text-[11px] leading-5 text-[#94A3B8]">Verification and buying approval require a signed-in reviewer account.</p></div>
      </aside>

      <main className="min-w-0 p-4 sm:p-6 lg:p-9">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#C8F75A]">{copy.eyebrow}</p><h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">{copy.title}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#94A3B8]">{copy.description}</p></div>
          {section === 'overview' && <select value={period} onChange={e => setPeriod(e.target.value)} className="rounded-xl border border-[#334155] bg-[#101828] px-3 py-2.5 text-xs text-white outline-none"><option>7 days</option><option>30 days</option><option>90 days</option></select>}
        </div>

        {section === 'overview' ? <>
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-300/20 bg-amber-300/5 p-4"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-200" /><div><p className="text-sm font-bold text-amber-100">Verification queue available</p><p className="mt-1 text-xs leading-5 text-[#CBD5E1]">Open the verification queue to review business applications. Overview metrics are still placeholders.</p></div></div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Merchant applications" value="—" note="No live data source" icon={Store} />
            <Metric label="Pending verification" value="—" note="Open Verification queue to see requests" icon={FileCheck2} />
            <Metric label="Supplier listings" value="—" note="Catalogue not connected" icon={Package} />
            <Metric label="Open sourcing requests" value="—" note="RFQ service not connected" icon={ClipboardList} />
          </div>
          <div className="mt-7 grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
            <div className="rounded-2xl border border-white/10 bg-[#101828] p-5"><div className="mb-5 flex items-center justify-between"><div><h2 className="text-sm font-bold">Operational work queues</h2><p className="mt-1 text-xs text-[#64748B]">Live queue status will appear here after integration.</p></div><Activity className="h-5 w-5 text-[#C8F75A]" /></div><EmptyState title="Merchant verification" description="Open Verification queue to review requests awaiting a decision." /></div>
            <div className="rounded-2xl border border-white/10 bg-[#101828] p-5"><h2 className="text-sm font-bold">Control principles</h2><div className="mt-5 space-y-4">{[{icon:Users,title:'Role separation',text:'Merchants cannot approve their own verification.'},{icon:BadgeCheck,title:'Evidence before trust',text:'Verification badges require documented review.'},{icon:Activity,title:'Auditable decisions',text:'Approvals and changes retain actor and timestamp.'},{icon:Wallet,title:'Commercial transparency',text:'Quotes disclose currency, fees, delivery and exclusions.'}].map(({icon:Icon,title,text})=><div key={title} className="flex gap-3"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#087F5B]/15 text-[#C8F75A]"><Icon className="h-4 w-4" /></div><div><p className="text-xs font-bold">{title}</p><p className="mt-1 text-[11px] leading-5 text-[#94A3B8]">{text}</p></div></div>)}</div></div>
          </div>
        </> : section === 'verification' ? <VerificationQueue /> : section === 'merchants' ? <BuyingApprovalQueue /> : section === 'procurement' ? <SourcingOperations /> : <EmptyState title={`${copy.title} will appear here`} description="This section does not yet have a connected workflow." />}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#1E293B] pt-5 text-[11px] text-[#64748B]"><span>Novera Commerce · Operations prototype</span><span>Preview branch only · No production changes</span></div>
      </main>
    </div>
  </div>;
}
