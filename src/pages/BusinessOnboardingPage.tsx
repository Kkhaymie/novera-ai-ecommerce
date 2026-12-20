import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, Loader2, ShieldCheck, Store } from 'lucide-react';
import { SupplierInvitations } from '../components/SourcingWorkspace';
import { BuyerRequests } from '../components/BuyerRequests';
import { requestBusinessInvitations, type PendingBusinessInvitation } from '../lib/business-invitations';
import { getNeonBearerToken } from '../lib/neon-auth';
import { requestVerification, type VerificationCase } from '../lib/business-verification';
import { getData as getCountryData } from 'country-list';

type Organization = {
  id: string; name: string; legal_name?: string | null; organization_type: 'buyer'|'supplier'|'both';
  country_code: string; primary_operating_country_code: string; operating_regions: string[]; status: string; role: string; created_at: string;
};

const verificationLabels: Record<VerificationCase['status'], string> = {
  draft: 'Draft',
  submitted: 'Submitted for review',
  under_review: 'Under review',
  verified: 'Verified',
  rejected: 'Rejected',
  expired: 'Expired',
};

const countries = getCountryData()
  .map(({ code, name }) => [code.toUpperCase(), name] as [string, string])
  .sort((a, b) => a[1].localeCompare(b[1]));

const countryNameForCode = (code: string) =>
  countries.find(([countryCode]) => countryCode === code)?.[1] ?? code;

