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
import type { UnifiedShellTab } from '../types';

interface AvpEnvironmentProps extends SharedAuthVaultProps {
  authError: string | null;
  signingIn: boolean;
  logout: () => Promise<void>;
}

export const AvpEnvironment: React.FC<AvpEnvironmentProps> = ({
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
}) => {
  const {
    avpSection,
    unifiedTab,
    setUnifiedTab,
    viewingMode,
    setViewingMode,
    switchEnvironment,
  } = useEnvironment();

  const { cloudError, scans, watchlist } = useCloudVault();

  const [investigateSubView, setInvestigateSubView] = useState<'scanner' | 'briefs'>('scanner');
  const [archiveSubTab, setArchiveSubTab] = useState<ArchiveSubTab>('vault');
  const [workspaceSubTab, setWorkspaceSubTab] = useState<WorkspaceSubTab>(() =>
    avpSection === 'workflows' ||
    avpSection === 'prompt-studio' ||
    avpSection === 'agent-setup'
      ? avpSection
      : 'overview',
  );
  const [methodSubTab, setMethodSubTab] = useState<MethodSubTab>('policy');

  const [avpTheme, setAvpTheme] = useState<'dark' | 'light'>(() => {
    try {
      return window.localStorage.getItem('avp100x_theme_v1') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const isLight = avpTheme === 'light';

  const toggleAvpTheme = () => {
    setAvpTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem('avp100x_theme_v1', next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  // Sync sub-tab when entered via deep links / Crossover section buttons
  useEffect(() => {
    if (
      avpSection === 'workflows' ||
      avpSection === 'prompt-studio' ||
      avpSection === 'agent-setup' ||
      avpSection === 'overview'
    ) {
      setWorkspaceSubTab(avpSection);
    }
  }, [avpSection]);

  const handleSelectUnifiedTab = (tab: UnifiedShellTab) => {
    setUnifiedTab(tab);
  };

  return (
    <UnifiedShell
      side="avp"
      activeTab={unifiedTab}
      onSelectTab={handleSelectUnifiedTab}
      onSwitchSide={(target) => {
        if (target === 'lab') {
          switchEnvironment('lab', { unifiedTab });
        }
      }}
      onGoLanding={() => switchEnvironment('landing')}
      onSelectTickerCoin={(address) => {
        setInvestigateSubView('scanner');
        switchEnvironment('avp', {
          unifiedTab: 'investigate',
          scanInput: address,
          immediate: true,
        });
      }}
      onOpenGuide={onOpenGuide}
      viewingMode={viewingMode}
      onChangeViewingMode={setViewingMode}
      isLight={isLight}
      onToggleLight={toggleAvpTheme}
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
    >
      <motion.div
        key={`avp-${unifiedTab}`}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      >
        <UnifiedViews
          side="avp"
          activeTab={unifiedTab}
          onSelectTab={handleSelectUnifiedTab}
          archiveSubTab={archiveSubTab}
          onSelectArchiveSubTab={setArchiveSubTab}
          workspaceSubTab={workspaceSubTab}
          onSelectWorkspaceSubTab={setWorkspaceSubTab}
          methodSubTab={methodSubTab}
          onSelectMethodSubTab={setMethodSubTab}
          investigateSubView={investigateSubView}
          onSelectInvestigateSubView={setInvestigateSubView}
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
