import React, { useState } from 'react';
import { Activity, Bot, Box, CheckCircle2, Cpu, ExternalLink, Info, Layers, Shield } from 'lucide-react';
import { PARTNER_PROTOCOLS, UX_AUDIT_CHECKLIST } from '../data/toxicologyData';
import { ClayCard } from '../components/ui/ClayCard';
import { CrownIcon } from '../components/ui/CrownIcon';
import { ResearchStudio } from '../components/ResearchStudio';
import { BotReadyPanel } from '../components/partners/BotReadyPanel';

const PartnerGlyph: React.FC<{ glyph: (typeof PARTNER_PROTOCOLS)[number]['glyph'] }> = ({ glyph }) => {
  const cls = 'w-5 h-5 text-[#FF554A]';
  switch (glyph) {
    case 'crown':
      return <CrownIcon className="w-5 h-5" glow />;
    case 'solana':
      return <Layers className={cls} />;
    case 'vortex':
      return <Cpu className={cls} />;
    case 'cube':
      return <Box className={cls} />;
    case 'shield':
      return <Shield className={cls} />;
    default:
      return <Activity className={cls} />;
  }
};

export const PartnersPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'partners' | 'bot'>('partners');
  const [selectedDomain, setSelectedDomain] = useState<string>('ALL');

  const domains = ['ALL', ...Array.from(new Set(PARTNER_PROTOCOLS.map((p) => p.domain)))];
  const visiblePartners =
    selectedDomain === 'ALL'
      ? PARTNER_PROTOCOLS
      : PARTNER_PROTOCOLS.filter((p) => p.domain === selectedDomain);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-heading font-bold uppercase tracking-wider text-[#FF554A]">
            <CrownIcon className="w-4 h-4" />
            <span>Ecosystem &amp; Studio</span>
          </div>
          <h1 className="font-heading font-bold text-[28px] sm:text-[34px] text-white leading-tight">
            {activeTab === 'bot' ? 'X / Telegram Bot Layer' : 'Ecosystem & Case Studies'}
          </h1>
          <p className="text-sm sm:text-base text-[#A3A3A3]">
            {activeTab === 'bot'
              ? 'Command parser, <=280-char X & Telegram formatters, rate-limit guard, and POST /api/scan contract.'
              : 'Solana protocol case studies, live Gemini research assistant, and visual brief generator.'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Partners section tabs"
          className="inline-flex items-center gap-1.5 p-1 rounded-full bg-[#0E0E0E] border border-[#2A2A2A] self-start sm:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'partners'}
            onClick={() => setActiveTab('partners')}
            className={`min-h-[44px] px-4 rounded-full text-xs font-heading font-bold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A] ${
              activeTab === 'partners'
                ? 'bg-[#E10000] text-white'
                : 'text-[#A3A3A3] hover:text-white'
            }`}
          >
            Partners &amp; Studio
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'bot'}
            onClick={() => setActiveTab('bot')}
            className={`min-h-[44px] px-4 rounded-full text-xs font-heading font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A] ${
              activeTab === 'bot'
                ? 'bg-[#E10000] text-white'
                : 'text-[#A3A3A3] hover:text-white'
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            <span>Bot</span>
          </button>
        </div>
      </div>

      {activeTab === 'bot' ? (
        <BotReadyPanel />
      ) : (
        <>
          {/* Listing Disclaimer */}
          <div
            role="status"
            className="rounded-[16px] bg-[#161616] border border-[#2A2A2A] px-4 py-3 flex items-center gap-2.5 text-sm text-[#D4D4D4]"
          >
            <Info className="w-4 h-4 text-[#FF554A] shrink-0" />
            <span>Listing is not an endorsement or partnership.</span>
          </div>

          {/* Domain Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter partner domains">
        {domains.map((domain) => {
          const active = selectedDomain === domain;
          return (
            <button
              key={domain}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedDomain(domain)}
              className={`min-h-[44px] px-4 rounded-full text-xs font-heading font-bold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A] ${
                active
                  ? 'bg-[#E10000] text-white'
                  : 'bg-[#0E0E0E] border border-[#2A2A2A] text-[#A3A3A3] hover:text-white'
              }`}
            >
              {domain === 'ALL' ? 'All Protocols' : domain}
            </button>
          );
        })}
      </div>

      {/* Partner Protocol Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {visiblePartners.map((partner) => (
          <ClayCard key={partner.id} interactive className="p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="w-11 h-11 rounded-[14px] bg-[#161616] border border-[#2A2A2A] flex items-center justify-center">
                <PartnerGlyph glyph={partner.glyph} />
              </div>
              <span className="text-xs font-heading font-bold text-[#FF554A]">
                {partner.status}
              </span>
            </div>

            <div>
              <h2 className="font-heading font-bold text-lg text-white">{partner.name}</h2>
              <div className="flex items-center gap-2 text-xs text-[#A3A3A3] mt-0.5">
                <span className="font-mono-handle text-[#F2F2F2]">{partner.handle}</span>
                <span aria-hidden="true">·</span>
                <span>{partner.domain}</span>
              </div>
            </div>

            <p className="text-sm text-[#A3A3A3] leading-relaxed">{partner.summary}</p>
            <div className="pt-2 border-t border-[#2A2A2A] flex items-center justify-between gap-2">
              <p className="text-xs text-[#F2F2F2]">{partner.focus}</p>
              {partner.auditUrl && (
                <a
                  href={partner.auditUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 inline-flex items-center gap-1 text-xs font-heading font-bold text-[#FF554A] hover:text-white underline underline-offset-2"
                >
                  <span>View report</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </ClayCard>
        ))}
      </div>

      {/* Gemini Multi-Turn Research Studio & 1K/2K/4K Cover Generator */}
      <section aria-labelledby="studio-heading" className="space-y-4">
        <h2
          id="studio-heading"
          className="font-heading font-bold text-sm uppercase tracking-wider text-[#A3A3A3]"
        >
          AI Research Studio
        </h2>
        <ResearchStudio />
      </section>

      {/* Strict UX Pass/Fail Checklist */}
      <section aria-labelledby="checklist-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2
            id="checklist-heading"
            className="font-heading font-bold text-sm uppercase tracking-wider text-[#A3A3A3]"
          >
            UX &amp; Accessibility Verification Checklist
          </h2>
          <span className="text-xs font-heading font-bold text-[#FF554A] tabular-nums">
            7 / 7 PASS
          </span>
        </div>

        <ClayCard className="divide-y divide-[#2A2A2A]">
          {UX_AUDIT_CHECKLIST.map((item) => (
            <div key={item.id} className="p-4 sm:p-5 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h3 className="font-heading font-bold text-sm sm:text-base text-white">
                  {item.rule}
                </h3>
                <p className="text-xs sm:text-sm text-[#A3A3A3] leading-relaxed">{item.spec}</p>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-heading font-bold text-[#FF554A] shrink-0 pt-0.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>{item.status}</span>
              </div>
            </div>
          ))}
        </ClayCard>
      </section>
        </>
      )}
    </div>
  );
};
