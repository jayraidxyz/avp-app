/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { MotionConfig } from 'motion/react';
import { ArchiveDoc } from './data/toxicologyData';
import { useToxicologyAuth } from './hooks/useToxicologyAuth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DocumentReaderModal } from './components/DocumentReaderModal';
import { NavigationGuideModal } from './components/NavigationGuideModal';
import { AvpHubModal, type AvpModalView } from './components/crossover/AvpHubModal';
import { EnvironmentProvider, useEnvironment } from './context/EnvironmentContext';
import { CloudVaultProvider } from './context/CloudVaultContext';
import { VeilTransitionCanvas } from './components/veil/VeilTransitionCanvas';
import { CrossoverPage } from './pages/CrossoverPage';
import { AvpEnvironment } from './environments/AvpEnvironment';
import { LabEnvironment } from './environments/LabEnvironment';
import { OfflineIndicator } from './components/OfflineIndicator';
import type { AvpHubTab, AvpSection } from './types';

const GUIDE_SEEN_KEY = 'toxicology_nav_guide_seen_v1';

function DualEnvironmentRoot() {
  const { environment, setLabTab, switchEnvironment } = useEnvironment();
  const [selectedDoc, setSelectedDoc] = useState<ArchiveDoc | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [avpModalOpen, setAvpModalOpen] = useState(false);
  const [avpModalView, setAvpModalView] = useState<AvpModalView>('playbooks');

  const {
    user,
    profileReady,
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
  } = useToxicologyAuth();

  const handleCloseGuide = (dontShowAgain: boolean) => {
    setGuideOpen(false);
    try {
      if (dontShowAgain) {
        localStorage.setItem(GUIDE_SEEN_KEY, '1');
      }
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <CloudVaultProvider user={user} profileReady={profileReady}>
      {/* Interactive Three.js Veil Transition Overlay */}
      <VeilTransitionCanvas />

      {environment === 'landing' && (
        <CrossoverPage
          showTopBar
          user={user}
          signingIn={signingIn}
          onSignIn={signIn}
          onLogout={logout}
          onOpenAdmin={() =>
            switchEnvironment('lab', { unifiedTab: 'admin', reason: 'Opened Admin Board' })
          }
          onOpenReleases={() =>
            switchEnvironment('lab', { unifiedTab: 'releases' })
          }
          onOpenGuide={() => setGuideOpen(true)}
          onSelectTab={(tab: AvpHubTab) => {
            const sectionMap: Record<AvpHubTab, AvpSection> = {
              playbooks: 'workflows',
              'prompt-lab': 'prompt-studio',
              'whats-new': 'releases',
            };
            switchEnvironment('avp', { avpSection: sectionMap[tab] });
          }}
          onOpenWizard={() => switchEnvironment('avp', { avpSection: 'agent-setup' })}
          onOpenToxicology={(targetRoute = 'lab', scanInput?: string) =>
            switchEnvironment('lab', {
              labTab: targetRoute,
              scanInput,
              reason: scanInput
                ? 'Opened from Live Solana Ticker'
                : 'Entered Toxicology Archive via Crossover Home',
            })
          }
          onEnterAvp={() => switchEnvironment('avp', { avpSection: 'overview' })}
        />
      )}

      {environment === 'avp' && (
        <AvpEnvironment
          user={user}
          bookmarkedIds={bookmarkedIds}
          audits={audits}
          authError={authError}
          syncError={syncError}
          signingIn={signingIn}
          syncLoading={syncLoading}
          signIn={signIn}
          logout={logout}
          retrySync={retrySync}
          toggleBookmark={toggleBookmark}
          saveAudit={saveAudit}
          deleteAudit={deleteAudit}
          onSelectDoc={setSelectedDoc}
          onOpenGuide={() => setGuideOpen(true)}
        />
      )}

      {environment === 'lab' && (
        <LabEnvironment
          user={user}
          bookmarkedIds={bookmarkedIds}
          audits={audits}
          authError={authError}
          syncError={syncError}
          signingIn={signingIn}
          syncLoading={syncLoading}
          signIn={signIn}
          logout={logout}
          retrySync={retrySync}
          toggleBookmark={toggleBookmark}
          saveAudit={saveAudit}
          deleteAudit={deleteAudit}
          onSelectDoc={setSelectedDoc}
          onOpenGuide={() => setGuideOpen(true)}
          onOpenAvpModal={(view) => {
            setAvpModalView(view);
            setAvpModalOpen(true);
          }}
        />
      )}

      {/* AVP100x Quick Hub Modal (used from Crossover stage inside Lab) */}
      <AvpHubModal
        open={avpModalOpen}
        activeView={avpModalView}
        onChangeView={setAvpModalView}
        onClose={() => setAvpModalOpen(false)}
      />

      {/* Lab Document Reader Modal */}
      <DocumentReaderModal
        doc={selectedDoc}
        isBookmarked={selectedDoc ? bookmarkedIds.has(selectedDoc.id) : false}
        onToggleBookmark={toggleBookmark}
        onClose={() => setSelectedDoc(null)}
        onOpenLab={() => {
          setSelectedDoc(null);
          if (environment !== 'lab') {
            switchEnvironment('lab', { labTab: 'lab', reason: 'Opened 3D Scanner from Archive Brief' });
          } else {
            setLabTab('lab');
          }
        }}
      />

      {/* Interactive 3D & Platform Navigation Guide */}
      <NavigationGuideModal
        open={guideOpen}
        isSignedIn={Boolean(user)}
        signingIn={signingIn}
        userEmail={user?.email}
        onClose={handleCloseGuide}
        onNavigate={(nextTab) => {
          if (nextTab === 'crossover') {
            switchEnvironment('landing');
            return;
          }
          if (environment !== 'lab') {
            switchEnvironment('lab', {
              labTab: nextTab,
              reason: `Navigated to ${nextTab} in Lab Sandbox`,
            });
          } else {
            setLabTab(nextTab);
          }
        }}
        onSignIn={signIn}
      />

      {/* Offline Connectivity Indicator */}
      <OfflineIndicator />
    </CloudVaultProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <EnvironmentProvider>
          <DualEnvironmentRoot />
        </EnvironmentProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