function CountryCombobox({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (code: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const selectedName = countryNameForCode(value);
  const filteredCountries = countries.filter(([code, name]) =>
    `${name} ${code}`.toLowerCase().includes((query ?? '').trim().toLowerCase())
  );

  const chooseCountry = (code: string) => {
    onChange(code);
    setQuery(null);
    setOpen(false);
  };

  return (
    <div
      className="relative text-xs font-semibold text-[#CBD5E1]"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
          setQuery(null);
        }
      }}
    >
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        required
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={`${id}-options`}
        value={query !== null ? query : selectedName}
        onFocus={event => {
          setQuery('');
          setOpen(true);
          event.currentTarget.select();
        }}
        onChange={event => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onKeyDown={event => {
          if (event.key === 'Escape') {
            setQuery(null);
            setOpen(false);
          } else if (event.key === 'Enter' && open && filteredCountries.length > 0) {
            event.preventDefault();
            chooseCountry(filteredCountries[0][0]);
          }
        }}
        className="mt-2 w-full rounded-xl border border-[#334155] bg-[#0B1220] px-4 py-3 text-sm text-white"
        placeholder="Search all countries…"
      />
      <p className="mt-1 text-[11px] font-normal text-[#94A3B8]">
        Selected: {selectedName} ({value})
      </p>
      {open && (
        <div
          id={`${id}-options`}
          role="listbox"
          aria-label={label}
          className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-[#475569] bg-[#101828] p-1 shadow-2xl"
        >
          {filteredCountries.length > 0 ? filteredCountries.map(([code, name]) => (
            <button
              key={code}
              type="button"
              role="option"
              aria-selected={code === value}
              onMouseDown={event => event.preventDefault()}
              onClick={() => chooseCountry(code)}
              className={`w-full rounded-lg px-3 py-2.5 text-left text-sm hover:bg-[#087F5B]/30 ${code === value ? 'bg-[#087F5B]/20 text-[#C8F75A]' : 'text-white'}`}
            >
              {name} ({code}) {code === value ? '✓' : ''}
            </button>
          )) : (
            <p className="px-3 py-3 text-sm font-normal text-[#94A3B8]">No matching country. Try another search.</p>
          )}
        </div>
      )}
    </div>
  );
}

export function BusinessOnboardingPage({ navigate }: { navigate: (path: string) => void }) {
  const [organizations,setOrganizations] = useState<Organization[]>([]);
  const [businessName,setBusinessName] = useState('');
  const [legalName,setLegalName] = useState('');
  const [organizationType,setOrganizationType] = useState<'buyer'|'supplier'|'both'>('buyer');
  const [registrationCountryCode,setRegistrationCountryCode] = useState('NG');
  const [primaryOperatingCountryCode,setPrimaryOperatingCountryCode] = useState('NG');
  const [operatingCountryCodes,setOperatingCountryCodes] = useState<string[]>([]);
  const [registrationSearch,setRegistrationSearch] = useState('Nigeria');
  const [primarySearch,setPrimarySearch] = useState('Nigeria');
  const [marketsSearch,setMarketsSearch] = useState('');
  const [loading,setLoading] = useState(true);
  const [invitation, setInvitation] = useState<PendingBusinessInvitation | null>(null);
  const [workspaceAvailable, setWorkspaceAvailable] = useState(false);
  const [pilotRole, setPilotRole] = useState<'buyer'|'supplier'|null>(null);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [success,setSuccess] = useState('');
  const [verificationCases, setVerificationCases] = useState<VerificationCase[]>([]);
  const [verificationLoading, setVerificationLoading] = useState(true);
  const [verificationError, setVerificationError] = useState('');
  const [submittingVerification, setSubmittingVerification] = useState<string | null>(null);

  const load = async () => {
    setLoading(true); setError(''); setInvitation(null); setWorkspaceAvailable(false);
    try {
      const token = await getNeonBearerToken();
      const response = await fetch('/api/business/organizations',{headers:{Authorization:`Bearer ${token}`}});
      const responseText = await response.text();
      let data: any;
      try { data = JSON.parse(responseText); }
      catch { throw new Error(`Business service returned a non-JSON response (HTTP ${response.status}). Please try again shortly.`); }
      if (response.status === 401) { navigate('/auth'); return; }
      if (!response.ok || !data.ok) throw new Error(data.error || 'Could not load your business organisations.');
      setOrganizations(data.organizations || []);
      if (data.invitation) {
        setInvitation(data.invitation);
        return;
      }
      setWorkspaceAvailable(true);
      setPilotRole(null);
      if (data.pilotRole === 'buyer' || data.pilotRole === 'supplier') {
        setPilotRole(data.pilotRole);
        setOrganizationType(data.pilotRole);
      }
    } catch(e) { setError(e instanceof Error ? e.message : 'Could not load organisations.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  async function acceptInvitation() {
    if (!invitation) return;
    setSaving(true);
    setError('');
    try {
      await requestBusinessInvitations({ action: 'accept', id: invitation.id });
      await load();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not accept the business invitation.');
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    if (loading || !organizations.some(org => org.role === 'owner')) return;
    let cancelled = false;
    setVerificationError('');
    setVerificationLoading(true);
    void requestVerification<{ cases: VerificationCase[] }>('owner')
      .then(({ cases }) => { if (!cancelled) setVerificationCases(cases); })
      .catch(e => { if (!cancelled) setVerificationError(e.message); })
      .finally(() => { if (!cancelled) setVerificationLoading(false); });
    return () => { cancelled = true; };
  }, [loading, organizations]);

  const submitVerification = async (organizationId: string) => {
    setVerificationError('');
    setSubmittingVerification(organizationId);
    try {
      const { verificationCase } = await requestVerification<{ verificationCase: VerificationCase }>(
        'owner', { action: 'submit', organizationId },
      );
      setVerificationCases(current => [
        verificationCase, ...current.filter(item => item.organization_id !== organizationId),
      ]);
    } catch (e) {
      setVerificationError(e instanceof Error ? e.message : 'Could not submit verification.');
    } finally {
      setSubmittingVerification(null);
    }
  };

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
      catch { throw new Error(`Business service returned a non-JSON response (HTTP ${response.status}). Please try again shortly.`); }
      if (response.status === 401) { navigate('/auth'); return; }
      if (!response.ok || !data.ok) throw new Error(data.error || 'Business registration could not be completed.');
      setOrganizations(prev => [data.organization,...prev]);
      setBusinessName(''); setLegalName(''); setOperatingCountryCodes([]);
      setSuccess('Your business organisation has been created. You are recorded as its Owner.');
    } catch(e) { setError(e instanceof Error ? e.message : 'Business registration failed.'); }
    finally { setSaving(false); }
  };

  const buyerOrganisations = organizations.filter(org => org.role === 'owner' && org.organization_type !== 'supplier');
  const supplierOrganisations = organizations.filter(org => org.role === 'owner' && org.organization_type !== 'buyer');
  const hasVerifiedSupplier = supplierOrganisations.some(org =>
    verificationCases.some(item => item.organization_id === org.id && item.status === 'verified'),
  );

  return <main className="min-h-[75vh] bg-[#0B0F17] px-4 py-12 text-white sm:py-16">
    <div className="mx-auto max-w-5xl">
      <div className="rounded-3xl border border-white/10 bg-[#101828] p-6 sm:p-10">
        <div className="flex items-center gap-3 text-[#C8F75A]"><Building2 className="h-6 w-6"/><span className="text-xs font-bold uppercase tracking-[.18em]">Novera Business</span></div>
        <h1 className="mt-4 text-3xl font-extrabold sm:text-4xl">Novera Business pilot</h1>
        <div className="mt-3 flex flex-wrap gap-4 text-sm text-[#C8F75A]">
          <a className="underline" href="/auth">Manage sign-in</a>
          <a className="underline" href="/business/operations#verification">Reviewer workspace</a>
        </div>
        {invitation ? <div className="mt-5 space-y-3">
          <h2 className="text-xl font-bold">Business invitation</h2>
          <p className="text-sm text-slate-300">You’ve been invited to join Novera Business as a {invitation.business_role}.</p>
          {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
          <button type="button" disabled={saving} onClick={() => void acceptInvitation()}
            className="rounded-lg bg-[#087F5B] px-4 py-2 text-sm font-semibold disabled:opacity-60">
            {saving ? 'Accepting invitation…' : 'Accept business invitation'}
          </button>
        </div> : !workspaceAvailable ? <p role={loading ? 'status' : 'alert'} className="mt-4 text-sm text-slate-300">
          {loading ? 'Checking business access…' : error}
        </p> : (!pilotRole || organizations.length === 0) && <>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-[#CBD5E1]">Your Novera login identifies you. Your organisation profile establishes the business you represent. The account creating an organisation becomes its Owner.</p>
        <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#087F5B]/40 bg-[#087F5B]/10 p-4 text-sm text-[#C8F75A]"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0"/>Organisation records are stored in the Novera database and scoped to your authenticated account.</div>
        <form onSubmit={submit} className="mt-8 grid gap-5 sm:grid-cols-2">
          <label className="text-xs font-semibold text-[#CBD5E1]">Business / trading name *<input required minLength={2} maxLength={160} value={businessName} onChange={e=>setBusinessName(e.target.value)} className="mt-2 w-full rounded-xl border border-[#334155] bg-[#0B1220] px-4 py-3 text-sm text-white" placeholder="Your business name"/></label>
          <label className="text-xs font-semibold text-[#CBD5E1]">Registered legal name (optional)<input value={legalName} onChange={e=>setLegalName(e.target.value)} className="mt-2 w-full rounded-xl border border-[#334155] bg-[#0B1220] px-4 py-3 text-sm text-white" placeholder="Legal entity name"/></label>
          <label className="text-xs font-semibold text-[#CBD5E1]">How will you use Novera? *<select disabled={pilotRole !== null} value={organizationType} onChange={e=>setOrganizationType(e.target.value as 'buyer'|'supplier'|'both')} className="mt-2 w-full rounded-xl border border-[#334155] bg-[#0B1220] px-4 py-3 text-sm text-white"><option value="buyer">Buyer – source products</option><option value="supplier">Supplier – list products</option><option value="both">Both buyer and supplier</option></select></label>
          <CountryCombobox
            id="registration-country"
            label="Country of legal registration *"
            value={registrationCountryCode}
            onChange={setRegistrationCountryCode}
          />
          <CountryCombobox
            id="primary-operating-country"
            label="Primary operating country *"
            value={primaryOperatingCountryCode}
            onChange={code => {
              setPrimaryOperatingCountryCode(code);
              setOperatingCountryCodes(current => current.filter(existing => existing !== code));
            }}
          />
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
          {success && !pilotRole && <p role="status" className="sm:col-span-2 rounded-xl border border-[#087F5B]/40 bg-[#087F5B]/10 p-3 text-sm text-[#C8F75A]">{success}</p>}
          <button disabled={saving} className="sm:col-span-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[#087F5B] px-5 py-4 text-sm font-bold text-white disabled:opacity-60">{saving?<Loader2 className="h-4 w-4 animate-spin"/>:<Store className="h-4 w-4"/>}{saving?'Creating organisation…':'Create business organisation'}</button>
        </form></>}
        {workspaceAvailable && pilotRole && success && <p role="status" className="mt-4 text-sm text-[#C8F75A]">{success}</p>}
      </div>
      {workspaceAvailable && <section className="mt-8 rounded-3xl border border-white/10 bg-[#101828] p-6 sm:p-8">
        <div className="flex items-center gap-2"><Building2 className="h-5 w-5 text-[#C8F75A]"/><h2 className="text-xl font-bold">Your organisations</h2></div>
        {loading ? <p className="mt-5 text-sm text-[#94A3B8]">Loading your organisations…</p>
          : organizations.length === 0 ? <p className="mt-5 text-sm text-[#94A3B8]">No business organisations are linked to this account yet.</p>
          : <div className="mt-5 space-y-3">
            {organizations.map(org => {
              const verification = verificationCases.find(item => item.organization_id === org.id);
              const canSubmit = org.status === 'pending' && (!verification || ['draft', 'rejected', 'expired'].includes(verification.status));
              return <div key={org.id} className="rounded-xl border border-[#334155] bg-[#0B1220] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">{org.name}</p>
                    <p className="mt-1 text-xs text-[#94A3B8]">Registered: {org.country_code} · Operates primarily in: {org.primary_operating_country_code} · {org.organization_type} · {org.status}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold text-[#C8F75A]">{org.role}</p>
                    <p className="text-xs text-[#94A3B8]">{new Date(org.created_at).toLocaleDateString()}</p>
                  </div>
                </div>
                {org.role === 'owner' && <div className="mt-4 border-t border-[#334155] pt-4">
                  <p className="text-sm text-[#CBD5E1]">Merchant verification · {verificationLoading ? 'Loading…' : verificationError && !verification ? 'Status unavailable' : verification ? verificationLabels[verification.status] : 'No request on file'}</p>
                  {verification?.reviewer_notes && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#94A3B8]">{verification.reviewer_notes}</p>}
                  {!verificationLoading && canSubmit && <button
                    type="button" disabled={submittingVerification !== null}
                    onClick={() => void submitVerification(org.id)}
                    className="mt-3 rounded-lg bg-[#087F5B] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                  >{submittingVerification === org.id ? 'Submitting…' : 'Submit for verification'}</button>}
                </div>}
              </div>;
            })}
          </div>}
        {verificationError && <p role="alert" className="mt-4 text-sm text-rose-200">{verificationError}</p>}
        <div className="mt-5 flex items-center gap-2 text-xs text-[#94A3B8]"><CheckCircle2 className="h-4 w-4 text-[#C8F75A]"/>Merchant verification and commercial permissions are separate approval steps.</div>
      </section>}
      {buyerOrganisations.length > 0 && <BuyerRequests organisations={buyerOrganisations} countries={countries} />}
      {supplierOrganisations.length > 0 && (hasVerifiedSupplier ? <SupplierInvitations /> :
        <section className="mt-8 rounded-3xl border border-white/10 bg-[#101828] p-6 sm:p-8">
          <h2 className="text-xl font-bold">Supplier RFQ invitations</h2>
          <p className="mt-3 text-sm text-[#94A3B8]">{verificationLoading
            ? 'Checking merchant verification…'
            : verificationError
              ? 'Merchant verification status is unavailable. Refresh the page to try again.'
              : 'RFQ invitations become available once a supplier organisation is verified.'}</p>
        </section>)}
    </div>
  </main>;
}
