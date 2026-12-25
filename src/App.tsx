/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import type { ArchiveDoc } from './data/toxicologyData';
import { useToxicologyAuth } from './hooks/useToxicologyAuth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DocumentReaderModal } from './components/DocumentReaderModal';
import { EnvironmentProvider, useEnvironment } from './context/EnvironmentContext';
import { CloudVaultProvider } from './context/CloudVaultContext';
import { AvpEnvironment } from './environments/AvpEnvironment';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AutopsyShell } from './components/autopsy/AutopsyChrome';
import { LabHomePage } from './pages/autopsy/LabHomePage';
import { LabRunPage } from './pages/autopsy/LabRunPage';
import { LabReportPage } from './pages/autopsy/LabReportPage';
import { LabMethodPage } from './pages/autopsy/LabMethodPage';
import { AdminPostStudioPage } from './pages/autopsy/AdminPostStudioPage';
import { CoinSearchPage } from './pages/autopsy/CoinSearchPage';
import { LabArchivePage } from './pages/autopsy/LabArchivePage';

type AutopsyRoute =
  | { kind: 'home' }
  | { kind: 'archive' }
  | { kind: 'workspace' }
  | { kind: 'coins' }
  | { kind: 'run'; id: string }
  | { kind: 'report'; id: string }
  | { kind: 'method' }
  | { kind: 'admin' };

function resolveRedirectTarget(pathname: string): string | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/lab' || clean.startsWith('/lab/') || clean === '/record') {
    return '/archive';
  }
  if (clean === '/methodology') {
    return '/method';
  }
  if (clean === '/crossover') {
    return '/';
  }
  return null;
}

function matchAutopsyRoute(pathname: string): AutopsyRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') return { kind: 'home' };
  if (clean === '/archive') return { kind: 'archive' };
  if (clean === '/avp100x' || clean.startsWith('/avp100x/')) return { kind: 'workspace' };
  if (clean === '/coins') return { kind: 'coins' };
  if (clean === '/method') return { kind: 'method' };
  if (clean === '/admin') return { kind: 'admin' };
  const runMatch = clean.match(/^\/run\/([^/]+)$/);
  if (runMatch) return { kind: 'run', id: decodeURIComponent(runMatch[1]) };
  const reportMatch = clean.match(/^\/report\/([^/]+)$/);
  if (reportMatch) return { kind: 'report', id: decodeURIComponent(reportMatch[1]) };
  return { kind: 'home' };
}

function AppRoot() {
  const { isPublicRecordView, setPublicRecordView } = useEnvironment();
  const [pathname, setPathname] = useState<string>(() => {
    if (typeof window === 'undefined') return '/';
    const redirect = resolveRedirectTarget(window.location.pathname);
    return redirect || window.location.pathname;
  });
  const [locationSearch, setLocationSearch] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.search : '',
  );
  const [selectedDoc, setSelectedDoc] = useState<ArchiveDoc | null>(null);

  const {
    user,
    profileReady,
    bookmarkedIds,
    audits,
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

  // Replace retired legacy URLs cleanly so bookmarks redirect without breaking Back
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const redirect = resolveRedirectTarget(window.location.pathname);
    if (redirect) {
      const params = new URLSearchParams(window.location.search);
      if (window.location.pathname.replace(/\/+$/, '') === '/record' && params.get('public') === '1') {
        setPublicRecordView(true);
      }
      window.history.replaceState({}, '', redirect);
      setPathname(redirect);
      setLocationSearch('');
    }
  }, [setPublicRecordView]);

  useEffect(() => {
    const onPopState = () => {
      const redirect = resolveRedirectTarget(window.location.pathname);
      if (redirect) {
        window.history.replaceState({}, '', redirect);
        setPathname(redirect);
        setLocationSearch('');
        return;
      }
      setPathname(window.location.pathname);
      setLocationSearch(window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: string, replace = false) => {
    const qIdx = nextPath.indexOf('?');
    const rawPath = qIdx >= 0 ? nextPath.slice(0, qIdx) || '/' : nextPath || '/';
    const rawSearch = qIdx >= 0 ? nextPath.slice(qIdx) : '';
    const redirect = resolveRedirectTarget(rawPath);
    const finalPath = redirect || rawPath;
    const finalSearch = redirect ? '' : rawSearch;
    const finalFull = `${finalPath}${finalSearch}`;

    if (typeof window !== 'undefined') {
      if (replace || redirect) {
        window.history.replaceState({}, '', finalFull);
      } else if (`${window.location.pathname}${window.location.search}` !== finalFull) {
        window.history.pushState({}, '', finalFull);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    setPathname(finalPath);
    setLocationSearch(finalSearch);
  }, []);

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

  const route = matchAutopsyRoute(pathname);

  return (
    <CloudVaultProvider user={user} profileReady={profileReady}>
      <AutopsyShell
        currentPath={pathname}
        user={user}
        signingIn={signingIn}
        onSignIn={signIn}
        onLogout={logout}
        onNavigate={navigate}
        onRunStarted={handleRunStarted}
      >
        {route.kind === 'home' && (
          <LabHomePage onRunStarted={handleRunStarted} onNavigate={navigate} />
        )}
        {route.kind === 'archive' && (
          <LabArchivePage
            bookmarkedIds={bookmarkedIds}
            syncLoading={syncLoading}
            syncError={syncError}
            onRetrySync={retrySync}
            onToggleBookmark={toggleBookmark}
            onSelectDoc={setSelectedDoc}
            isPublicRecordView={isPublicRecordView}
            onSetPublicView={setPublicRecordView}
            onNavigate={navigate}
          />
        )}
        {route.kind === 'workspace' && (
          <AvpEnvironment
            embedded
            initialSection={
              new URLSearchParams(locationSearch).get('tab') === 'releases'
                ? 'releases'
                : 'workflows'
            }
            onNavigate={navigate}
            threeStepProps={{
              audits,
              isSignedIn: Boolean(user),
              syncLoading,
              syncError,
              onRetrySync: retrySync,
              onSaveAudit: saveAudit,
              onDeleteAudit: deleteAudit,
              onSignIn: signIn,
            }}
          />
        )}
        {route.kind === 'coins' && (
          <CoinSearchPage
            initialQuery={new URLSearchParams(locationSearch).get('q') || ''}
            onNavigate={navigate}
            onRunStarted={handleRunStarted}
          />
        )}
        {route.kind === 'run' && (
          <LabRunPage runId={route.id} user={user} onNavigate={navigate} />
        )}
        {route.kind === 'report' && (
          <LabReportPage
            reportId={route.id}
            user={user}
            onNavigate={navigate}
            onRunStarted={handleRunStarted}
          />
        )}
        {route.kind === 'method' && <LabMethodPage onNavigate={navigate} />}
        {route.kind === 'admin' && (
          <AdminPostStudioPage
            user={user}
            signingIn={signingIn}
            onSignIn={signIn}
            onNavigate={navigate}
          />
        )}
      </AutopsyShell>

      {/* Research Document Reader Modal */}
      <DocumentReaderModal
        doc={selectedDoc}
        isBookmarked={selectedDoc ? bookmarkedIds.has(selectedDoc.id) : false}
        onToggleBookmark={toggleBookmark}
        onClose={() => setSelectedDoc(null)}
        onOpenLab={() => {
          setSelectedDoc(null);
          navigate('/');
        }}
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
          <AppRoot />
        </EnvironmentProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
