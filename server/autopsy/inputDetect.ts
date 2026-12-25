import type { AutopsyLane } from '../../src/types/autopsy';

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BASE58_MAP = new Map<string, number>();
for (let i = 0; i < BASE58_ALPHABET.length; i++) {
  BASE58_MAP.set(BASE58_ALPHABET[i], i);
}

export interface DetectedInput {
  valid: boolean;
  lane?: AutopsyLane;
  normalizedTarget?: string;
  repoOwner?: string;
  repoName?: string;
  error?: string;
}

/**
 * Decode a Base58 string to confirm it represents a 32-byte Solana public key.
 */
function isValidSolanaPublicKey(input: string): boolean {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(input)) return false;
  let bytes = [0];
  for (let i = 0; i < input.length; i++) {
    const val = BASE58_MAP.get(input[i]);
    if (val === undefined) return false;
    let carry = val;
    for (let j = 0; j < bytes.length; j++) {
      const x = bytes[j] * 58 + carry;
      bytes[j] = x & 0xff;
      carry = x >> 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  let leadingZeros = 0;
  for (let i = 0; i < input.length && input[i] === '1'; i++) {
    leadingZeros++;
  }
  const totalLen = leadingZeros + bytes.length;
  // Exact byte length of a Solana Ed25519 public key / mint address is 32 bytes.
  // Some all-zero edge cases return length 33 if trailing zero wasn't trimmed.
  if (bytes.length === 1 && bytes[0] === 0 && leadingZeros > 0) {
    return leadingZeros === 32;
  }
  return totalLen === 32;
}

/**
 * Strictly parse a public GitHub repository URL.
 * Accepts https://github.com/{owner}/{repo} (with optional trailing slash or .git).
 */
function parseGitHubRepoUrl(input: string): { owner: string; repo: string; normalized: string } | null {
  let candidate = input;
  if (/^github\.com\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase();
  if (host !== 'github.com' && host !== 'www.github.com') return null;

  const segments = url.pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length < 2) return null;

  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/i, '');
  if (!/^[a-zA-Z0-9._-]{1,100}$/.test(owner)) return null;
  if (!/^[a-zA-Z0-9._-]{1,100}$/.test(repo)) return null;
  if (owner === '.' || owner === '..' || repo === '.' || repo === '..') return null;

  return {
    owner,
    repo,
    normalized: `https://github.com/${owner}/${repo}`,
  };
}

export function detectAutopsyInput(raw: string): DetectedInput {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Paste a Solana token mint address or a public GitHub repository URL.',
    };
  }
  if (trimmed.length > 300) {
    return {
      valid: false,
      error: 'Input is too long. Paste a Solana mint address or a GitHub repo URL.',
    };
  }

  // GitHub repository URL check
  const repo = parseGitHubRepoUrl(trimmed);
  if (repo) {
    return {
      valid: true,
      lane: 'repo',
      normalizedTarget: repo.normalized,
      repoOwner: repo.owner,
      repoName: repo.repo,
    };
  }

  // Reject EVM addresses explicitly with a helpful message
  if (/^0x[a-fA-F0-9]{10,42}$/.test(trimmed)) {
    return {
      valid: false,
      error: 'Only Solana mint addresses are supported in Toxicology right now (paste a base58 Solana mint or a GitHub URL).',
    };
  }

  // Direct Solana mint address
  if (isValidSolanaPublicKey(trimmed)) {
    return {
      valid: true,
      lane: 'token',
      normalizedTarget: trimmed,
    };
  }

  return {
    valid: false,
    error: 'Unrecognized input. Paste a valid 32-byte Solana mint address or a public GitHub URL (https://github.com/owner/repo).',
  };
}
