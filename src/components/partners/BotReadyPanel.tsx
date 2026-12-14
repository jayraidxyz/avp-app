import React, { useMemo, useState } from 'react';
import {
  Bot,
  Check,
  Code2,
  Copy,
  MessageSquareCode,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import { scanResultStore } from '../../lib/storage';
import { parseCommand } from '../../utils/botCommandParser';
import { formatReply } from '../../utils/botFormatter';
import {
  checkBotRateLimit,
  DEFAULT_RATE_GUARD_CONFIG,
  recordBotScan,
  resetBotRateLimits,
  validateBotTarget,
} from '../../utils/botRateGuard';
import { ClayCard } from '../ui/ClayCard';
import { VerdictFooter } from '../ui/VerdictFooter';

const SAMPLE_COMMANDS = [
  '@toxicology scan DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  '/scan 0x6982508145454Ce325dDbE47a25d4ec3d2311933',
  'scan $BONK',
  '@toxicology help',
];

const API_REQUEST_EXAMPLE = `{
  "input": "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  "chainHint": "solana",
  "requester": {
    "platform": "telegram",
    "userId": "tg_8841209",
    "messageId": "msg_9021"
  }
}`;

const API_RESPONSE_EXAMPLE = `{
  "id": "scan_1732645000000_ab12c",
  "input": "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  "chain": "solana",
  "scannedAt": "2026-11-26T18:00:00.000Z",
  "verdict": "SAFE_LOOKING",
  "score": 88,
  "stages": [
    {
      "name": "01 Identity",
      "status": "pass",
      "evidence": "Bonk (BONK) on solana · Age 1050d · No duplicate ticker matches",
      "source": "https://dexscreener.com/solana/...",
      "checkedAt": "2026-11-26T18:00:00.000Z"
    }
  ]
}`;

const API_ERROR_EXAMPLE = `// HTTP 400 Bad Request (validation failure)
{
  "error": "Malformed 0x EVM address (must be 42 characters).",
  "code": "INVALID_TARGET"
}

// HTTP 429 Too Many Requests (rate guard)
{
  "error": "Per-user cooldown active. Retry in 17s.",
  "code": "RATE_LIMITED",
  "retryAfterSeconds": 17
}`;

export const BotReadyPanel: React.FC = () => {
  const [commandInput, setCommandInput] = useState(
    '@toxicology scan DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  );
  const [simUserId, setSimUserId] = useState('user_demo_1');
  const [simTarget, setSimTarget] = useState('DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263');
  const [simOutput, setSimOutput] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const parsedResult = useMemo(() => parseCommand(commandInput), [commandInput]);
  const latestScan = useMemo(() => scanResultStore.list()[0] ?? null, []);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://toxicology.archive';

  const xPreview = useMemo(
    () => (latestScan ? formatReply(latestScan, 'x', origin) : null),
    [latestScan, origin],
  );
  const tgPreview = useMemo(
    () => (latestScan ? formatReply(latestScan, 'telegram', origin) : null),
    [latestScan, origin],
  );

  const copySnippet = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSimulateGuard = () => {
    const validation = validateBotTarget(simTarget);
    if (!validation.valid) {
      setSimOutput(`REJECTED (400 INVALID_TARGET): ${validation.reason}`);
      return;
    }
    const check = checkBotRateLimit(simUserId);
    if (!check.allowed) {
      setSimOutput(
        `BLOCKED (429 RATE_LIMITED): ${check.reason} (used ${check.scansUsedLastHour}/${check.maxScansPerHour} this hr)`,
      );
      return;
    }
    recordBotScan(simUserId);
    const updated = checkBotRateLimit(simUserId);
    setSimOutput(
      `ALLOWED (${validation.kind}) — Scan recorded for "${simUserId}". ${updated.scansUsedLastHour}/${updated.maxScansPerHour} used this hour; ${DEFAULT_RATE_GUARD_CONFIG.cooldownMs / 1000}s cooldown armed.`,
    );
  };

  return (
    <div className="space-y-6">
      {/* Honest Deployment Notice (zero fake bot activity) */}
      <ClayCard className="p-4 border-[#2A2A2A] flex items-start gap-3">
        <Bot className="w-5 h-5 text-[#FF554A] shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs sm:text-sm">
          <p className="font-heading font-bold text-white">
            Bot-Ready Modules (Local Simulator · No Active Bot Connection)
          </p>
          <p className="text-[#A3A3A3] leading-relaxed">
            This workspace includes the pure TypeScript command parser, platform reply formatters, rate-limit guard, and <code className="font-mono-handle text-white">POST /api/scan</code> contract so an X or Telegram worker can be wired cleanly without fabricating live bot traffic.
          </p>
        </div>
      </ClayCard>

      {/* 1. Command Parser Test Panel */}
      <ClayCard className="p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-[#FF554A]" />
          <h2 className="font-heading font-bold text-base text-white">
            1. Command Parser Test Panel (parseCommand)
          </h2>
        </div>

        <input
          type="text"
          value={commandInput}
          onChange={(e) => setCommandInput(e.target.value)}
          placeholder="Paste @toxicology scan <contract>, /scan <contract>, or scan $TICKER..."
          aria-label="Test bot command input"
          className="w-full min-h-[44px] rounded-full bg-[#050505] border border-[#2A2A2A] px-4 text-sm font-mono-handle text-white focus:outline-none focus:ring-2 focus:ring-[#FF554A]"
        />

        <div className="flex flex-wrap gap-2">
          {SAMPLE_COMMANDS.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setCommandInput(sample)}
              className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-mono-handle text-[#D4D4D4] hover:text-white transition-colors"
            >
              {sample.length > 34 ? `${sample.slice(0, 33)}…` : sample}
            </button>
          ))}
        </div>

        <pre className="p-3.5 rounded-[14px] bg-[#050505] border border-[#2A2A2A] text-xs font-mono-handle text-[#D4D4D4] overflow-x-auto">
          {JSON.stringify(parsedResult, null, 2)}
        </pre>
      </ClayCard>

      {/* 2. Live Reply Formatter Preview (from Latest Real Scan) */}
      <ClayCard className="p-5 space-y-4">
        <div className="flex items-center gap-2">
          <MessageSquareCode className="w-4 h-4 text-[#FF554A]" />
          <h2 className="font-heading font-bold text-base text-white">
            2. Platform Response Formatter (formatReply)
          </h2>
        </div>

        {!latestScan || !xPreview || !tgPreview ? (
          <div className="p-4 rounded-[14px] bg-[#050505] border border-[#2A2A2A] text-xs text-[#A3A3A3]">
            No scan saved yet. Run any token through the <strong className="text-white">Lab</strong> tab to preview real X (≤280 chars) and Telegram Markdown bot replies here.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-[14px] bg-[#050505] border border-[#2A2A2A] space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-heading font-bold text-white">
                  X Reply Preview
                </span>
                <span className="font-mono-handle text-[#FF554A] tabular-nums">
                  {xPreview.length}/280 chars
                </span>
              </div>
              <pre className="whitespace-pre-wrap break-words font-mono-handle text-xs text-[#D4D4D4] leading-relaxed">
                {xPreview}
              </pre>
            </div>

            <div className="p-4 rounded-[14px] bg-[#050505] border border-[#2A2A2A] space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-heading font-bold text-white">
                  Telegram Markdown Preview
                </span>
                <span className="font-mono-handle text-[#A3A3A3]">
                  5-stage breakdown
                </span>
              </div>
              <pre className="whitespace-pre-wrap break-words font-mono-handle text-xs text-[#D4D4D4] leading-relaxed">
                {tgPreview}
              </pre>
            </div>
          </div>
        )}
      </ClayCard>

      {/* 3. Rate-Limit & Address Abuse Guard Simulator */}
      <ClayCard className="p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#FF554A]" />
            <h2 className="font-heading font-bold text-base text-white">
              3. Rate-Limit &amp; Address Validation Guard
            </h2>
          </div>
          <span className="font-mono-handle text-xs text-[#B3B3B3]">
            Cooldown: {DEFAULT_RATE_GUARD_CONFIG.cooldownMs / 1000}s · Cap:{' '}
            {DEFAULT_RATE_GUARD_CONFIG.maxScansPerHour}/hr
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={simUserId}
            onChange={(e) => setSimUserId(e.target.value)}
            placeholder="Requester ID (e.g. tg_8841209)"
            aria-label="Simulated requester ID"
            className="min-h-[44px] rounded-full bg-[#050505] border border-[#2A2A2A] px-4 text-xs font-mono-handle text-white focus:outline-none focus:ring-2 focus:ring-[#FF554A]"
          />
          <input
            type="text"
            value={simTarget}
            onChange={(e) => setSimTarget(e.target.value)}
            placeholder="Solana base58 or 0x EVM address"
            aria-label="Simulated target address"
            className="min-h-[44px] rounded-full bg-[#050505] border border-[#2A2A2A] px-4 text-xs font-mono-handle text-white focus:outline-none focus:ring-2 focus:ring-[#FF554A]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSimulateGuard}
            className="min-h-[44px] px-4 rounded-full bg-[#E10000] hover:bg-[#FF2A1F] text-xs font-heading font-bold text-white"
          >
            Test Guard &amp; Record Attempt
          </button>
          <button
            type="button"
            onClick={() => {
              resetBotRateLimits();
              setSimOutput('Rate guard buckets cleared.');
            }}
            className="min-h-[44px] px-4 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white"
          >
            Reset Buckets
          </button>
        </div>

        {simOutput && (
          <p className="p-3 rounded-[12px] bg-[#050505] border border-[#2A2A2A] font-mono-handle text-xs text-[#D4D4D4]">
            {simOutput}
          </p>
        )}
      </ClayCard>

      {/* 4. Backend API Contract Documentation */}
      <ClayCard className="p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Code2 className="w-4 h-4 text-[#FF554A]" />
          <h2 className="font-heading font-bold text-base text-white">
            4. Backend API Contract — POST /api/scan
          </h2>
        </div>

        <div className="space-y-3">
          {[
            { key: 'req', title: 'Request Body (application/json)', body: API_REQUEST_EXAMPLE },
            { key: 'res', title: '200 OK Response (ScanResult)', body: API_RESPONSE_EXAMPLE },
            { key: 'err', title: '400 / 429 Error Shapes', body: API_ERROR_EXAMPLE },
          ].map((block) => (
            <div key={block.key} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-heading font-bold text-xs text-[#A3A3A3]">
                  {block.title}
                </span>
                <button
                  type="button"
                  onClick={() => copySnippet(block.key, block.body)}
                  className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1"
                >
                  {copiedKey === block.key ? (
                    <Check className="w-3 h-3 text-[#FF554A]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedKey === block.key ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="p-3.5 rounded-[14px] bg-[#050505] border border-[#2A2A2A] text-xs font-mono-handle text-[#D4D4D4] overflow-x-auto">
                {block.body}
              </pre>
            </div>
          ))}
        </div>
      </ClayCard>

      <VerdictFooter />
    </div>
  );
};
