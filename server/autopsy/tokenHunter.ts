import type {
  AutopsySourceStatus,
  TokenDexPairSummary,
  TokenExtensionSummary,
  TokenHolderAccount,
  TokenSnapshot,
} from '../../src/types/autopsy';
import { SourceCircuitBreaker } from '../circuitBreaker';
import {
  labelSolanaAccount,
  SPL_TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
} from './knownLabels';

const UPSTREAM_TIMEOUT_MS = 10_000;
const breaker = new SourceCircuitBreaker(3, 60_000);

function redactSecret(msg: string): string {
  return msg
    .replace(/(api[-_]?key|apikey|token|bearer|key)=[^&\s]+/gi, '$1=[redacted]')
    .replace(/https?:\/\/[^\s]*helius[^\s]*/gi, '[helius-rpc-url]')
    .slice(0, 220);
}

function nowIso(): string {
  return new Date().toISOString();
}

function resolveHeliusRpcConfig(): { url: string; label: string } | null {
  const explicitUrl = (process.env.HELIUS_RPC_URL || '').trim();
  if (explicitUrl) {
    try {
      const parsed = new URL(explicitUrl);
      if (parsed.protocol === 'https:') {
        return { url: explicitUrl, label: 'Helius RPC (HELIUS_RPC_URL)' };
      }
    } catch {
      return null;
    }
  }
  const apiKey = (process.env.HELIUS_API_KEY || '').trim();
  if (apiKey && !apiKey.startsWith('MY_')) {
    return {
      url: `https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(apiKey)}`,
      label: 'Helius RPC (HELIUS_API_KEY)',
    };
  }
  return null;
}

interface RpcResponse<T> {
  result?: T;
  error?: { code?: number; message?: string };
}

async function callSolanaRpc<T>(
  rpcUrl: string,
  method: string,
  params: unknown[],
  sourceLabel: string,
): Promise<{ data: T | null; status: AutopsySourceStatus }> {
  const checkedAt = nowIso();
  const state = breaker.isOpen('helius_rpc');
  if (state.open) {
    return {
      data: null,
      status: {
        source: `Solana RPC · ${method}`,
        ok: false,
        label: 'Could not check',
        latencyMs: 0,
        error: `Source temporarily unavailable (cooldown ${state.retryAfterSeconds}s).`,
        checkedAt,
      },
    };
  }

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const resp = await fetch(rpcUrl, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method,
        params,
      }),
    });
    clearTimeout(timer);

    if (!resp.ok) {
      if (resp.status >= 500 || resp.status === 429) breaker.recordFailure('helius_rpc');
      return {
        data: null,
        status: {
          source: `Solana RPC · ${method}`,
          ok: false,
          label: 'Could not check',
          latencyMs: Date.now() - started,
          error: `${sourceLabel} returned HTTP ${resp.status}`,
          checkedAt,
        },
      };
    }

    const json = (await resp.json()) as RpcResponse<T>;
    if (json.error) {
      return {
        data: null,
        status: {
          source: `Solana RPC · ${method}`,
          ok: false,
          label: 'Could not check',
          latencyMs: Date.now() - started,
          error: redactSecret(json.error.message || `RPC error ${json.error.code ?? ''}`),
          checkedAt,
        },
      };
    }

    breaker.recordSuccess('helius_rpc');
    return {
      data: json.result ?? null,
      status: {
        source: `Solana RPC · ${method}`,
        ok: true,
        label: 'Checked',
        latencyMs: Date.now() - started,
        checkedAt,
      },
    };
  } catch (err) {
    clearTimeout(timer);
    breaker.recordFailure('helius_rpc');
    const message =
      err instanceof Error && err.name === 'AbortError'
        ? `${sourceLabel} timed out after 10s`
        : err instanceof Error
          ? redactSecret(err.message)
          : 'Network error calling Solana RPC';
    return {
      data: null,
      status: {
        source: `Solana RPC · ${method}`,
        ok: false,
        label: 'Could not check',
        latencyMs: Date.now() - started,
        error: message,
        checkedAt,
      },
    };
  }
}

interface DexPairRaw {
  chainId?: string;
  dexId?: string;
  url?: string;
  pairAddress?: string;
  baseToken?: { address?: string; name?: string; symbol?: string };
  quoteToken?: { address?: string; name?: string; symbol?: string };
  priceUsd?: string;
  volume?: { h24?: number };
  liquidity?: { usd?: number };
  fdv?: number;
  marketCap?: number;
  pairCreatedAt?: number;
  info?: {
    websites?: { label?: string; url?: string }[];
    socials?: { type?: string; url?: string }[];
  };
}

