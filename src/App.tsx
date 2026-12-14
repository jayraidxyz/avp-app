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
import { VeilTransitionCanvas } from './components/veil/VeilTransitionCanvas';
import { LandingSplitPage } from './pages/LandingSplitPage';
import { AvpEnvironment } from './environments/AvpEnvironment';
import { LabEnvironment } from './environments/LabEnvironment';

const GUIDE_SEEN_KEY = 'toxicology_nav_guide_seen_v1';

function DualEnvironmentRoot() {
  const { environment, setLabTab, switchEnvironment } = useEnvironment();
  const [selectedDoc, setSelectedDoc] = useState<ArchiveDoc | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [avpModalOpen, setAvpModalOpen] = useState(false);
  const [avpModalView, setAvpModalView] = useState<AvpModalView>('playbooks');

  const {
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
    <>
      {/* Interactive Three.js Veil Transition Overlay */}
      <VeilTransitionCanvas />

      {/* Dual-Environment Active Shell */}
      {environment === 'landing' && (
        <LandingSplitPage onOpenGuide={() => setGuideOpen(true)} />
      )}

      {environment === 'avp' && (
        <AvpEnvironment onOpenGuide={() => setGuideOpen(true)} />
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
    </>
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
