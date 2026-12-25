import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  Download,
  ExternalLink,
  FlaskConical,
  GitBranch,
  Lock,
  RefreshCw,
  Save,
  Settings2,
  Sparkles,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  ADMIN_EMAIL,
  DEFAULT_BRAND_PROFILES,
  type BrandProfileId,
  type BrandVoiceProfile,
  type DailyXPostBatch,
} from '../../types/adminPosts';
import {
  loadBrandProfile,
  loadDailyPostBatch,
  requestGeneratedDailyBatch,
  saveBrandProfile,
  saveDailyPostBatch,
} from '../../lib/adminPostsStore';
import { downloadPostCardPng, renderPostCardDataUrl } from '../../lib/renderPostPng';
import { BenchmarkPage } from '../BenchmarkPage';

interface AdminPostStudioPageProps {
  user: User | null;
  signingIn: boolean;
  onSignIn: () => void;
  onNavigate: (path: string) => void;
}

function getTodayUtcKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export const AdminPostStudioPage: React.FC<AdminPostStudioPageProps> = ({
  user,
  signingIn,
  onSignIn,
  onNavigate,
}) => {
  const isAdmin =
    Boolean(user?.email) &&
    user!.emailVerified &&
    user!.email!.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  const [adminSection, setAdminSection] = useState<'posts' | 'benchmark'>('posts');
  const [activeProfileId, setActiveProfileId] = useState<BrandProfileId>('toxicology');
  const [dateKey, setDateKey] = useState<string>(() => getTodayUtcKey());
  const [profiles, setProfiles] = useState<Record<BrandProfileId, BrandVoiceProfile>>(
    DEFAULT_BRAND_PROFILES,
  );
  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [batch, setBatch] = useState<DailyXPostBatch | null>(null);
  const [loadingBatch, setLoadingBatch] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});

  const activeProfile = profiles[activeProfileId];

  // Load both brand voice profiles once admin signs in
  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    Promise.all([loadBrandProfile('toxicology'), loadBrandProfile('avp100x')]).then(
      ([tox, avp]) => {
        if (!active) return;
        setProfiles({ toxicology: tox, avp100x: avp });
      },
    );
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const generateAndPersist = useCallback(
    async (profile: BrandVoiceProfile, targetDate: string, variation: number) => {
      setGenerating(true);
      setErrorMsg(null);
      setStatusMsg(null);
      try {
        const freshBatch = await requestGeneratedDailyBatch(profile, targetDate, variation);
        setBatch(freshBatch);
        await saveDailyPostBatch(freshBatch);
        setStatusMsg(
          freshBatch.provider === 'gemini'
            ? `Generated 3 fresh ${profile.displayName} posts for ${targetDate} and saved.`
            : `Generated 3 daily rotated posts for ${targetDate} (deterministic fallback).`,
        );
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Could not generate daily posts.');
      } finally {
        setGenerating(false);
      }
    },
    [],
  );

  // Automatically load (or generate on first visit of the day!) 3 posts for the active side & date
  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    setLoadingBatch(true);
    setErrorMsg(null);
    setStatusMsg(null);

    loadDailyPostBatch(activeProfileId, dateKey)
      .then(async (existing) => {
        if (cancelled) return;
        if (existing) {
          setBatch(existing);
          setLoadingBatch(false);
          return;
        }
        setBatch(null);
        setLoadingBatch(false);
        await generateAndPersist(profiles[activeProfileId], dateKey, 0);
      })
      .catch(() => {
        if (!cancelled) setLoadingBatch(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAdmin, activeProfileId, dateKey, generateAndPersist]);

  // Render live 1200x675 PNG previews whenever batch or profile changes
  useEffect(() => {
    if (!batch) {
      setPreviewUrls({});
      return;
    }
    const next: Record<string, string> = {};
    for (const post of batch.posts) {
      next[post.id] = renderPostCardDataUrl(activeProfile, post, dateKey);
    }
    setPreviewUrls(next);
  }, [batch, activeProfile, dateKey]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setErrorMsg(null);
    try {
      await saveBrandProfile(activeProfile);
      setStatusMsg(`Saved ${activeProfile.displayName} voice profile.`);
      setProfileDrawerOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save voice profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdatePostText = (postId: string, nextText: string) => {
    setBatch((prev) =>
      prev
        ? {
            ...prev,
            posts: prev.posts.map((p) => (p.id === postId ? { ...p, text: nextText } : p)),
          }
        : prev,
    );
  };

  const handleSaveBatchEdits = async () => {
    if (!batch) return;
    setErrorMsg(null);
    try {
      await saveDailyPostBatch({ ...batch, updatedAt: new Date().toISOString() });
      setStatusMsg('Saved edits to today’s 3-post batch.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save edits.');
    }
  };

  const handleTogglePosted = async (postId: string) => {
    if (!batch) return;
    const updated: DailyXPostBatch = {
      ...batch,
      updatedAt: new Date().toISOString(),
      posts: batch.posts.map((p) =>
        p.id === postId
          ? {
              ...p,
              posted: !p.posted,
              postedAt: !p.posted ? new Date().toISOString() : null,
            }
          : p,
      ),
    };
    setBatch(updated);
    try {
      await saveDailyPostBatch(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update posted status.');
    }
  };

  const handleCopy = async (postId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(postId);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadAll = () => {
    if (!batch) return;
    batch.posts.forEach((post, idx) => {
      window.setTimeout(() => {
        downloadPostCardPng(activeProfile, post, dateKey);
      }, idx * 220);
    });
  };

  // Unauthenticated or non-admin gate
  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-[#262630] bg-[#0D0D10] p-8 text-center">
        <Lock className="mx-auto h-7 w-7 text-zinc-300" aria-hidden="true" />
        <h1 className="mt-4 font-heading text-2xl font-bold text-white">Admin Daily X Studio</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Sign in with your verified admin Google account to curate 3 daily posts with downloadable
          PNG cards for both Toxicology and Avp100x.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          disabled={signingIn}
          className="mt-6 rounded-lg bg-[#E62B2B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#FF3D3D] disabled:opacity-60"
        >
          {signingIn ? 'Signing in…' : 'Sign in as admin'}
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-[#E62B2B]/40 bg-[#0D0D10] p-8 text-center">
        <Lock className="mx-auto h-7 w-7 text-[#FF6B6B]" aria-hidden="true" />
        <h1 className="mt-4 font-heading text-xl font-bold text-white">Admin access only</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Signed in as <span className="font-mono text-zinc-200">{user.email}</span>. Daily X post
          curation and brand voice profiles are restricted to the workspace admin.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="mt-6 rounded-lg border border-[#343440] bg-[#14141A] px-5 py-2.5 text-sm font-medium text-white hover:border-zinc-400"
        >
          Back to Avp100x Lab
        </button>
      </div>
    );
  }

  const isTox = activeProfileId === 'toxicology';
  const accentBtn = isTox
    ? 'bg-[#E62B2B] text-white hover:bg-[#FF3D3D]'
    : 'bg-[#E06C47] text-[#09090B] hover:bg-[#EA815F]';

  return (
    <div className="space-y-6">
      {/* Admin Section Switch: Daily X Posts | Benchmark */}
      <div
        role="tablist"
        aria-label="Admin sections"
        className="flex flex-wrap items-center gap-2 border-b border-[#1E1E24] pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={adminSection === 'posts'}
          onClick={() => setAdminSection('posts')}
          className={`min-h-[44px] rounded-lg px-4 text-sm font-semibold transition-colors ${
            adminSection === 'posts'
              ? 'bg-[#E62B2B] text-white'
              : 'border border-[#272730] bg-[#0D0D10] text-zinc-300 hover:border-zinc-500 hover:text-white'
          }`}
        >
          Daily X Posts
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={adminSection === 'benchmark'}
          onClick={() => setAdminSection('benchmark')}
          className={`min-h-[44px] rounded-lg px-4 text-sm font-semibold transition-colors ${
            adminSection === 'benchmark'
              ? 'bg-[#E62B2B] text-white'
              : 'border border-[#272730] bg-[#0D0D10] text-zinc-300 hover:border-zinc-500 hover:text-white'
          }`}
        >
          Benchmark
        </button>
      </div>

      {adminSection === 'benchmark' ? (
        <div className="overflow-x-hidden">
          <BenchmarkPage />
        </div>
      ) : (
      <>
      {/* Studio Header */}
      <header className="flex flex-col gap-4 border-b border-[#1E1E24] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-zinc-400">
            Admin Board · Dual-Profile Social Desk
          </p>
          <h1 className="mt-2 font-heading text-3xl font-bold tracking-tight text-white">
            Daily X Post Studio
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            3 curated posts per day per side, rotating automatically across real app capabilities
            with crisp 1200×675 PNG cards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 rounded-lg border border-[#272730] bg-[#0D0D10] px-3 py-2 text-xs text-zinc-300">
            <Calendar className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
            <input
              type="date"
              value={dateKey}
              onChange={(e) => setDateKey(e.target.value || getTodayUtcKey())}
              className="bg-transparent font-mono text-xs text-white focus:outline-none"
            />
          </label>
          <button
            type="button"
            onClick={() => setProfileDrawerOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#272730] bg-[#121216] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-400"
          >
            <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
            Voice profile
          </button>
        </div>
      </header>

      {/* Dual Brand Profile Switcher */}
      <div className="grid gap-3 sm:grid-cols-2">
        {(['toxicology', 'avp100x'] as BrandProfileId[]).map((id) => {
          const p = profiles[id];
          const active = activeProfileId === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveProfileId(id)}
              className={`flex items-center justify-between rounded-xl border p-4 text-left transition-colors ${
                active
                  ? id === 'toxicology'
                    ? 'border-[#E62B2B]/70 bg-[#E62B2B]/10'
                    : 'border-[#E06C47]/70 bg-[#E06C47]/10'
                  : 'border-[#23232B] bg-[#0D0D10] hover:border-zinc-500'
              }`}
            >
              <div className="flex items-center gap-3">
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
                    id === 'toxicology'
                      ? 'border-[#E62B2B]/50 bg-[#E62B2B]/15 text-[#FF6B6B]'
                      : 'border-[#E06C47]/50 bg-[#E06C47]/15 text-[#F5A88C]'
                  }`}
                >
                  {id === 'toxicology' ? (
                    <FlaskConical className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <GitBranch className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>
                <div>
                  <span className="block font-heading text-base font-bold text-white">
                    {p.displayName}
                  </span>
                  <span className="block font-mono text-xs text-zinc-400">{p.handle}</span>
                </div>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-300">
                {active ? 'Active' : 'Switch'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Editable Brand Voice Profile Drawer */}
      {profileDrawerOpen && (
        <form
          onSubmit={handleSaveProfile}
          className="space-y-4 rounded-xl border border-[#2B2B36] bg-[#0E0E12] p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-base font-bold text-white">
              Edit {activeProfile.displayName} profile voice
            </h2>
            <span className="font-mono text-[11px] text-zinc-500">Saved privately for admin</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs text-zinc-300">
              Display name
              <input
                type="text"
                maxLength={60}
                value={activeProfile.displayName}
                onChange={(e) =>
                  setProfiles((prev) => ({
                    ...prev,
                    [activeProfileId]: { ...prev[activeProfileId], displayName: e.target.value },
                  }))
                }
                className="mt-1 w-full rounded-lg border border-[#2A2A34] bg-[#070709] px-3 py-2 text-sm text-white focus:border-zinc-400 focus:outline-none"
              />
            </label>
            <label className="block text-xs text-zinc-300">
              X handle
              <input
                type="text"
                maxLength={40}
                value={activeProfile.handle}
                onChange={(e) =>
                  setProfiles((prev) => ({
                    ...prev,
                    [activeProfileId]: { ...prev[activeProfileId], handle: e.target.value },
                  }))
                }
                className="mt-1 w-full rounded-lg border border-[#2A2A34] bg-[#070709] px-3 py-2 font-mono text-sm text-white focus:border-zinc-400 focus:outline-none"
              />
            </label>
          </div>
          <label className="block text-xs text-zinc-300">
            Tagline
            <input
              type="text"
              maxLength={120}
              value={activeProfile.tagline}
              onChange={(e) =>
                setProfiles((prev) => ({
                  ...prev,
                  [activeProfileId]: { ...prev[activeProfileId], tagline: e.target.value },
                }))
              }
              className="mt-1 w-full rounded-lg border border-[#2A2A34] bg-[#070709] px-3 py-2 text-sm text-white focus:border-zinc-400 focus:outline-none"
            />
          </label>
          <label className="block text-xs text-zinc-300">
            Personal voice instructions
            <textarea
              rows={3}
              maxLength={400}
              value={activeProfile.voiceNotes}
              onChange={(e) =>
                setProfiles((prev) => ({
                  ...prev,
                  [activeProfileId]: { ...prev[activeProfileId], voiceNotes: e.target.value },
                }))
              }
              className="mt-1 w-full rounded-lg border border-[#2A2A34] bg-[#070709] px-3 py-2 text-sm text-white focus:border-zinc-400 focus:outline-none"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setProfileDrawerOpen(false)}
              className="rounded-lg border border-[#2C2C35] px-4 py-2 text-xs text-zinc-300 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingProfile}
              className={`rounded-lg px-4 py-2 text-xs font-semibold ${accentBtn}`}
            >
              {savingProfile ? 'Saving…' : 'Save profile'}
            </button>
          </div>
        </form>
      )}

      {/* Batch Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#202028] bg-[#0D0D10] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-zinc-300">
          <Sparkles className="h-4 w-4 text-zinc-400" aria-hidden="true" />
          <span>
            {activeProfile.displayName} · {dateKey} · 3 daily slots
          </span>
          {batch && (
            <span className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] uppercase text-zinc-400">
              {batch.provider === 'gemini' ? 'Gemini curated' : 'Daily rotation'} · v{batch.variation}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {batch && (
            <>
              <button
                type="button"
                onClick={() => void handleSaveBatchEdits()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2D2D38] bg-[#14141A] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-400"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                Save edits
              </button>
              <button
                type="button"
                onClick={handleDownloadAll}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2D2D38] bg-[#14141A] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-400"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download all 3 PNGs
              </button>
            </>
          )}
          <button
            type="button"
            disabled={generating}
            onClick={() =>
              void generateAndPersist(activeProfile, dateKey, (batch?.variation ?? 0) + 1)
            }
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-60 ${accentBtn}`}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${generating ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {generating ? 'Curating…' : 'Regenerate 3 posts'}
          </button>
        </div>
      </div>

      {statusMsg && (
        <p className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          {statusMsg}
        </p>
      )}
      {errorMsg && (
        <p
          role="alert"
          className="rounded-lg border border-[#E62B2B]/45 bg-[#E62B2B]/10 px-4 py-2.5 text-xs text-[#FF9B9B]"
        >
          {errorMsg}
        </p>
      )}

      {/* 3 Daily Curated Posts with Live PNG Cards */}
      {loadingBatch || (generating && !batch) ? (
        <div className="grid gap-5 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-96 animate-pulse rounded-2xl border border-[#1E1E24] bg-[#0D0D10]"
            />
          ))}
        </div>
      ) : batch ? (
        <div className="grid gap-5 lg:grid-cols-3">
          {batch.posts.map((post) => {
            const intentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(post.text)}`;
            const charCount = post.text.length;
            const previewUrl = previewUrls[post.id];
            return (
              <article
                key={post.id}
                className={`flex flex-col overflow-hidden rounded-2xl border bg-[#0D0D10] ${
                  post.posted ? 'border-emerald-500/45' : 'border-[#24242E]'
                }`}
              >
                {/* Live 1200x675 PNG Preview */}
                <div className="border-b border-[#1E1E26] bg-[#060607] p-2.5">
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt={`${activeProfile.displayName} post ${post.slot} graphic`}
                      className="aspect-[16/9] w-full rounded-lg border border-[#24242E] object-cover"
                    />
                  ) : (
                    <div className="aspect-[16/9] w-full animate-pulse rounded-lg bg-[#14141A]" />
                  )}
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
                    <span className={isTox ? 'text-[#FF6B6B]' : 'text-[#F5A88C]'}>
                      {post.slotLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleTogglePosted(post.id)}
                      className={`rounded border px-2 py-0.5 ${
                        post.posted
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                          : 'border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {post.posted ? 'Posted' : 'Mark posted'}
                    </button>
                  </div>

                  <p className="mt-1.5 font-mono text-[11px] text-zinc-500">
                    Focus: {post.capabilityTag}
                  </p>

                  <label htmlFor={`post-text-${post.id}`} className="sr-only">
                    Post {post.slot} text
                  </label>
                  <textarea
                    id={`post-text-${post.id}`}
                    rows={6}
                    maxLength={280}
                    value={post.text}
                    onChange={(e) => handleUpdatePostText(post.id, e.target.value)}
                    className="mt-3 w-full flex-1 resize-none rounded-lg border border-[#24242E] bg-[#08080A] p-3 text-sm leading-relaxed text-zinc-100 focus:border-zinc-400 focus:outline-none"
                  />

                  <div className="mt-2 flex items-center justify-between font-mono text-[11px]">
                    <span className={charCount > 270 ? 'text-amber-300' : 'text-zinc-500'}>
                      {charCount}/280 chars
                    </span>
                    <button
                      type="button"
                      onClick={() => downloadPostCardPng(activeProfile, post, dateKey)}
                      className="inline-flex items-center gap-1 text-zinc-300 hover:text-white"
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      Download PNG
                    </button>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy(post.id, post.text)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#2D2D38] bg-[#14141A] px-3 py-2 text-xs font-medium text-white hover:border-zinc-400"
                    >
                      {copiedId === post.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{copiedId === post.id ? 'Copied' : 'Copy'}</span>
                    </button>

                    <a
                      href={intentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${accentBtn}`}
                    >
                      <span>Post to X</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : null}
      </>
      )}
    </div>
  );
};