async function fetchDexScreenerToken(
  mint: string,
): Promise<{ pairs: DexPairRaw[]; status: AutopsySourceStatus }> {
  const checkedAt = nowIso();
  const url = `https://api.dexscreener.com/tokens/v1/solana/${encodeURIComponent(mint)}`;
  const state = breaker.isOpen('dexscreener_v1');
  if (state.open) {
    return {
      pairs: [],
      status: {
        source: 'DexScreener v1',
        ok: false,
        label: 'Could not check',
        latencyMs: 0,
        url,
        error: `Source temporarily unavailable (cooldown ${state.retryAfterSeconds}s).`,
        checkedAt,
      },
    };
  }

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const resp = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Avp100xLab/1.0',
      },
    });
    clearTimeout(timer);

    if (!resp.ok) {
      if (resp.status >= 500 || resp.status === 429) breaker.recordFailure('dexscreener_v1');
      return {
        pairs: [],
        status: {
          source: 'DexScreener v1',
          ok: false,
          label: 'Could not check',
          latencyMs: Date.now() - started,
          url,
          error: `DexScreener returned HTTP ${resp.status}`,
          checkedAt,
        },
      };
    }

    const payload = (await resp.json()) as DexPairRaw[] | { pairs?: DexPairRaw[] | null };
    const pairs = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.pairs)
        ? payload.pairs
        : [];
    breaker.recordSuccess('dexscreener_v1');

    return {
      pairs,
      status: {
        source: 'DexScreener v1',
        ok: true,
        label: 'Checked',
        latencyMs: Date.now() - started,
        url,
        checkedAt,
      },
    };
  } catch (err) {
    clearTimeout(timer);
    breaker.recordFailure('dexscreener_v1');
    const message =
      err instanceof Error && err.name === 'AbortError'
        ? 'DexScreener timed out after 10s'
        : err instanceof Error
          ? redactSecret(err.message)
          : 'Network error calling DexScreener';
    return {
      pairs: [],
      status: {
        source: 'DexScreener v1',
        ok: false,
        label: 'Could not check',
        latencyMs: Date.now() - started,
        url,
        error: message,
        checkedAt,
      },
    };
  }
}

interface ParsedMintExtension {
  extension?: string;
  state?: Record<string, unknown>;
}

function parseToken2022Extensions(rawExtensions: unknown): TokenExtensionSummary[] {
  if (!Array.isArray(rawExtensions)) return [];
  const results: TokenExtensionSummary[] = [];

  for (const item of rawExtensions as ParsedMintExtension[]) {
    const extName = String(item?.extension || '').trim();
    const state = item?.state && typeof item.state === 'object' ? item.state : {};
    if (!extName) continue;

    if (extName === 'transferFeeConfig') {
      const newer = (state.newerTransferFee as Record<string, unknown> | undefined) || {};
      const older = (state.olderTransferFee as Record<string, unknown> | undefined) || {};
      const bpsRaw = Number(newer.transferFeeBasisPoints ?? older.transferFeeBasisPoints ?? 0);
      const pct = Number.isFinite(bpsRaw) ? bpsRaw / 100 : 0;
      const withdrawAuth = String(state.withdrawWithheldAuthority || '');
      const hasConfigAuth = Boolean(state.transferFeeConfigAuthority);
      results.push({
        name: 'transferFeeConfig',
        flagged: pct > 0 || hasConfigAuth,
        risk: pct >= 5 ? 'high' : pct > 0 || hasConfigAuth ? 'elevated' : 'info',
        detail:
          pct > 0
            ? `Transfer fee active: ${pct.toFixed(2)}% (${bpsRaw} bps)${withdrawAuth ? `, withdraw authority set` : ''}.`
            : hasConfigAuth
              ? 'Transfer fee is currently 0%, but fee config authority is still active and could raise it later.'
              : 'Transfer fee extension present at 0% with no active config authority.',
        raw: state,
      });
    } else if (extName === 'transferHook') {
      const programId = String(state.programId || '').trim();
      const authority = String(state.authority || '').trim();
      const active = Boolean(programId && programId !== '11111111111111111111111111111111');
      results.push({
        name: 'transferHook',
        flagged: active || Boolean(authority),
        risk: active ? 'high' : authority ? 'elevated' : 'info',
        detail: active
          ? `Transfer hook executes external program ${programId} on transfers.`
          : authority
            ? 'No hook program currently set, but transfer hook authority can assign one.'
            : 'Transfer hook extension present with no program or authority.',
        raw: state,
      });
    } else if (extName === 'permanentDelegate') {
      const delegate = String(state.delegate || '').trim();
      results.push({
        name: 'permanentDelegate',
        flagged: Boolean(delegate),
        risk: delegate ? 'high' : 'info',
        detail: delegate
          ? `Permanent delegate (${delegate}) can transfer or burn tokens from any holder wallet.`
          : 'Permanent delegate extension present without an active delegate address.',
        raw: state,
      });
    } else if (extName === 'defaultAccountState') {
      const accountState = String(state.state || '');
      const frozen = accountState.toLowerCase() === 'frozen';
      results.push({
        name: 'defaultAccountState',
        flagged: frozen,
        risk: frozen ? 'high' : 'info',
        detail: frozen
          ? 'New token accounts are created frozen by default.'
          : `Default account state: ${accountState || 'initialized'}.`,
        raw: state,
      });
    } else if (extName === 'mintCloseAuthority') {
      const closeAuth = String(state.closeAuthority || '').trim();
      results.push({
        name: 'mintCloseAuthority',
        flagged: Boolean(closeAuth),
        risk: closeAuth ? 'elevated' : 'info',
        detail: closeAuth
          ? `Mint close authority active (${closeAuth}).`
          : 'Mint close authority extension present without an active authority.',
        raw: state,
      });
    } else {
      results.push({
        name: extName,
        flagged: false,
        risk: 'info',
        detail: `Token-2022 extension "${extName}" detected.`,
        raw: state,
      });
    }
  }

  return results;
}

