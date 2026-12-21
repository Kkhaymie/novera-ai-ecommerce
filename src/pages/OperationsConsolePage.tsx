import { useState } from 'react';
import { SourcingOperations } from '../components/SourcingWorkspace';
import { BuyingApprovalQueue } from '../components/BuyingApprovalQueue';
import { BusinessInvitations } from '../components/BusinessInvitations';
import { PilotCatalogueReviewer } from '../components/PilotCatalogue';
import { VerificationQueue } from '../components/VerificationQueue';

const sections = [
  { id: 'verification', label: 'Verification queue', View: VerificationQueue },
  { id: 'merchants', label: 'Buying approvals', View: BuyingApprovalQueue },
  { id: 'invitations', label: 'Business invitations', View: BusinessInvitations },
  { id: 'catalogue', label: 'Pilot catalogue', View: PilotCatalogueReviewer },
  { id: 'procurement', label: 'Procurement & RFQs', View: SourcingOperations },
] as const;

export function OperationsConsolePage() {
  const [active, setActive] = useState(() =>
    sections.find(section => `#${section.id}` === window.location.hash) ?? sections[0],
  );
  const View = active.View;
  return <main className="mx-auto min-h-[75vh] max-w-6xl px-4 py-10 text-white sm:px-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-sm font-semibold text-[#C8F75A]">Novera Business</p>
        <h1 className="mt-2 font-display text-3xl font-bold">Reviewer workspace</h1>
      </div>
      <a className="text-sm text-[#C8F75A] underline" href="/auth">Manage sign-in</a>
    </div>
    <nav aria-label="Reviewer workspace" className="my-6 flex flex-wrap gap-2">
      {sections.map(section => <button key={section.id} type="button" aria-pressed={section.id === active.id}
        onClick={() => setActive(section)}
        className="rounded-xl border border-slate-600 px-4 py-2 text-sm aria-pressed:border-[#C8F75A] aria-pressed:text-[#C8F75A]">
        {section.label}
      </button>)}
    </nav>
    <h2 className="mb-4 text-xl font-semibold">{active.label}</h2>
    <View />
  </main>;
}
