import React, { useState } from 'react';
import {
  Sparkles,
  Truck,
  RotateCcw,
  ShieldCheck,
  HelpCircle,
  Globe,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useCommerce } from '../context/CommerceContext';
import { NOVERA_MARKETS } from '../data/catalogue';

type InfoVariant = 'help' | 'shipping' | 'returns' | 'about' | 'contact' | 'privacy' | 'terms';

interface InfoPolicyPageProps {
  variant: InfoVariant;
}

const OFFICIAL_FAQS = [
  {
    question: 'How long does delivery take?',
    answer:
      'Delivery availability and timing depend on the destination country, delivery address, product, seller and fulfilment arrangements. The global country selector supports local-currency display; it does not confirm that every product can be shipped to every country. Confirm product eligibility, delivery cost and estimated arrival before placing a live order.',
  },
  {
    question: 'Can I track my order?',
    answer:
      'Order tracking will be available for eligible purchases once live order management and carrier integrations are enabled. This demonstration does not place orders or generate tracking numbers. Novera AI must only report tracking information returned by the connected system.',
  },
  {
    question: 'Can I cancel my order?',
    answer:
      'For live purchases, cancellation eligibility will depend on the seller, order status and dispatch stage. This demonstration does not create an order or initiate a cancellation.',
  },
  {
    question: 'Can I return my product?',
    answer:
      'For eligible live purchases, customers should contact Novera support within 7 calendar days of delivery to request a return. Items should generally be unused, in their original condition and packaging, and include relevant accessories. Eligibility remains subject to review. This demonstration does not create orders or process returns.',
  },
  {
    question: 'What should I do if my product arrives damaged?',
    answer:
      'For a future live purchase, contact Novera support as soon as possible. A case can then be reviewed, and you may be asked to provide photographs showing the product, the damage or defect, the packaging, and relevant labels or order information. This demonstration does not create orders or process claims.',
  },
  {
    question: 'When will I receive my refund?',
    answer:
      'Refunds for future live purchases will be handled after an eligible order or return has been reviewed and approved. Processing times will depend on the payment provider, original payment method and financial institution. No refunds can be initiated through this demonstration because no payment is collected.',
  },
  {
    question: 'What payment methods does Novera accept?',
    answer:
      'Live payment processing has not yet been activated. The current checkout is a demonstration preview only; it does not accept card or bank-transfer payments and does not collect payment details. Never share OTPs, PINs, CVVs, passwords, full card numbers, or banking login credentials with anyone.',
  },
  {
    question: 'Can I speak to a human?',
    answer:
      'Customers can ask Novera AI to route an unresolved request to human support. Response timing depends on the support team’s availability. Complex, disputed, or damaged-item cases should be reviewed by a human representative.',
  },
];

