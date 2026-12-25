/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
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
import { AutopsyShell } from './components/autopsy/AutopsyChrome';
import { LabHomePage } from './pages/autopsy/LabHomePage';
import { LabRunPage } from './pages/autopsy/LabRunPage';
import { LabReportPage } from './pages/autopsy/LabReportPage';
import { LabMethodPage } from './pages/autopsy/LabMethodPage';
import { AdminPostStudioPage } from './pages/autopsy/AdminPostStudioPage';
import { CoinSearchPage } from './pages/autopsy/CoinSearchPage';
import type { AvpHubTab, AvpSection } from './types';

const GUIDE_SEEN_KEY = 'toxicology_nav_guide_seen_v1';

type AutopsyRoute =
  | { kind: 'home' }
  | { kind: 'coins' }
  | { kind: 'run'; id: string }
  | { kind: 'report'; id: string }
  | { kind: 'method' }
  | { kind: 'admin' }
  | { kind: 'legacy' };

function matchAutopsyRoute(pathname: string): AutopsyRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') return { kind: 'home' };
  if (clean === '/coins') return { kind: 'coins' };
  if (clean === '/method') return { kind: 'method' };
  if (clean === '/admin') return { kind: 'admin' };
  const runMatch = clean.match(/^\/run\/([^/]+)$/);
  if (runMatch) return { kind: 'run', id: decodeURIComponent(runMatch[1]) };
  const reportMatch = clean.match(/^\/report\/([^/]+)$/);
  if (reportMatch) return { kind: 'report', id: decodeURIComponent(reportMatch[1]) };
  return { kind: 'legacy' };
}

function DualEnvironmentRoot() {
  const { environment, setLabTab, switchEnvironment } = useEnvironment();
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/',
  );
  const [locationSearch, setLocationSearch] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.search : '',
  );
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

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
      setLocationSearch(window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback(
    (nextPath: string, replace = false) => {
      if (typeof window !== 'undefined') {
        if (replace) {
          window.history.replaceState({}, '', nextPath);
        } else if (`${window.location.pathname}${window.location.search}` !== nextPath) {
          window.history.pushState({}, '', nextPath);
        }
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
      const qIdx = nextPath.indexOf('?');
      setPathname(qIdx >= 0 ? nextPath.slice(0, qIdx) || '/' : nextPath || '/');
      setLocationSearch(qIdx >= 0 ? nextPath.slice(qIdx) : '');

      // Keep legacy EnvironmentProvider in sync when hopping into Crossover / AVP100x / Sandbox
      if (nextPath === '/crossover') {
        switchEnvironment('landing', { immediate: true });
      } else if (nextPath === '/avp100x' || nextPath.startsWith('/avp100x/')) {
        switchEnvironment('avp', { immediate: true });
      } else if (
        nextPath === '/lab' ||
        nextPath.startsWith('/lab/') ||
        nextPath === '/record' ||
        nextPath === '/methodology'
      ) {
        switchEnvironment('lab', {
          immediate: true,
          labTab: nextPath === '/record' ? 'record' : nextPath === '/methodology' ? 'methodology' : 'lab',
        });
      }
    },
    [switchEnvironment],
  );

  const handleRunStarted = useCallback(
    (runId: string, cached: boolean, reportId: string | null) => {
      if (cached && reportId) {
        navigate(`/report/${reportId}`);
      } else {
        navigate(`/run/${runId}`);
      }
    },
    [navigate],
  );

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

  const autopsyRoute = matchAutopsyRoute(pathname);
  const showLegacy = autopsyRoute.kind === 'legacy';

  return (
    <CloudVaultProvider user={user} profileReady={profileReady}>
      {/* Interactive Three.js Veil Transition Overlay */}
      <VeilTransitionCanvas />

      {!showLegacy ? (
        <AutopsyShell
          currentPath={pathname}
          user={user}
          signingIn={signingIn}
          onSignIn={signIn}
          onLogout={logout}
          onNavigate={navigate}
          onRunStarted={handleRunStarted}
        >
          {autopsyRoute.kind === 'home' && (
            <LabHomePage onRunStarted={handleRunStarted} onNavigate={navigate} />
          )}
          {autopsyRoute.kind === 'coins' && (
            <CoinSearchPage
              initialQuery={new URLSearchParams(locationSearch).get('q') || ''}
              onNavigate={navigate}
              onRunStarted={handleRunStarted}
            />
          )}
          {autopsyRoute.kind === 'run' && (
            <LabRunPage runId={autopsyRoute.id} user={user} onNavigate={navigate} />
          )}
          {autopsyRoute.kind === 'report' && (
            <LabReportPage
              reportId={autopsyRoute.id}
              user={user}
              onNavigate={navigate}
              onRunStarted={handleRunStarted}
            />
          )}
          {autopsyRoute.kind === 'method' && <LabMethodPage onNavigate={navigate} />}
          {autopsyRoute.kind === 'admin' && (
            <AdminPostStudioPage
              user={user}
              signingIn={signingIn}
              onSignIn={signIn}
              onNavigate={navigate}
            />
          )}
        </AutopsyShell>
      ) : (
        <>
          {environment === 'landing' && (
            <CrossoverPage
              showTopBar
              onOpenGuide={() => setGuideOpen(true)}
              onSelectTab={(tab: AvpHubTab) => {
                const sectionMap: Record<AvpHubTab, AvpSection> = {
                  playbooks: 'workflows',
                  'prompt-lab': 'prompt-studio',
                  'whats-new': 'releases',
                };
                setPathname('/avp100x');
                switchEnvironment('avp', { avpSection: sectionMap[tab] });
              }}
              onOpenWizard={() => {
                setPathname('/avp100x');
                switchEnvironment('avp', { avpSection: 'agent-setup' });
              }}
              onOpenToxicology={(targetRoute = 'lab') => {
                setPathname('/lab');
                switchEnvironment('lab', {
                  labTab: targetRoute,
                  reason: 'Entered Companion Lab via Crossover Home',
                });
              }}
              onEnterAvp={() => {
                setPathname('/avp100x');
                switchEnvironment('avp', { avpSection: 'overview' });
              }}
            />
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
        </>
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
          setPathname('/lab');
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
            setPathname('/crossover');
            switchEnvironment('landing');
            return;
          }
          setPathname('/lab');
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
