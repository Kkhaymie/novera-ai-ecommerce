import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, Loader2, ShieldCheck, Store } from 'lucide-react';
import { getNeonBearerToken } from '../lib/neon-auth';
import { getData as getCountryData } from 'country-list';

type Organization = {
  id: string; name: string; legal_name?: string | null; organization_type: 'buyer'|'supplier'|'both';
  country_code: string; primary_operating_country_code: string; operating_regions: string[]; status: string; role: string; created_at: string;
};

const countries = getCountryData()
  .map(({ code, name }) => [code.toUpperCase(), name] as [string, string])
  .sort((a, b) => a[1].localeCompare(b[1]));

const countryNameForCode = (code: string) =>
  countries.find(([countryCode]) => countryCode === code)?.[1] ?? code;

const filterCountries = (query: string, selectedCode: string) => {
  const normalized = query.trim().toLowerCase();
  const matches = countries.filter(([code, name]) =>
    `${name} ${code}`.toLowerCase().includes(normalized)
  );
  const selected = countries.find(([code]) => code === selectedCode);
  return selected && !matches.some(([code]) => code === selectedCode)
    ? [selected, ...matches]
    : matches;
};

export function BusinessOnboardingPage({ navigate }: { navigate: (path: string) => void }) {
  const [organizations,setOrganizations] = useState<Organization[]>([]);
  const [businessName,setBusinessName] = useState('ANEMMA PHARMACY');
  const [legalName,setLegalName] = useState('ANEMMA PHARMACEUTICAL LTD');
  const [organizationType,setOrganizationType] = useState<'buyer'|'supplier'|'both'>('buyer');
  const [registrationCountryCode,setRegistrationCountryCode] = useState('NG');
  const [primaryOperatingCountryCode,setPrimaryOperatingCountryCode] = useState('NG');
  const [operatingCountryCodes,setOperatingCountryCodes] = useState<string[]>([]);
  const [registrationSearch,setRegistrationSearch] = useState('');
  const [primarySearch,setPrimarySearch] = useState('');
  const [marketsSearch,setMarketsSearch] = useState('');
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [success,setSuccess] = useState('');

  const load = async () => {
    setLoading(true); setError('');
    try {
      const token = await getNeonBearerToken();
      const response = await fetch('/api/business/organizations',{headers:{Authorization:`Bearer ${token}`}});
      const responseText = await response.text();
      let data: any;
      try { data = JSON.parse(responseText); }
      catch { throw new Error(`Business service returned a non-JSON response (HTTP ${response.status}). The Preview API deployment may still be updating.`); }
      if (response.status === 401) { navigate('/auth'); return; }
      if (!response.ok || !data.ok) throw new Error(data.error || 'Could not load your business organisations.');
      setOrganizations(data.organizations || []);
    } catch(e) { setError(e instanceof Error ? e.message : 'Could not load organisations.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setError(''); setSuccess('');
    try {
      const token = await getNeonBearerToken();
      const response = await fetch('/api/business/organizations',{
        method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},
        body:JSON.stringify({businessName,legalName,organizationType,registrationCountryCode,primaryOperatingCountryCode,operatingCountryCodes})
      });
      const responseText = await response.text();
      let data: any;
      try { data = JSON.parse(responseText); }
      catch { throw new Error(`Business service returned a non-JSON response (HTTP ${response.status}). The Preview API deployment may still be updating.`); }
      if (response.status === 401) { navigate('/auth'); return; }
      if (!response.ok || !data.ok) throw new Error(data.error || 'Business registration could not be completed.');
      setOrganizations(prev => [data.organization,...prev]);
      setBusinessName(''); setLegalName(''); setOperatingCountryCodes([]);
      setSuccess('Your business organisation has been created. You are recorded as its Owner.');
    } catch(e) { setError(e instanceof Error ? e.message : 'Business registration failed.'); }
    finally { setSaving(false); }
  };

  return <main className="min-h-[75vh] bg-[#0B0F17] px-4 py-12 text-white sm:py-16">
    <div className="mx-auto max-w-5xl">
      <div className="rounded-3xl border border-white/10 bg-[#101828] p-6 sm:p-10">
        <div className="flex items-center gap-3 text-[#C8F75A]"><Building2 className="h-6 w-6"/><span className="text-xs font-bold uppercase tracking-[.18em]">Novera Business</span></div>
        <h1 className="mt-4 text-3xl font-extrabold sm:text-4xl">Set up your business organisation</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-[#CBD5E1]">Your Novera login identifies you. Your organisation profile establishes the business you represent. The account creating an organisation becomes its Owner.</p>
        <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#087F5B]/40 bg-[#087F5B]/10 p-4 text-sm text-[#C8F75A]"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0"/>Organisation records are stored in the Novera Preview database and scoped to your authenticated account.</div>
        <form onSubmit={submit} className="mt-8 grid gap-5 sm:grid-cols-2">
          <label className="text-xs font-semibold text-[#CBD5E1]">Business / trading name *<input required minLength={2} maxLength={160} value={businessName} onChange={e=>setBusinessName(e.target.value)} className="mt-2 w-full rounded-xl border border-[#334155] bg-[#0B1220] px-4 py-3 text-sm text-white" placeholder="Your business name"/></label>
          <label className="text-xs font-semibold text-[#CBD5E1]">Registered legal name (optional)<input value={legalName} onChange={e=>setLegalName(e.target.value)} className="mt-2 w-full rounded-xl border border-[#334155] bg-[#0B1220] px-4 py-3 text-sm text-white" placeholder="Legal entity name"/></label>
          <label className="text-xs font-semibold text-[#CBD5E1]">How will you use Novera? *<select value={organizationType} onChange={e=>setOrganizationType(e.target.value as 'buyer'|'supplier'|'both')} className="mt-2 w-full rounded-xl border border-[#334155] bg-[#0B1220] px-4 py-3 text-sm text-white"><option value="buyer">Buyer – source products</option><option value="supplier">Supplier – list products</option><option value="both">Both buyer and supplier</option></select></label>
          <div className="text-xs font-semibold text-[#CBD5E1]">
            <label htmlFor="registration-country">Country of legal registration *</label>
            <input
              aria-label="Search all countries for legal registration"
              value={registrationSearch || countryNameForCode(registrationCountryCode)}
              onChange={e=>setRegistrationSearch(e.target.value)}
              onFocus={e=>{setRegistrationSearch('');e.currentTarget.select();}}
              onBlur={()=>setRegistrationSearch(countryNameForCode(registrationCountryCode))}
              className="mt-2 w-full rounded-xl border border-[#334155] bg-[#0B1220] px-4 py-2.5 text-sm text-white"
              placeholder="Search all countries…"
            />
            <select
              id="registration-country"
              required
              value={registrationCountryCode}
              onChange={e=>{setRegistrationCountryCode(e.target.value);setRegistrationSearch(countryNameForCode(e.target.value));}}
              className="mt-2 w-full rounded-xl border border-[#334155] bg-[#0B1220] px-4 py-3 text-sm text-white"
            >
              {filterCountries(registrationSearch, registrationCountryCode).map(([code,name])=><option key={code} value={code}>{name} ({code})</option>)}
            </select>
          </div>
          <div className="text-xs font-semibold text-[#CBD5E1]">
            <label htmlFor="primary-operating-country">Primary operating country *</label>
            <input
              aria-label="Search all countries for primary operating country"
              value={primarySearch || countryNameForCode(primaryOperatingCountryCode)}
              onChange={e=>setPrimarySearch(e.target.value)}
              onFocus={e=>{setPrimarySearch('');e.currentTarget.select();}}
              onBlur={()=>setPrimarySearch(countryNameForCode(primaryOperatingCountryCode))}
              className="mt-2 w-full rounded-xl border border-[#334155] bg-[#0B1220] px-4 py-2.5 text-sm text-white"
              placeholder="Search all countries…"
            />
            <select
              id="primary-operating-country"
              required
              value={primaryOperatingCountryCode}
              onChange={e=>{setPrimaryOperatingCountryCode(e.target.value);setPrimarySearch(countryNameForCode(e.target.value));setOperatingCountryCodes(current=>current.filter(code=>code!==e.target.value));}}
              className="mt-2 w-full rounded-xl border border-[#334155] bg-[#0B1220] px-4 py-3 text-sm text-white"
            >
              {filterCountries(primarySearch, primaryOperatingCountryCode).map(([code,name])=><option key={code} value={code}>{name} ({code})</option>)}
            </select>
          </div>
          <div className="text-xs font-semibold text-[#CBD5E1] sm:col-span-2">
            <label htmlFor="other-operating-markets">Other operating countries and markets</label>
            <input value={marketsSearch} onChange={e=>setMarketsSearch(e.target.value)} className="mt-2 w-full rounded-xl border border-[#334155] bg-[#0B1220] px-4 py-2.5 text-sm text-white" placeholder="Search countries to add…"/>
            <select id="other-operating-markets" multiple value={operatingCountryCodes} onChange={e=>setOperatingCountryCodes(Array.from(e.target.selectedOptions,option=>option.value))} className="mt-2 min-h-48 w-full rounded-xl border border-[#334155] bg-[#0B1220] px-3 py-3 text-sm text-white">
              {countries.filter(([code,name])=>code!==primaryOperatingCountryCode&&`${name} ${code}`.toLowerCase().includes(marketsSearch.toLowerCase())).map(([code,name])=><option key={code} value={code}>{name} ({code})</option>)}
            </select>
            <p className="mt-2 text-xs font-normal text-[#94A3B8]">Select multiple countries. Hold Ctrl (Windows) or Command (Mac) while clicking to select more than one.</p>
            {operatingCountryCodes.length>0&&<p className="mt-2 text-xs font-normal text-[#C8F75A]">Selected: {operatingCountryCodes.map(code=>countries.find(([countryCode])=>countryCode===code)?.[1]||code).join(', ')}</p>}
          </div>
          {error && <p role="alert" className="sm:col-span-2 rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-200">{error}</p>}
          {success && <p role="status" className="sm:col-span-2 rounded-xl border border-[#087F5B]/40 bg-[#087F5B]/10 p-3 text-sm text-[#C8F75A]">{success}</p>}
          <button disabled={saving} className="sm:col-span-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[#087F5B] px-5 py-4 text-sm font-bold text-white disabled:opacity-60">{saving?<Loader2 className="h-4 w-4 animate-spin"/>:<Store className="h-4 w-4"/>}{saving?'Creating organisation…':'Create business organisation'}</button>
        </form>
      </div>
      <section className="mt-8 rounded-3xl border border-white/10 bg-[#101828] p-6 sm:p-8">
        <div className="flex items-center gap-2"><Building2 className="h-5 w-5 text-[#C8F75A]"/><h2 className="text-xl font-bold">Your organisations</h2></div>
        {loading?<p className="mt-5 text-sm text-[#94A3B8]">Loading your organisations…</p>:organizations.length===0?<p className="mt-5 text-sm text-[#94A3B8]">No business organisations are linked to this account yet.</p>:<div className="mt-5 space-y-3">{organizations.map(org=><div key={org.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#334155] bg-[#0B1220] p-4"><div><p className="font-semibold">{org.name}</p><p className="mt-1 text-xs text-[#94A3B8]">Registered: {org.country_code} · Operates primarily in: {org.primary_operating_country_code} · {org.organization_type} · {org.status}</p></div><div className="text-right"><p className="text-xs font-semibold text-[#C8F75A]">{org.role}</p><p className="text-xs text-[#94A3B8]">{new Date(org.created_at).toLocaleDateString()}</p></div></div>)}</div>}
        <div className="mt-5 flex items-center gap-2 text-xs text-[#94A3B8]"><CheckCircle2 className="h-4 w-4 text-[#C8F75A]"/>Merchant verification and commercial permissions are separate approval steps.</div>
      </section>
    </div>
  </main>;
}
