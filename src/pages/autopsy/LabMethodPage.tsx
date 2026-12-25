import React from 'react';
import { ArrowLeft, FlaskConical, GitBranch, ShieldCheck } from 'lucide-react';

interface LabMethodPageProps {
  onNavigate: (path: string) => void;
}

export const LabMethodPage: React.FC<LabMethodPageProps> = ({ onNavigate }) => {
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to Avp100x Lab
      </button>

      <header className="space-y-2 border-b border-[#1E1E24] pb-6">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#FF554A]">
          Methodology & limits
        </p>
        <h1 className="font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
          How Avp100x Lab works
        </h1>
        <p className="text-sm leading-relaxed text-zinc-400">
          Every report separates deterministic code checks from narrative explanation so you can
          inspect raw evidence yourself.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="font-heading text-xl font-bold text-white">Three-stage pipeline</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            {
              title: '1. Hunter',
              desc: 'Validates the pasted input and collects raw data in parallel where independent (for tokens: Helius RPC calls and DexScreener v1 simultaneously).',
            },
            {
              title: '2. Skeptic',
              desc: 'Runs deterministic code checks, labels known pool/exchange accounts, separates Verified / Claimed / Unknown facts, and computes the risk level.',
            },
            {
              title: '3. Verdict',
              desc: 'Gemini explains the deterministic findings in plain English. Untrusted metadata is fenced as data only; it cannot alter risk levels or invent numbers.',
            },
          ].map((item) => (
            <div key={item.title} className="rounded-xl border border-[#22222A] bg-[#0D0D10] p-4">
              <h3 className="font-heading text-sm font-bold text-white">{item.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-heading text-xl font-bold text-white">Risk levels (no confidence scores)</h2>
        <div className="space-y-2.5 text-sm">
          {[
            {
              level: 'High',
              desc: 'Triggered by confirmed high-severity flags such as active mint authority, active freeze authority, Token-2022 permanent delegate, active transfer hook, transfer fee >= 5%, unlabeled top-10 concentration >= 60%, or indexed liquidity under $5,000.',
            },
            {
              level: 'Elevated',
              desc: 'Triggered by signals such as transfer fee under 5%, mutable fee/hook authority, pair age under 48 hours, liquidity under $50,000, or unlabeled top-10 concentration >= 30%.',
            },
            {
              level: 'No major flags found',
              desc: 'All required sources responded and triggered no high or elevated rules. This never means an asset is "safe" or a recommendation to buy or sell.',
            },
            {
              level: 'Incomplete',
              desc: 'One or more required sources failed or could not be checked (shown explicitly as "Could not check"), with no high-severity flag already confirmed.',
            },
          ].map((row) => (
            <div key={row.level} className="rounded-xl border border-[#22222A] bg-[#0D0D10] p-4">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-white">
                {row.level}
              </span>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">{row.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-[#E62B2B]/30 bg-[#0D0D10] p-5">
          <h3 className="flex items-center gap-2 font-heading text-sm font-bold text-white">
            <FlaskConical className="h-4 w-4 text-[#E62B2B]" aria-hidden="true" />
            Toxicology scope & limits
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Holder concentration labels match DexScreener pair addresses and verified public
            program/exchange wallets. Any account outside that set is marked unlabeled with the
            caveat that it may include pools, bridges, or exchanges.
          </p>
        </div>

        <div className="rounded-xl border border-[#E06C47]/30 bg-[#0D0D10] p-5">
          <h3 className="flex items-center gap-2 font-heading text-sm font-bold text-white">
            <GitBranch className="h-4 w-4 text-[#E06C47]" aria-hidden="true" />
            Agent Lab (Phase 2)
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Public GitHub repo autopsies are queued immediately after token lane verification. They
            will read files via the GitHub API only — never executing repository code.
          </p>
        </div>
      </section>

      <section className="rounded-xl border border-[#22222A] bg-[#0D0D10] p-5 text-xs leading-relaxed text-zinc-400">
        <h2 className="flex items-center gap-2 font-heading text-sm font-bold text-white">
          <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          Immutability, caching & storage
        </h2>
        <ul className="mt-2.5 list-disc space-y-1.5 pl-4">
          <li>Reports are cached server-side for 10 minutes and rate-limited per IP.</li>
          <li>
            Published reports are never silently edited. Updates are appended as dated corrections
            or linked re-scans.
          </li>
          <li>
            Because this project runs on AI Studio Starter Tier Firebase, signed-in verified users
            can persist immutable reports to public-read Firestore collections (no updates or
            deletes permitted).
          </li>
          <li className="font-semibold text-zinc-200">Research, not financial advice.</li>
        </ul>
      </section>
    </div>
  );
};
