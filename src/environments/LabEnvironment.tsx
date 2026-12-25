import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useEnvironment } from '../context/EnvironmentContext';
import { useCloudVault } from '../context/CloudVaultContext';
import { UnifiedShell } from '../components/UnifiedShell';
import {
  UnifiedViews,
  type ArchiveSubTab,
  type MethodSubTab,
  type SharedAuthVaultProps,
  type WorkspaceSubTab,
} from '../components/UnifiedViews';
import { CrossoverPage } from '../pages/CrossoverPage';
import type { AvpModalView } from '../components/crossover/AvpHubModal';
import type { UnifiedShellTab } from '../types';

interface LabEnvironmentProps extends SharedAuthVaultProps {
  authError: string | null;
  signingIn: boolean;
  logout: () => Promise<void>;
  onOpenAvpModal: (view: AvpModalView) => void;
}

export const LabEnvironment: React.FC<LabEnvironmentProps> = ({
  user,
  bookmarkedIds,
  audits,
  authError,
  syncError,
  signingIn,
  syncLoading,
  signIn,
  logout,
  retrySync,
  toggleBookmark,
  saveAudit,
  deleteAudit,
  onSelectDoc,
  onOpenGuide,
  onOpenAvpModal,
}) => {
  const {
    labTab,
    setLabTab,
    unifiedTab,
    setUnifiedTab,
    viewingMode,
    setViewingMode,
    handoffReason,
    clearHandoffReason,
    switchEnvironment,
  } = useEnvironment();

  const { cloudError, scans, watchlist } = useCloudVault();

  const [investigateSubView, setInvestigateSubView] = useState<'scanner' | 'briefs'>(
    labTab === 'home' ? 'briefs' : 'scanner',
  );
  const [archiveSubTab, setArchiveSubTab] = useState<ArchiveSubTab>(
    labTab === 'record' ? 'record' : 'vault',
  );
  const [workspaceSubTab, setWorkspaceSubTab] = useState<WorkspaceSubTab>(
    labTab === 'partners' ? 'partners' : 'benchmarks',
  );
  const [methodSubTab, setMethodSubTab] = useState<MethodSubTab>(
    labTab === 'three-step' ? 'three-step' : 'policy',
  );

  // Sync sub-tab selection if labTab changes externally (e.g., deep links or browser history)
  useEffect(() => {
    if (labTab === 'home') setInvestigateSubView('briefs');
    else if (labTab === 'lab') setInvestigateSubView('scanner');
    else if (labTab === 'record') setArchiveSubTab('record');
    else if (labTab === 'archive') setArchiveSubTab('vault');
    else if (labTab === 'partners') setWorkspaceSubTab('partners');
    else if (labTab === 'benchmark') setWorkspaceSubTab('benchmarks');
    else if (labTab === 'three-step') setMethodSubTab('three-step');
    else if (labTab === 'methodology') setMethodSubTab('policy');
  }, [labTab]);

  if (labTab === 'crossover') {
    return (
      <CrossoverPage
        onSelectTab={(tab) => onOpenAvpModal(tab)}
        onOpenWizard={() => onOpenAvpModal('wizard')}
        onOpenToxicology={(targetRoute = 'lab', scanInput?: string) => {
          if (scanInput) {
            switchEnvironment('lab', {
              labTab: 'lab',
              scanInput,
              reason: 'Opened from Live Solana Ticker',
              immediate: true,
            });
          } else {
            setLabTab(targetRoute);
          }
        }}
        onEnterAvp={() => switchEnvironment('avp', { avpSection: 'overview' })}
        user={user}
        signingIn={signingIn}
        onSignIn={signIn}
        onLogout={logout}
        onOpenAdmin={() =>
          switchEnvironment('lab', {
            unifiedTab: 'admin',
            immediate: true,
          })
        }
        onOpenReleases={() =>
          switchEnvironment('lab', {
            unifiedTab: 'releases',
            immediate: true,
          })
        }
      />
    );
  }

  const handleSelectUnifiedTab = (tab: UnifiedShellTab) => {
    setUnifiedTab(tab);
    if (tab === 'investigate') {
      setLabTab(investigateSubView === 'briefs' ? 'home' : 'lab');
    } else if (tab === 'archive') {
      setLabTab(archiveSubTab === 'record' ? 'record' : 'archive');
    } else if (tab === 'workspace') {
      setLabTab(workspaceSubTab === 'partners' ? 'partners' : 'benchmark');
    } else if (tab === 'method') {
      setLabTab(methodSubTab === 'three-step' ? 'three-step' : 'methodology');
    }
  };

  return (
    <UnifiedShell
      side="lab"
      activeTab={unifiedTab}
      onSelectTab={handleSelectUnifiedTab}
      onSwitchSide={(target) => {
        if (target === 'avp') {
          switchEnvironment('avp', { unifiedTab });
        }
      }}
      onGoLanding={() => switchEnvironment('landing')}
      onSelectTickerCoin={(address) => {
        setInvestigateSubView('scanner');
        switchEnvironment('lab', {
          unifiedTab: 'investigate',
          labTab: 'lab',
          scanInput: address,
          immediate: true,
        });
      }}
      onOpenGuide={onOpenGuide}
      viewingMode={viewingMode}
      onChangeViewingMode={setViewingMode}
      user={user}
      signingIn={signingIn}
      onSignIn={signIn}
      onLogout={logout}
      authError={authError}
      syncError={syncError}
      cloudError={cloudError}
      onRetrySync={retrySync}
      vaultCounts={{
        scans: scans.length,
        watchlist: watchlist.length,
        bookmarks: bookmarkedIds.size,
        audits: audits.length,
      }}
      banner={
        handoffReason ? (
          <div className="rounded-xl border border-[#E62B2B]/45 bg-[#12080A] px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-[#D4D4D8]">
            <span className="min-w-0 truncate">{handoffReason}</span>
            <button
              type="button"
              onClick={clearHandoffReason}
              className="min-h-[36px] px-2.5 rounded-full text-[#FF6B6B] hover:text-white underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        ) : undefined
      }
    >
      <motion.div
        key={`lab-${unifiedTab}`}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      >
        <UnifiedViews
          side="lab"
          activeTab={unifiedTab}
          onSelectTab={handleSelectUnifiedTab}
          archiveSubTab={archiveSubTab}
          onSelectArchiveSubTab={(sub) => {
            setArchiveSubTab(sub);
            setLabTab(sub === 'record' ? 'record' : 'archive');
          }}
          workspaceSubTab={workspaceSubTab}
          onSelectWorkspaceSubTab={(sub) => {
            setWorkspaceSubTab(sub);
            if (sub === 'partners') setLabTab('partners');
            else if (sub === 'benchmarks') setLabTab('benchmark');
          }}
          methodSubTab={methodSubTab}
          onSelectMethodSubTab={(sub) => {
            setMethodSubTab(sub);
            setLabTab(sub === 'three-step' ? 'three-step' : 'methodology');
          }}
          investigateSubView={investigateSubView}
          onSelectInvestigateSubView={(sub) => {
            setInvestigateSubView(sub);
            setLabTab(sub === 'briefs' ? 'home' : 'lab');
          }}
          user={user}
          bookmarkedIds={bookmarkedIds}
          audits={audits}
          syncError={syncError}
          syncLoading={syncLoading}
          signIn={signIn}
          retrySync={retrySync}
          toggleBookmark={toggleBookmark}
          saveAudit={saveAudit}
          deleteAudit={deleteAudit}
          onSelectDoc={onSelectDoc}
          onOpenGuide={onOpenGuide}
        />
      </motion.div>
    </UnifiedShell>
  );
};
