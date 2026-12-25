import fs from 'fs';
import path from 'path';
import type { Request } from 'express';
import { ADMIN_EMAIL } from '../../src/types/adminPosts';

function loadFirebaseWebApiKey(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return typeof parsed.apiKey === 'string' && parsed.apiKey.length > 10 ? parsed.apiKey : null;
  } catch {
    return null;
  }
}

export async function verifyAdminRequest(
  req: Request,
): Promise<{ ok: true; email: string; uid: string } | { ok: false; status: number; error: string }> {
  const authHeader = String(req.headers.authorization || '');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return {
      ok: false,
      status: 401,
      error: 'Admin sign-in is required for this action.',
    };
  }
  const idToken = match[1].trim();
  if (!idToken) {
    return {
      ok: false,
      status: 401,
      error: 'Admin sign-in is required for this action.',
    };
  }
  const apiKey = loadFirebaseWebApiKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 500,
      error: 'Firebase web configuration is unavailable on the server.',
    };
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!resp.ok) {
      return {
        ok: false,
        status: 401,
        error: 'Invalid or expired sign-in session. Please sign in again.',
      };
    }
    const json = (await resp.json()) as {
      users?: { localId?: string; email?: string; emailVerified?: boolean }[];
    };
    const user = json.users?.[0];
    if (!user?.email || !user.emailVerified) {
      return { ok: false, status: 403, error: 'Verified admin email is required.' };
    }
    if (user.email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      return { ok: false, status: 403, error: 'This action is restricted to the workspace admin account.' };
    }
    return { ok: true, email: user.email, uid: String(user.localId || '') };
  } catch {
    return { ok: false, status: 502, error: 'Could not verify admin session right now.' };
  }
}
