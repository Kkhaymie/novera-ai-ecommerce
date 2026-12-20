import { useEffect, useState, type FormEvent } from 'react';
import { requestBusinessInvitations, type BusinessInvitation, type BusinessInvitationRole } from '../lib/business-invitations';

const inputClass = 'mt-2 w-full rounded-lg border border-[#334155] bg-[#0B1220] px-3 py-2 text-white';
const buttonClass = 'rounded-lg bg-[#087F5B] px-4 py-2 text-sm font-semibold disabled:opacity-60';

export function BusinessInvitations() {
  const [invitations, setInvitations] = useState<BusinessInvitation[] | null>(null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<BusinessInvitationRole>('buyer');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void requestBusinessInvitations<{ invitations: BusinessInvitation[] }>(undefined, filter)
      .then(result => { if (active) setInvitations(result.invitations); })
      .catch(error => {
        if (active) {
          setInvitations(null);
          setError(error instanceof Error ? error.message : 'Could not load business invitations.');
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filter, revision]);

  async function save(action: { action: 'create'; email: string; role: BusinessInvitationRole } | { action: 'revoke'; id: string }) {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await requestBusinessInvitations(action);
      if (action.action === 'create') {
        setEmail('');
        setSearch('');
        setFilter('');
        setNotice('Invitation saved. Ask the recipient to sign in with the invited email to accept it.');
      } else {
        setNotice('Invitation revoked.');
      }
      setRevision(value => value + 1);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save the invitation change.');
    } finally {
      setSaving(false);
    }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save({ action: 'create', email, role });
  }

  return <section className="space-y-5 rounded-3xl border border-white/10 bg-[#101828] p-5 sm:p-7">
    {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
    {notice && <p role="status" className="text-sm text-[#C8F75A]">{notice}</p>}
    {loading && <p role="status" className="text-sm text-slate-300">Loading business invitations…</p>}
    {invitations && <>
      <form onSubmit={create} className="grid items-end gap-4 sm:grid-cols-[2fr_1fr_auto]">
        <label className="text-sm">Verified sign-in email
          <input className={inputClass} type="email" maxLength={254} required value={email}
            onChange={event => setEmail(event.target.value)} />
        </label>
        <label className="text-sm">Business role
          <select className={inputClass} value={role} onChange={event => setRole(event.target.value as BusinessInvitationRole)}>
            <option value="buyer">Buyer</option>
            <option value="supplier">Supplier</option>
          </select>
        </label>
        <button className={buttonClass} disabled={saving || loading}>Create invitation</button>
      </form>
      <form className="flex flex-wrap items-end gap-3 border-t border-[#334155] pt-5"
        onSubmit={event => { event.preventDefault(); setFilter(search.trim().toLowerCase()); setRevision(value => value + 1); }}>
        <label className="text-sm">Find an invitation by email
          <input className={inputClass} type="email" maxLength={254} value={search}
            onChange={event => setSearch(event.target.value)} />
        </label>
        <button className={buttonClass} disabled={loading || saving}>Search</button>
      </form>
      {invitations.length === 0 ? <p className="text-sm text-slate-300">No matching business invitations.</p> :
        <ul className="space-y-3">{invitations.map(invitation => <li key={invitation.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#334155] p-4">
          <div>
            <p className="break-all font-semibold">{invitation.email}</p>
            <p className="text-sm text-slate-300">
              {invitation.business_role === 'buyer' ? 'Buyer' : 'Supplier'} · {invitation.revoked_at ? 'Revoked' : invitation.accepted_at ? 'Accepted' : 'Awaiting acceptance'}
            </p>
          </div>
          {!invitation.revoked_at && <button type="button" disabled={saving || loading}
            className="rounded-lg border border-slate-600 px-3 py-2 text-sm disabled:opacity-60"
            onClick={() => {
              if (invitation.accepted_at && !window.confirm('Revoke business workspace access granted by this invitation?')) return;
              void save({ action: 'revoke', id: invitation.id });
            }}>Revoke invitation</button>}
        </li>)}</ul>}
    </>}
  </section>;
}
