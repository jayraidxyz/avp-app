import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_BRAND_PROFILES,
  normalizeBrandHandle,
  type BrandProfileId,
  type BrandVoiceProfile,
  type DailyXPostBatch,
} from '../types/adminPosts';

export async function loadBrandProfile(profileId: BrandProfileId): Promise<BrandVoiceProfile> {
  const path = `adminProfiles/${profileId}`;
  try {
    const snap = await getDoc(doc(db, 'adminProfiles', profileId));
    if (!snap.exists()) {
      return DEFAULT_BRAND_PROFILES[profileId];
    }
    const d = snap.data();
    const fallback = DEFAULT_BRAND_PROFILES[profileId];
    return {
      id: profileId,
      displayName: String(d.displayName || fallback.displayName),
      handle: normalizeBrandHandle(profileId, typeof d.handle === 'string' ? d.handle : null),
      tagline: String(d.tagline || fallback.tagline),
      voiceNotes: String(d.voiceNotes || fallback.voiceNotes),
      signatureTopics: fallback.signatureTopics,
      accentHex: String(d.accentHex || fallback.accentHex),
      ctaUrlHint: String(d.ctaUrlHint || fallback.ctaUrlHint),
      updatedAt: String(d.updatedAtIso || fallback.updatedAt),
    };
  } catch (err) {
    console.warn(`[adminPostsStore] Could not read ${path}, using defaults:`, err);
    return DEFAULT_BRAND_PROFILES[profileId];
  }
}

export async function saveBrandProfile(profile: BrandVoiceProfile): Promise<void> {
  const path = `adminProfiles/${profile.id}`;
  const nowIso = new Date().toISOString();
  try {
    await setDoc(doc(db, 'adminProfiles', profile.id), {
      profileId: profile.id,
      displayName: profile.displayName.trim().slice(0, 60) || DEFAULT_BRAND_PROFILES[profile.id].displayName,
      handle: normalizeBrandHandle(profile.id, profile.handle),
      tagline: profile.tagline.trim().slice(0, 120),
      voiceNotes: profile.voiceNotes.trim().slice(0, 400),
      accentHex: profile.accentHex.slice(0, 16),
      ctaUrlHint: profile.ctaUrlHint.trim().slice(0, 80),
      updatedAtIso: nowIso,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadDailyPostBatch(
  profileId: BrandProfileId,
  dateKey: string,
): Promise<DailyXPostBatch | null> {
  const batchId = `${profileId}_${dateKey}`;
  const path = `adminDailyPosts/${batchId}`;
  try {
    const snap = await getDoc(doc(db, 'adminDailyPosts', batchId));
    if (!snap.exists()) return null;
    const d = snap.data();
    if (!Array.isArray(d.posts) || d.posts.length !== 3) return null;
    return {
      id: batchId,
      profileId,
      dateKey: String(d.dateKey || dateKey),
      variation: Number(d.variation || 0),
      provider: d.provider === 'gemini' ? 'gemini' : 'deterministic',
      posts: d.posts as DailyXPostBatch['posts'],
      generatedAt: String(d.generatedAt || new Date().toISOString()),
      updatedAt: String(d.updatedAtIso || new Date().toISOString()),
    };
  } catch (err) {
    console.warn(`[adminPostsStore] Could not read ${path}:`, err);
    return null;
  }
}

export async function saveDailyPostBatch(batch: DailyXPostBatch): Promise<void> {
  const batchId = `${batch.profileId}_${batch.dateKey}`;
  const path = `adminDailyPosts/${batchId}`;
  const nowIso = new Date().toISOString();
  try {
    await setDoc(doc(db, 'adminDailyPosts', batchId), {
      batchId,
      profileId: batch.profileId,
      dateKey: batch.dateKey,
      variation: Math.max(0, Math.min(50, Math.floor(batch.variation))),
      provider: batch.provider,
      posts: batch.posts.slice(0, 3),
      generatedAt: batch.generatedAt.slice(0, 64),
      updatedAtIso: nowIso,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function requestGeneratedDailyBatch(
  profile: BrandVoiceProfile,
  dateKey: string,
  variation: number,
): Promise<DailyXPostBatch> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in with the admin account first.');
  }
  const idToken = await user.getIdToken();
  const resp = await fetch('/api/autopsy/x-posts/generate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      profileId: profile.id,
      dateKey,
      variation,
      profile: {
        displayName: profile.displayName,
        handle: profile.handle,
        tagline: profile.tagline,
        voiceNotes: profile.voiceNotes,
      },
    }),
  });
  const json = (await resp.json()) as { batch?: DailyXPostBatch; error?: string };
  if (!resp.ok || !json.batch) {
    throw new Error(json.error || 'Could not generate daily X posts.');
  }
  return json.batch;
}
