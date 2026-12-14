import { sha256Hex } from './chain';

/**
 * UI CONVENIENCE ONLY — NOT SECURITY.
 * This passcode gate stores a salted SHA-256 hash in browser localStorage strictly to
 * keep Owner tools (exporting published-record.json, managing local log, Launch Checklist)
 * tucked away from casual browsing. Anyone with DevTools access to their own browser
 * can inspect or clear localStorage; real authorization requires a backend server.
 */

const OWNER_PASSCODE_KEY = 'toxicology_owner_passcode_v1';
const OWNER_UNLOCKED_KEY = 'toxicology_owner_unlocked_v1';

interface StoredPasscode {
  salt: string;
  hash: string;
  createdAt: string;
}

function generateSaltHex(): string {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
}

export function hasOwnerPasscode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(OWNER_PASSCODE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<StoredPasscode>;
    return Boolean(parsed.salt && parsed.hash);
  } catch {
    return false;
  }
}

export async function setupOwnerPasscode(passcode: string): Promise<void> {
  if (typeof window === 'undefined') return;
  const clean = passcode.trim();
  if (clean.length < 4) {
    throw new Error('Passcode must be at least 4 characters.');
  }
  const salt = generateSaltHex();
  const hash = await sha256Hex(`${salt}:${clean}`);
  const payload: StoredPasscode = {
    salt,
    hash,
    createdAt: new Date().toISOString(),
  };
  window.localStorage.setItem(OWNER_PASSCODE_KEY, JSON.stringify(payload));
  window.localStorage.setItem(OWNER_UNLOCKED_KEY, '1');
}

export async function verifyOwnerPasscode(passcode: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(OWNER_PASSCODE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as StoredPasscode;
    const candidate = await sha256Hex(`${parsed.salt}:${passcode.trim()}`);
    const match = candidate === parsed.hash;
    if (match) {
      window.localStorage.setItem(OWNER_UNLOCKED_KEY, '1');
    }
    return match;
  } catch {
    return false;
  }
}

export function isOwnerModeUnlocked(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(OWNER_UNLOCKED_KEY) === '1' && hasOwnerPasscode();
  } catch {
    return false;
  }
}

export function lockOwnerMode(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(OWNER_UNLOCKED_KEY);
  } catch {
    // Ignore storage error
  }
}

export function resetOwnerPasscode(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(OWNER_PASSCODE_KEY);
    window.localStorage.removeItem(OWNER_UNLOCKED_KEY);
  } catch {
    // Ignore storage error
  }
}
