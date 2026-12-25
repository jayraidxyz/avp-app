import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  Save,
  Sparkles,
} from 'lucide-react';
import type {
  AdminDailyPost,
  AdminDailyPostBundle,
  AdminPostProfile,
  AdminPostVoice,
} from '../types/adminPosts';
import {
  DEFAULT_VOICES,
  getProfileHandle,
  getTodayIsoDate,
  loadAdminPostBundle,
  normalizeHandles,
  saveAdminPostBundle,
} from '../lib/adminPostsStore';
import { downloadPngDataUrl, renderDailyPostPng } from '../lib/renderPostPng';
import { useCloudVault } from '../context/CloudVaultContext';

interface AdminDailyPostStudioProps {
  side: 'lab' | 'avp';
  onSyncSide?: (target: 'lab' | 'avp') => void;
}

export const AdminDailyPostStudio: React.FC<AdminDailyPostStudioProps> = ({
  side,
  onSyncSide,
}) => {
  const { scans } = useCloudVault();
  const [profile, setProfile] = useState<AdminPostProfile>(
    side === 'avp' ? 'avp' : 'toxicology',
  );
  const [date, setDate] = useState<string>(() => getTodayIsoDate());
  const [bundle, setBundle] = useState<AdminDailyPostBundle>(() =>
    loadAdminPostBundle(getTodayIsoDate(), side === 'avp' ? 'avp' : 'toxicology'),
  );
  const [pngUrls, setPngUrls] = useState<Record<string, string>>({});
  const [regenerating, setRegenerating] = useState(false);
  const [regenerateNotice, setRegenerateNotice] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [copiedSlotId, setCopiedSlotId] = useState<string | null>(null);

  // Sync active profile if parent side switcher changes
  useEffect(() => {
    setProfile(side === 'avp' ? 'avp' : 'toxicology');
  }, [side]);

  // Reload stored bundle whenever date or profile changes
  useEffect(() => {
    setBundle(loadAdminPostBundle(date, profile));
  }, [date, profile]);

  // Render crisp 1200x675 canvas PNG previews whenever bundle updates
  useEffect(() => {
    let cancelled = false;
    const renderAll = async () => {
      const next: Record<string, string> = {};
      for (const post of bundle.posts) {
        const url = await renderDailyPostPng(post, bundle.profile, bundle.date);
        if (!cancelled && url) {
          next[post.id] = url;
        }
      }
      if (!cancelled) {
        setPngUrls(next);
      }
    };
    void renderAll();
    return () => {
      cancelled = true;
    };
  }, [bundle]);

  const isAvpProfile = profile === 'avp';
  const accentHex = isAvpProfile ? '#F97316' : '#E10000';
  const handle = getProfileHandle(profile);

  const recentTargets = useMemo(
    () =>
      scans
        .slice(0, 4)
        .map((s) => s.input)
        .filter(Boolean),
    [scans],
  );

  const handleSelectProfile = (next: AdminPostProfile) => {
    setProfile(next);
    if (onSyncSide) {
      onSyncSide(next === 'avp' ? 'avp' : 'lab');
    }
  };

  const handleVoiceChange = (voice: AdminPostVoice) => {
    const updated: AdminDailyPostBundle = {
      ...bundle,
      voice,
      updatedAt: new Date().toISOString(),
    };
    setBundle(updated);
    saveAdminPostBundle(updated);
  };

  const updatePostCopy = (postId: string, copy: string) => {
    const cleaned = normalizeHandles(copy);
    setBundle((prev) => ({
      ...prev,
      source: 'edited',
      posts: prev.posts.map((p) => (p.id === postId ? { ...p, copy: cleaned } : p)),
    }));
  };

  const togglePosted = (postId: string) => {
    setBundle((prev) => {
      const updated: AdminDailyPostBundle = {
        ...prev,
        posts: prev.posts.map((p) =>
          p.id === postId
            ? {
                ...p,
                posted: !p.posted,
                postedAt: !p.posted ? new Date().toISOString() : null,
              }
            : p,
        ),
      };
      saveAdminPostBundle(updated);
      return updated;
    });
  };

  const handleSaveEdits = () => {
    saveAdminPostBundle(bundle);
    setSavedNotice(`Saved ${handle} posts for ${bundle.date}.`);
    window.setTimeout(() => setSavedNotice(null), 2400);
  };

  const handleDownloadAllPngs = async () => {
    for (const post of bundle.posts) {
      const url = pngUrls[post.id] || (await renderDailyPostPng(post, bundle.profile, bundle.date));
      if (url) {
        downloadPngDataUrl(
          url,
          `${bundle.profile}-${bundle.date}-slot-${post.slotIndex + 1}.png`,
        );
      }
    }
  };

  const handleCopyPost = async (post: AdminDailyPost) => {
    try {
      await navigator.clipboard.writeText(post.copy);
      setCopiedSlotId(post.id);
      window.setTimeout(() => setCopiedSlotId(null), 1600);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleRegenerateThree = async () => {
    if (regenerating) return;
    setRegenerating(true);
    setRegenerateNotice(null);
    try {
      const res = await fetch('/api/lab/admin-x-posts/regenerate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile,
          date,
          voice: bundle.voice,
          recentTargets,
        }),
      });
      const json = (await res.json()) as {
        source?: 'gemini' | 'template';
        slots?: Array<Omit<AdminDailyPost, 'id' | 'posted' | 'postedAt'>>;
      };

      if (res.ok && Array.isArray(json.slots) && json.slots.length === 3) {
        const nextPosts: AdminDailyPost[] = json.slots.map((slot, idx) => ({
          id: `${date}-${profile}-${idx}`,
          slotIndex: idx as 0 | 1 | 2,
          slotTime: slot.slotTime || ['09:00 UTC', '14:30 UTC', '20:00 UTC'][idx],
          focusTopic: slot.focusTopic,
          copy: normalizeHandles(slot.copy),
          cardHeadline: slot.cardHeadline,
          cardMetricLabel: slot.cardMetricLabel,
          cardMetricValue: slot.cardMetricValue,
          cardTakeaway: normalizeHandles(slot.cardTakeaway),
          posted: false,
          postedAt: null,
        }));
        const nextBundle: AdminDailyPostBundle = {
          key: `${date}:${profile}`,
          date,
          profile,
          handle,
          voice: bundle.voice,
          posts: nextPosts,
          updatedAt: new Date().toISOString(),
          source: json.source === 'gemini' ? 'gemini' : 'template',
        };
        setBundle(nextBundle);
        saveAdminPostBundle(nextBundle);
        setRegenerateNotice(
          json.source === 'gemini'
            ? `Regenerated 3 ${handle} posts with Gemini.`
            : `Loaded 3 fresh ${handle} template posts.`,
        );
      } else {
        setRegenerateNotice('Regeneration failed — kept existing drafts.');
      }
    } catch {
      setRegenerateNotice('Unable to reach post generator route — kept existing drafts.');
    } finally {
      setRegenerating(false);
      window.setTimeout(() => setRegenerateNotice(null), 3000);
    }
  };

  return (
    <div className="space-y-4 min-w-0">
      {/* Compact 2-Option Switch on Mobile (<640px) + Synced Profile Cards on sm+ */}
      <div className="space-y-2.5">
        <div
          role="tablist"
          aria-label="X posting profile"
          className="grid grid-cols-2 sm:hidden gap-1.5 p-1 rounded-2xl bg-[#0D0D12] border border-white/10"
        >
          <button
            type="button"
            role="tab"
            aria-selected={profile === 'toxicology'}
            onClick={() => handleSelectProfile('toxicology')}
            className={`min-h-[44px] px-3 rounded-xl font-mono-handle text-xs font-bold transition-colors duration-300 ${
              profile === 'toxicology'
                ? 'bg-[#E10000] text-white'
                : 'text-[#B4B4BE] hover:text-white'
            }`}
          >
            @toxicologyavp
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={profile === 'avp'}
            onClick={() => handleSelectProfile('avp')}
            className={`min-h-[44px] px-3 rounded-xl font-mono-handle text-xs font-bold transition-colors duration-300 ${
              profile === 'avp'
                ? 'bg-[#F97316] text-[#050507]'
                : 'text-[#B4B4BE] hover:text-white'
            }`}
          >
            @Avp100x
          </button>
        </div>

        <div className="hidden sm:grid sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => handleSelectProfile('toxicology')}
            className={`text-left rounded-2xl p-4 border transition-all duration-300 flex items-center justify-between gap-3 ${
              profile === 'toxicology'
                ? 'bg-[#E10000]/12 border-[#E10000] shadow-[0_0_24px_rgba(225,0,0,0.18)]'
                : 'bg-[#0D0D12] border-white/10 hover:border-[#E10000]/50'
            }`}
          >
            <div className="min-w-0">
              <div className="font-mono-handle text-xs font-bold text-[#FF6B6B]">
                @toxicologyavp
              </div>
              <div className="font-jakarta font-bold text-base text-white mt-0.5">
                Toxicology Archive
              </div>
              <div className="text-xs text-[#A1A1AA] mt-0.5">
                Evidence-first contract forensics &amp; supply alerts
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-md font-mono-handle text-[11px] font-bold shrink-0 ${
                profile === 'toxicology'
                  ? 'bg-[#E10000] text-white'
                  : 'bg-white/5 text-[#A1A1AA] border border-white/10'
              }`}
            >
              {profile === 'toxicology' ? 'ACTIVE' : 'SWITCH'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectProfile('avp')}
            className={`text-left rounded-2xl p-4 border transition-all duration-300 flex items-center justify-between gap-3 ${
              profile === 'avp'
                ? 'bg-[#F97316]/12 border-[#F97316] shadow-[0_0_24px_rgba(249,115,22,0.18)]'
                : 'bg-[#0D0D12] border-white/10 hover:border-[#F97316]/50'
            }`}
          >
            <div className="min-w-0">
              <div className="font-mono-handle text-xs font-bold text-[#FB923C]">
                @Avp100x
              </div>
              <div className="font-jakarta font-bold text-base text-white mt-0.5">
                Avp100x Lab
              </div>
              <div className="text-xs text-[#A1A1AA] mt-0.5">
                AI agents, builder guardrails &amp; &ldquo;Could Not Check&rdquo; craft
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-md font-mono-handle text-[11px] font-bold shrink-0 ${
                profile === 'avp'
                  ? 'bg-[#F97316] text-[#050507]'
                  : 'bg-white/5 text-[#A1A1AA] border border-white/10'
              }`}
            >
              {profile === 'avp' ? 'ACTIVE' : 'SWITCH'}
            </span>
          </button>
        </div>
      </div>

      {/* Responsive 2-Row Daily Flow Toolbar */}
      <div className="rounded-2xl bg-[#0D0D12] border border-white/10 p-3.5 sm:p-4 space-y-3">
        {/* Row 1: Date + Voice Profile */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="flex items-center justify-between sm:justify-start gap-2.5 rounded-xl bg-[#050507] border border-white/10 px-3 py-1.5 min-h-[44px]">
            <span className="font-mono-handle text-[11px] uppercase tracking-wider text-[#A1A1AA] shrink-0">
              Date
            </span>
            <input
              type="date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="bg-transparent text-base sm:text-xs font-mono-handle text-white focus:outline-none min-w-0"
            />
          </label>

          <label className="flex items-center justify-between sm:justify-start gap-2.5 rounded-xl bg-[#050507] border border-white/10 px-3 py-1.5 min-h-[44px]">
            <span className="font-mono-handle text-[11px] uppercase tracking-wider text-[#A1A1AA] shrink-0">
              Voice
            </span>
            <select
              value={bundle.voice}
              onChange={(e) => handleVoiceChange(e.target.value as AdminPostVoice)}
              className="bg-[#050507] text-base sm:text-xs font-jakarta font-semibold text-white focus:outline-none flex-1 min-w-0"
            >
              {DEFAULT_VOICES.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Row 2: Save edits, Download all 3 PNGs, Regenerate 3 posts */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSaveEdits}
              className="min-h-[44px] px-3.5 rounded-xl border border-white/15 hover:border-white/35 bg-[#050507] text-xs font-jakarta font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
            >
              <Save className="w-3.5 h-3.5" style={{ color: accentHex }} />
              <span>Save edits</span>
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadAllPngs()}
              className="min-h-[44px] px-3.5 rounded-xl border border-white/15 hover:border-white/35 bg-[#050507] text-xs font-jakarta font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" style={{ color: accentHex }} />
              <span>Download all 3 PNGs</span>
            </button>
          </div>

          <button
            type="button"
            disabled={regenerating}
            onClick={() => void handleRegenerateThree()}
            className={`min-h-[44px] px-4 rounded-xl font-jakarta font-bold text-xs inline-flex items-center justify-center gap-2 transition-colors duration-300 disabled:opacity-60 ${
              isAvpProfile ? 'text-[#050507]' : 'text-white'
            }`}
            style={{ backgroundColor: accentHex }}
          >
            {regenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Generating {handle}...</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Regenerate 3 posts</span>
              </>
            )}
          </button>
        </div>

        {(savedNotice || regenerateNotice) && (
          <div className="flex items-center gap-2 text-xs font-mono-handle text-[#D4D4D8] pt-0.5">
            <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: accentHex }} />
            <span>{savedNotice || regenerateNotice}</span>
          </div>
        )}
      </div>

      {/* Today's 3 Posts Near the Top */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 min-w-0">
        {bundle.posts.map((post) => {
          const pngUrl = pngUrls[post.id];
          const tweetIntentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(post.copy)}`;
          const charCount = post.copy.length;
          const overLimit = charCount > 280;

          return (
            <article
              key={post.id}
              className="rounded-2xl bg-[#0D0D12] border border-white/10 p-4 flex flex-col justify-between gap-3.5 min-w-0 transition-colors duration-300"
              style={{
                borderColor: post.posted ? `${accentHex}88` : undefined,
              }}
            >
              <div className="space-y-3 min-w-0">
                {/* Slot Header */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="font-mono-handle text-[11px] font-bold px-2 py-0.5 rounded bg-[#050507] border border-white/10"
                      style={{ color: accentHex }}
                    >
                      {post.slotTime}
                    </span>
                    <span className="text-xs font-jakarta font-bold text-white truncate">
                      {post.focusTopic}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => togglePosted(post.id)}
                    aria-pressed={post.posted}
                    className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-mono-handle font-bold inline-flex items-center gap-1 transition-colors shrink-0 ${
                      post.posted
                        ? isAvpProfile
                          ? 'bg-[#F97316] text-[#050507]'
                          : 'bg-[#E10000] text-white'
                        : 'bg-[#050507] border border-white/15 text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{post.posted ? 'Posted' : 'Mark posted'}</span>
                  </button>
                </div>

                {/* 1200x675 Canvas PNG Card Preview */}
                <div className="relative rounded-xl overflow-hidden border border-white/10 bg-[#050507] aspect-[16/9]">
                  {pngUrl ? (
                    <img
                      src={pngUrl}
                      alt={`${handle} ${post.focusTopic} card`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs font-mono-handle text-[#71717A]">
                      Rendering 1200x675 card...
                    </div>
                  )}
                </div>

                {/* Editable Post Copy */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono-handle text-[#A1A1AA]">
                    <span>{handle} Copy</span>
                    <span className={overLimit ? 'text-[#FF554A] font-bold' : ''}>
                      {charCount}/280
                    </span>
                  </div>
                  <textarea
                    value={post.copy}
                    onChange={(e) => updatePostCopy(post.id, e.target.value)}
                    rows={5}
                    aria-label={`Edit post copy for ${post.focusTopic}`}
                    className="w-full min-w-0 rounded-xl bg-[#050507] border border-white/15 p-3 text-base sm:text-xs text-[#E4E4E7] leading-relaxed focus:outline-none focus:ring-2"
                  />
                </div>
              </div>

              {/* Card Action Row: Download PNG, Copy, Post to X */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={!pngUrl}
                  onClick={() =>
                    pngUrl &&
                    downloadPngDataUrl(
                      pngUrl,
                      `${bundle.profile}-${bundle.date}-slot-${post.slotIndex + 1}.png`,
                    )
                  }
                  aria-label="Download PNG card"
                  className="min-h-[44px] px-3 rounded-xl border border-white/15 hover:border-white/35 bg-[#050507] text-xs font-jakarta font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" style={{ color: accentHex }} />
                  <span>PNG</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyPost(post)}
                  className="min-h-[44px] px-3.5 rounded-xl border border-white/15 hover:border-white/35 bg-[#050507] text-xs font-jakarta font-semibold text-white inline-flex items-center gap-1.5"
                >
                  {copiedSlotId === post.id ? (
                    <>
                      <Check className="w-3.5 h-3.5" style={{ color: accentHex }} />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" style={{ color: accentHex }} />
                      <span>Copy</span>
                    </>
                  )}
                </button>

                <a
                  href={tweetIntentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`flex-1 min-h-[44px] px-3.5 rounded-xl font-jakarta font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors duration-300 ${
                    isAvpProfile ? 'text-[#050507]' : 'text-white'
                  }`}
                  style={{ backgroundColor: accentHex }}
                >
                  <span>Post to X</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