export function InfoPolicyPage({ variant }: InfoPolicyPageProps) {
  const { openAIWithPrompt } = useCommerce();
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      {/* Header */}
      <div className="border-b border-[#1E293B] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#087F5B] mb-1">
            Novera Ltd · Customer Support &amp; Policies
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
            {variant === 'shipping'
              ? 'Delivery Information'
              : variant === 'returns'
                ? 'Returns, Refunds & Cancellations'
                : variant === 'about'
                  ? 'About Novera Ltd'
                  : 'Help Centre & Support Knowledge Base'}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => openAIWithPrompt('I want to speak to customer support.')}
          className="py-2.5 px-4 rounded-xl bg-[#087F5B] hover:bg-[#099268] text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#C8F75A]" />
          <span>Ask Novera AI Support</span>
        </button>
      </div>

      {/* Company Overview & Markets Served */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-6">
        <div className="md:col-span-7 p-6 rounded-2xl bg-[#101828] border border-[#1E293B] space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#C8F75A]">
            <Globe className="w-4 h-4" />
            <span>Company Information</span>
          </div>
          <p className="text-sm text-[#CBD5E1] leading-relaxed">
            <strong className="text-white">Novera Ltd</strong> is a Nigerian online retail company building a global shopping experience for consumer electronics, home appliances, smartphones, laptops, accessories, audio products, wearables, fashion, groceries, and lifestyle products. The global country selector supports local-currency display, but product-level delivery availability must be confirmed separately for each destination.
          </p>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            USD is the catalogue reference currency. Product prices are displayed in the currency associated with the shopping country selected by the customer. Current conversions are indicative display values; no payment provider is connected and no transaction is processed in this demonstration.
          </p>
        </div>

        <div className="md:col-span-5 p-6 rounded-2xl bg-[#101828] border border-[#1E293B] space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-white">
            Country Selector &amp; Display Currencies
          </h2>
          <ul className="divide-y divide-[#1E293B] text-xs">
            {NOVERA_MARKETS.map((m) => (
              <li key={m.code} className="py-2 flex items-center justify-between">
                <span className="text-white font-medium">{m.name}</span>
                <span className="font-mono-tabular text-[#C8F75A]">
                  {m.currency} ({m.symbol})
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Delivery Guidelines */}
      <section className="p-6 sm:p-8 rounded-2xl bg-[#101828] border border-[#1E293B] space-y-5">
        <div className="flex items-center gap-2.5">
          <Truck className="w-5 h-5 text-[#087F5B]" />
          <h2 className="text-lg font-bold text-white">Delivery Availability &amp; Estimates</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-[#CBD5E1] leading-relaxed">
          <div className="p-4 rounded-xl bg-[#0B0F17] border border-[#1E293B] space-y-2">
            <h3 className="text-sm font-semibold text-white">Nigeria (NGN)</h3>
            <ul className="space-y-1.5 text-[#94A3B8]">
              <li>• Delivery availability depends on the seller, product and destination address.</li>
              <li>• Delivery cost and arrival estimates must be confirmed for each eligible order.</li>
              <li>• Checkout shipping figures are illustrative estimates, not courier quotations.</li>
            </ul>
          </div>

          <div className="p-4 rounded-xl bg-[#0B0F17] border border-[#1E293B] space-y-2">
            <h3 className="text-sm font-semibold text-white">
              Other International Destinations
            </h3>
            <ul className="space-y-1.5 text-[#94A3B8]">
              <li>• A country appearing in the selector does not guarantee that every product can be shipped there.</li>
              <li>• International delivery depends on seller dispatch location and confirmed courier coverage.</li>
              <li>• Customs, duties and destination restrictions may affect cost and delivery time.</li>
            </ul>
          </div>
        </div>

        <p className="text-xs text-[#94A3B8]">
          Note: No courier service, delivery price or arrival date is confirmed until fulfilment is verified for the specific product and address. Demo shipping figures are illustrative only.
        </p>
      </section>

      {/* Returns, Refunds, Damaged Items & Cancellations */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl bg-[#101828] border border-[#1E293B] space-y-3">
          <div className="flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-[#C8F75A]" />
            <h2 className="text-base font-bold text-white">Returns &amp; Refunds</h2>
          </div>
          <ul className="space-y-2 text-xs text-[#94A3B8] leading-relaxed">
            <li>
              • <strong className="text-white">Planned 7-Day Return Request Window:</strong> For eligible future live purchases, customers should contact Novera support within 7 calendar days of delivery. Final terms and eligibility will be displayed before live checkout is enabled.
            </li>
            <li>
              • <strong className="text-white">Return Condition:</strong> Items should generally be unused, in their original condition and packaging, and include relevant accessories.
            </li>
            <li>
              • <strong className="text-white">Review &amp; Refunds:</strong> For future live purchases, return eligibility will be reviewed before approval. Refund timing will depend on the payment provider and financial institution. No refund can be initiated through this demonstration.
            </li>
          </ul>
        </div>

        <div className="p-6 rounded-2xl bg-[#101828] border border-[#1E293B] space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#087F5B]" />
            <h2 className="text-base font-bold text-white">
              Damaged Items, Payments &amp; Security
            </h2>
          </div>
          <ul className="space-y-2 text-xs text-[#94A3B8] leading-relaxed">
            <li>
              • <strong className="text-white">Damaged or Defective Products:</strong> Contact support promptly. You may be asked to provide photographs of the product, defect, packaging, and order label for escalation.
            </li>
            <li>
              • <strong className="text-white">Order Cancellation:</strong> For future live purchases, cancellation eligibility will depend on the seller, order status and dispatch stage.
            </li>
            <li>
              • <strong className="text-white">Payment Security:</strong> Live payment processing is not enabled in this demonstration. No card or bank details are collected. Never share OTPs, PINs, CVVs, passwords, full card numbers, or bank login credentials.
            </li>
          </ul>
        </div>
      </section>

      {/* Frequently Asked Questions */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-[#C8F75A]" />
          <h2 className="font-display text-2xl font-bold text-white">
            Frequently Asked Questions
          </h2>
        </div>

        <div className="divide-y divide-[#1E293B] rounded-2xl bg-[#101828] border border-[#1E293B] overflow-hidden">
          {OFFICIAL_FAQS.map((faq, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div key={faq.question} className="p-5">
                <button
                  type="button"
                  onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 text-left text-sm font-semibold text-white"
                >
                  <span>{faq.question}</span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-[#94A3B8] shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#94A3B8] shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <p className="mt-3 text-xs text-[#CBD5E1] leading-relaxed">
                    {faq.answer}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