export interface TokenHunterResult {
  snapshot: TokenSnapshot;
  sources: AutopsySourceStatus[];
  rpcAvailable: boolean;
  dexAvailable: boolean;
  mintAccountExists: boolean | null;
}

/**
 * Hunter stage for Solana tokens.
 * Collects Helius RPC calls and DexScreener v1 in parallel where independent.
 */
export async function runTokenHunter(mint: string): Promise<TokenHunterResult> {
  const rpcConfig = resolveHeliusRpcConfig();
  const sources: AutopsySourceStatus[] = [];

  // Run DexScreener and all independent RPC calls concurrently
  const dexPromise = fetchDexScreenerToken(mint);

  let rpcMintPromise: Promise<{
    data: {
      value?: {
        owner?: string;
        data?: {
          program?: string;
          parsed?: {
            type?: string;
            info?: {
              decimals?: number;
              supply?: string;
              mintAuthority?: string | null;
              freezeAuthority?: string | null;
              extensions?: unknown;
            };
          };
        };
      } | null;
    } | null;
    status: AutopsySourceStatus;
  }>;

  let rpcSupplyPromise: Promise<{
    data: {
      value?: {
        amount?: string;
        decimals?: number;
        uiAmount?: number | null;
        uiAmountString?: string;
      };
    } | null;
    status: AutopsySourceStatus;
  }>;

  let rpcLargestPromise: Promise<{
    data: {
      value?: {
        address?: string;
        amount?: string;
        decimals?: number;
        uiAmount?: number | null;
      }[];
    } | null;
    status: AutopsySourceStatus;
  }>;

  if (rpcConfig) {
    rpcMintPromise = callSolanaRpc(
      rpcConfig.url,
      'getAccountInfo',
      [mint, { encoding: 'jsonParsed' }],
      rpcConfig.label,
    );
    rpcSupplyPromise = callSolanaRpc(
      rpcConfig.url,
      'getTokenSupply',
      [mint],
      rpcConfig.label,
    );
    rpcLargestPromise = callSolanaRpc(
      rpcConfig.url,
      'getTokenLargestAccounts',
      [mint],
      rpcConfig.label,
    );
  } else {
    const checkedAt = nowIso();
    const unconfiguredStatus = (method: string): AutopsySourceStatus => ({
      source: `Solana RPC · ${method}`,
      ok: false,
      label: 'Could not check',
      latencyMs: 0,
      error: 'HELIUS_RPC_URL (or HELIUS_API_KEY) is not configured on the server.',
      checkedAt,
    });
    rpcMintPromise = Promise.resolve({ data: null, status: unconfiguredStatus('getAccountInfo') });
    rpcSupplyPromise = Promise.resolve({ data: null, status: unconfiguredStatus('getTokenSupply') });
    rpcLargestPromise = Promise.resolve({ data: null, status: unconfiguredStatus('getTokenLargestAccounts') });
  }

  const [dexRes, mintRes, supplyRes, largestRes] = await Promise.all([
    dexPromise,
    rpcMintPromise,
    rpcSupplyPromise,
    rpcLargestPromise,
  ]);

  sources.push(dexRes.status, mintRes.status, supplyRes.status, largestRes.status);

  // Process DexScreener pairs
  const mappedPairs: TokenDexPairSummary[] = dexRes.pairs
    .filter((p) => p && typeof p.pairAddress === 'string')
    .map((p) => {
      const createdAt = typeof p.pairCreatedAt === 'number' ? p.pairCreatedAt : null;
      const ageHours = createdAt
        ? Math.max(0, Number(((Date.now() - createdAt) / 3_600_000).toFixed(1)))
        : null;
      return {
        dexId: String(p.dexId || 'unknown'),
        pairAddress: String(p.pairAddress || ''),
        quoteSymbol: String(p.quoteToken?.symbol || ''),
        priceUsd: p.priceUsd ? String(p.priceUsd) : null,
        liquidityUsd: Number(p.liquidity?.usd || 0),
        volume24hUsd: Number(p.volume?.h24 || 0),
        fdv: typeof p.fdv === 'number' ? p.fdv : null,
        marketCap: typeof p.marketCap === 'number' ? p.marketCap : null,
        pairCreatedAt: createdAt,
        ageHours,
        url: String(p.url || `https://dexscreener.com/solana/${p.pairAddress || mint}`),
      };
    })
    .sort((a, b) => b.liquidityUsd - a.liquidityUsd);

  const primaryPair = mappedPairs[0] ?? null;
  const totalLiquidityUsd =
    dexRes.status.ok && mappedPairs.length > 0
      ? Number(mappedPairs.reduce((sum, p) => sum + p.liquidityUsd, 0).toFixed(2))
      : dexRes.status.ok
        ? 0
        : null;

  const knownPairAddresses = new Set<string>(mappedPairs.map((p) => p.pairAddress).filter(Boolean));

  const primaryRawPair =
    dexRes.pairs.find((p) => p.pairAddress === primaryPair?.pairAddress) || dexRes.pairs[0];
  const claimedWebsites = (primaryRawPair?.info?.websites || [])
    .filter((w) => w && typeof w.url === 'string' && /^https?:\/\//i.test(w.url))
    .slice(0, 6)
    .map((w) => ({
      label: String(w.label || 'Website').slice(0, 40),
      url: String(w.url),
    }));
  const claimedSocials = (primaryRawPair?.info?.socials || [])
    .filter((s) => s && typeof s.url === 'string' && /^https?:\/\//i.test(s.url))
    .slice(0, 6)
    .map((s) => ({
      type: String(s.type || 'social').slice(0, 30),
      url: String(s.url),
    }));

  // Process on-chain mint info
  const mintValue = mintRes.data?.value ?? null;
  const mintAccountExists = mintRes.status.ok ? Boolean(mintValue) : null;
  const programOwner = mintValue?.owner ?? null;
  const isToken2022 = programOwner === TOKEN_2022_PROGRAM_ID;
  const parsedInfo = mintValue?.data?.parsed?.info ?? null;

  const decimals =
    typeof supplyRes.data?.value?.decimals === 'number'
      ? supplyRes.data.value.decimals
      : typeof parsedInfo?.decimals === 'number'
        ? parsedInfo.decimals
        : null;

  const supplyRaw =
    typeof supplyRes.data?.value?.amount === 'string'
      ? supplyRes.data.value.amount
      : typeof parsedInfo?.supply === 'string'
        ? parsedInfo.supply
        : null;

  let supplyUi: number | null = null;
  if (typeof supplyRes.data?.value?.uiAmount === 'number') {
    supplyUi = supplyRes.data.value.uiAmount;
  } else if (supplyRaw !== null && decimals !== null) {
    const parsedNum = Number(supplyRaw);
    if (Number.isFinite(parsedNum)) {
      supplyUi = parsedNum / Math.pow(10, decimals);
    }
  }

  const mintAuthority =
    parsedInfo && 'mintAuthority' in parsedInfo ? parsedInfo.mintAuthority ?? null : null;
  const freezeAuthority =
    parsedInfo && 'freezeAuthority' in parsedInfo ? parsedInfo.freezeAuthority ?? null : null;

  const extensions = isToken2022 ? parseToken2022Extensions(parsedInfo?.extensions) : [];

  // Process largest token accounts & resolve owner labels if Helius RPC is available
  const rawAccounts = largestRes.data?.value || [];
  let ownerByTokenAccount = new Map<string, string | null>();
  if (rpcConfig && rawAccounts.length > 0) {
    const topAddrs = rawAccounts.slice(0, 10).map((a) => a.address).filter((a): a is string => Boolean(a));
    if (topAddrs.length > 0) {
      const multiRes = await callSolanaRpc<{
        value?: ({
          data?: { parsed?: { info?: { owner?: string } } };
        } | null)[];
      }>(
        rpcConfig.url,
        'getMultipleAccounts',
        [topAddrs, { encoding: 'jsonParsed' }],
        rpcConfig.label,
      );
      sources.push(multiRes.status);
      if (multiRes.data?.value) {
        topAddrs.forEach((addr, idx) => {
          const owner = multiRes.data?.value?.[idx]?.data?.parsed?.info?.owner ?? null;
          ownerByTokenAccount.set(addr, owner);
        });
      }
    }
  }

  const topHolders: TokenHolderAccount[] = rawAccounts.slice(0, 10).map((acct) => {
    const addr = String(acct.address || '');
    const owner = ownerByTokenAccount.get(addr) ?? null;
    const labelInfo = labelSolanaAccount(addr, owner, knownPairAddresses);
    const amountUi = typeof acct.uiAmount === 'number' ? acct.uiAmount : null;
    const pctOfSupply =
      amountUi !== null && supplyUi !== null && supplyUi > 0
        ? Number(((amountUi / supplyUi) * 100).toFixed(2))
        : null;
    return {
      address: addr,
      amountUi,
      pctOfSupply,
      knownLabel: labelInfo?.label ?? null,
      isPoolOrExchange: Boolean(labelInfo?.isPoolOrExchange),
    };
  });

  const top10ConcentrationPct =
    topHolders.length > 0 && topHolders.some((h) => h.pctOfSupply !== null)
      ? Number(
          Math.min(
            100,
            topHolders.reduce((sum, h) => sum + (h.pctOfSupply ?? 0), 0),
          ).toFixed(2),
        )
      : null;

  const top10NonPoolPct =
    topHolders.length > 0 && topHolders.some((h) => h.pctOfSupply !== null)
      ? Number(
          Math.min(
            100,
            topHolders
              .filter((h) => !h.isPoolOrExchange)
              .reduce((sum, h) => sum + (h.pctOfSupply ?? 0), 0),
          ).toFixed(2),
        )
      : null;

  const hasUnlabeledTopHolders = topHolders.some((h) => !h.knownLabel);
  const holderCaveat =
    topHolders.length === 0
      ? 'Could not check largest token accounts.'
      : hasUnlabeledTopHolders
        ? 'Some top accounts are unlabeled; holder concentration may include liquidity pools, bridges, or exchange wallets.'
        : 'All listed top accounts matched known pools, programs, or exchanges.';

  const subjectName = String(
    primaryRawPair?.baseToken?.name || `Solana Mint ${mint.slice(0, 6)}…${mint.slice(-4)}`,
  ).slice(0, 120);
  const subjectSymbol = String(primaryRawPair?.baseToken?.symbol || 'SPL').slice(0, 24);

  const snapshot: TokenSnapshot = {
    mint,
    name: subjectName,
    symbol: subjectSymbol,
    programOwner,
    isToken2022,
    decimals,
    supplyUi,
    supplyRaw,
    mintAuthority: mintRes.status.ok && parsedInfo ? mintAuthority : null,
    freezeAuthority: mintRes.status.ok && parsedInfo ? freezeAuthority : null,
    extensions,
    topHolders,
    top10ConcentrationPct,
    top10NonPoolPct,
    hasUnlabeledTopHolders,
    holderCaveat,
    totalLiquidityUsd,
    primaryPair,
    pairCount: mappedPairs.length,
    claimedWebsites,
    claimedSocials,
    rpcConfigured: Boolean(rpcConfig),
    rpcLabel: rpcConfig ? rpcConfig.label : 'Not configured',
  };

  if (programOwner && programOwner !== SPL_TOKEN_PROGRAM_ID && programOwner !== TOKEN_2022_PROGRAM_ID) {
    snapshot.extensions.push({
      name: 'nonStandardOwnerProgram',
      flagged: true,
      risk: 'elevated',
      detail: `Mint account owner program is ${programOwner}, not standard SPL Token or Token-2022.`,
    });
  }

  return {
    snapshot,
    sources,
    rpcAvailable: mintRes.status.ok && supplyRes.status.ok,
    dexAvailable: dexRes.status.ok,
    mintAccountExists,
  };
}
