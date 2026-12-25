import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type {
  AvpSection,
  NavTab,
  PlatformEnvironment,
  UnifiedShellTab,
  ViewingMode,
} from '../types';

const SESSION_STORAGE_KEY = 'avp100x_environment_session_v1';

export interface VeilTransitionState {
  active: boolean;
  target: PlatformEnvironment;
  direction: 'to-avp' | 'to-lab' | 'to-landing';
  label: string;
  nonce: number;
}

interface PersistedSession {
  viewingMode: ViewingMode;
  avpSection: AvpSection;
  labTab: NavTab;
  unifiedTab: UnifiedShellTab;
  promptDraft: string;
  wizardStep: 1 | 2 | 3;
  handoffReason: string | null;
}

const DEFAULT_SESSION: PersistedSession = {
  viewingMode: 'here',
  avpSection: 'overview',
  labTab: 'lab',
  unifiedTab: 'investigate',
  promptDraft:
    'Audit this Solana deployment workflow: check authority locks, pool ratios, and generate a deterministic Incentives / Load / Usage checklist.',
  wizardStep: 1,
  handoffReason: null,
};

function readSession(): PersistedSession {
  if (typeof window === 'undefined') return DEFAULT_SESSION;
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return DEFAULT_SESSION;
    const parsed = JSON.parse(raw) as Partial<PersistedSession>;
    return {
      viewingMode: parsed.viewingMode === 'there' ? 'there' : 'here',
      avpSection: parsed.avpSection ?? 'overview',
      labTab: parsed.labTab ?? 'lab',
      promptDraft:
        typeof parsed.promptDraft === 'string' && parsed.promptDraft.length > 0
          ? parsed.promptDraft
          : DEFAULT_SESSION.promptDraft,
      wizardStep:
        parsed.wizardStep === 1 || parsed.wizardStep === 2 || parsed.wizardStep === 3
          ? parsed.wizardStep
          : 1,
      handoffReason: typeof parsed.handoffReason === 'string' ? parsed.handoffReason : null,
      unifiedTab:
        parsed.unifiedTab === 'investigate' ||
        parsed.unifiedTab === 'archive' ||
        parsed.unifiedTab === 'workspace' ||
        parsed.unifiedTab === 'method' ||
        parsed.unifiedTab === 'releases' ||
        parsed.unifiedTab === 'admin'
          ? parsed.unifiedTab
          : 'investigate',
    };
  } catch {
    return DEFAULT_SESSION;
  }
}

export function mapLabTabToUnifiedTab(tab?: NavTab): UnifiedShellTab {
  switch (tab) {
    case 'archive':
    case 'record':
      return 'archive';
    case 'benchmark':
    case 'partners':
      return 'workspace';
    case 'methodology':
    case 'three-step':
      return 'method';
    case 'home':
    case 'lab':
    default:
      return 'investigate';
  }
}

export interface ParsedRoute {
  environment: PlatformEnvironment;
  labTab?: NavTab;
  unifiedTab?: UnifiedShellTab;
  isPublicRecordView: boolean;
  scanId: string | null;
  scanInput: string | null;
  viewingModeOverride?: ViewingMode;
}

export function parseLocationRoute(): ParsedRoute {
  if (typeof window === 'undefined') {
    return {
      environment: 'landing',
      isPublicRecordView: false,
      scanId: null,
      scanInput: null,
    };
  }

  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);
  const modeParam = params.get('mode');
  const viewingModeOverride: ViewingMode | undefined =
    modeParam === 'there' ? 'there' : modeParam === 'here' ? 'here' : undefined;
  const tabParam = params.get('tab');
  const scanId = params.get('scan');
  const scanInput = params.get('input');

  if (pathname === '/avp100x' || pathname.startsWith('/avp100x/')) {
    return {
      environment: 'avp',
      isPublicRecordView: false,
      scanId: null,
      scanInput: null,
      viewingModeOverride,
    };
  }

  if (pathname === '/lab' || pathname.startsWith('/lab/')) {
    return {
      environment: 'lab',
      labTab: 'lab',
      unifiedTab: 'investigate',
      isPublicRecordView: false,
      scanId,
      scanInput,
      viewingModeOverride,
    };
  }

  if (pathname === '/record') {
    return {
      environment: 'lab',
      labTab: 'record',
      unifiedTab: 'archive',
      isPublicRecordView: params.get('public') === '1',
      scanId: null,
      scanInput: null,
      viewingModeOverride,
    };
  }

  if (pathname === '/methodology') {
    return {
      environment: 'lab',
      labTab: 'methodology',
      unifiedTab: 'method',
      isPublicRecordView: false,
      scanId: null,
      scanInput: null,
      viewingModeOverride,
    };
  }

  if (tabParam === 'crossover' || pathname === '/crossover') {
    return {
      environment: 'landing',
      isPublicRecordView: false,
      scanId: null,
      scanInput: null,
      viewingModeOverride,
    };
  }

  if (scanId || scanInput) {
    return {
      environment: 'lab',
      labTab: 'lab',
      unifiedTab: 'investigate',
      isPublicRecordView: false,
      scanId,
      scanInput,
      viewingModeOverride,
    };
  }

  return {
    environment: 'landing',
    isPublicRecordView: false,
    scanId: null,
    scanInput: null,
    viewingModeOverride,
  };
}

interface SwitchOptions {
  labTab?: NavTab;
  avpSection?: AvpSection;
  unifiedTab?: UnifiedShellTab;
  reason?: string;
  scanInput?: string;
  immediate?: boolean;
}

interface EnvironmentContextValue {
  environment: PlatformEnvironment;
  viewingMode: ViewingMode;
  setViewingMode: (mode: ViewingMode) => void;
  avpSection: AvpSection;
  setAvpSection: (section: AvpSection) => void;
  labTab: NavTab;
  setLabTab: (tab: NavTab) => void;
  unifiedTab: UnifiedShellTab;
  setUnifiedTab: (tab: UnifiedShellTab) => void;
  isPublicRecordView: boolean;
  setPublicRecordView: (publicView: boolean) => void;
  deepLinkScanId: string | null;
  deepLinkInput: string | null;
  clearDeepLink: () => void;
  promptDraft: string;
  setPromptDraft: (value: string) => void;
  wizardStep: 1 | 2 | 3;
  setWizardStep: (step: 1 | 2 | 3) => void;
  handoffReason: string | null;
  clearHandoffReason: () => void;
  veil: VeilTransitionState;
  switchEnvironment: (target: PlatformEnvironment, options?: SwitchOptions) => void;
}

const EnvironmentContext = createContext<EnvironmentContextValue | null>(null);

export const EnvironmentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialRoute = parseLocationRoute();
  const initialSession = readSession();

  const [environment, setEnvironment] = useState<PlatformEnvironment>(initialRoute.environment);
  const [viewingMode, setViewingModeState] = useState<ViewingMode>(
    initialRoute.viewingModeOverride ?? initialSession.viewingMode,
  );
  const [avpSection, setAvpSectionState] = useState<AvpSection>(initialSession.avpSection);
  const [labTab, setLabTabState] = useState<NavTab>(
    initialRoute.labTab ?? initialSession.labTab ?? 'lab',
  );
  const [unifiedTab, setUnifiedTabState] = useState<UnifiedShellTab>(
    initialRoute.unifiedTab ?? initialSession.unifiedTab ?? 'investigate',
  );
  const [isPublicRecordView, setIsPublicRecordView] = useState<boolean>(
    initialRoute.isPublicRecordView,
  );
  const [deepLinkScanId, setDeepLinkScanId] = useState<string | null>(initialRoute.scanId);
  const [deepLinkInput, setDeepLinkInput] = useState<string | null>(initialRoute.scanInput);
  const [promptDraft, setPromptDraftState] = useState<string>(initialSession.promptDraft);
  const [wizardStep, setWizardStepState] = useState<1 | 2 | 3>(initialSession.wizardStep);
  const [handoffReason, setHandoffReason] = useState<string | null>(initialSession.handoffReason);

  const [veil, setVeil] = useState<VeilTransitionState>({
    active: false,
    target: initialRoute.environment,
    direction: 'to-avp',
    label: '',
    nonce: 0,
  });

  const swapTimerRef = useRef<number>(0);
  const endTimerRef = useRef<number>(0);

  // Persist session state across environment switches & refreshes
  useEffect(() => {
    try {
      const payload: PersistedSession = {
        viewingMode,
        avpSection,
        labTab,
        unifiedTab,
        promptDraft,
        wizardStep,
        handoffReason,
      };
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }, [viewingMode, avpSection, labTab, unifiedTab, promptDraft, wizardStep, handoffReason]);

  // Browser back / forward navigation support
  useEffect(() => {
    const onPopState = () => {
      const parsed = parseLocationRoute();
      setEnvironment(parsed.environment);
      if (parsed.labTab) setLabTabState(parsed.labTab);
      if (parsed.unifiedTab) setUnifiedTabState(parsed.unifiedTab);
      setIsPublicRecordView(parsed.isPublicRecordView);
      setDeepLinkScanId(parsed.scanId);
      setDeepLinkInput(parsed.scanInput);
      if (parsed.viewingModeOverride) setViewingModeState(parsed.viewingModeOverride);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    return () => {
      if (swapTimerRef.current) window.clearTimeout(swapTimerRef.current);
      if (endTimerRef.current) window.clearTimeout(endTimerRef.current);
    };
  }, []);

  const syncUrl = useCallback(
    (
      nextEnv: PlatformEnvironment,
      nextLabTab: NavTab,
      publicView: boolean,
      scanInputValue?: string,
      modeOverride?: ViewingMode,
    ) => {
      if (typeof window === 'undefined') return;
      let targetUrl = '/';
      if (nextEnv === 'avp') {
        targetUrl = '/avp100x';
      } else if (nextEnv === 'lab') {
        if (nextLabTab === 'record') {
          targetUrl = publicView ? '/record?public=1' : '/record';
        } else if (nextLabTab === 'methodology') {
          targetUrl = '/methodology';
        } else if (nextLabTab === 'crossover') {
          targetUrl = '/';
        } else if (scanInputValue) {
          targetUrl = `/lab?input=${encodeURIComponent(scanInputValue)}`;
        } else {
          targetUrl = '/lab';
        }
      }
      if (modeOverride === 'there' && !targetUrl.includes('?')) {
        targetUrl = `${targetUrl}?mode=there`;
      } else if (modeOverride === 'there' && !targetUrl.includes('mode=')) {
        targetUrl = `${targetUrl}&mode=there`;
      }
      const currentFull = `${window.location.pathname}${window.location.search}`;
      if (currentFull !== targetUrl) {
        window.history.pushState({}, '', targetUrl);
      }
    },
    [],
  );

  const setViewingMode = useCallback(
    (mode: ViewingMode) => {
      setViewingModeState(mode);
      syncUrl(environment, labTab, isPublicRecordView, deepLinkInput ?? undefined, mode);
    },
    [environment, labTab, isPublicRecordView, deepLinkInput, syncUrl],
  );

  const setAvpSection = useCallback((section: AvpSection) => {
    setAvpSectionState(section);
  }, []);

  const setLabTab = useCallback(
    (tab: NavTab) => {
      setLabTabState(tab);
      if (tab !== 'lab') {
        setDeepLinkScanId(null);
        setDeepLinkInput(null);
      }
      if (tab !== 'record') {
        setIsPublicRecordView(false);
      }
      if (environment === 'lab') {
        syncUrl('lab', tab, false, undefined, viewingMode);
      }
    },
    [environment, viewingMode, syncUrl],
  );

  const setPublicRecordView = useCallback(
    (publicView: boolean) => {
      setIsPublicRecordView(publicView);
      if (environment === 'lab') {
        syncUrl('lab', 'record', publicView, undefined, viewingMode);
      }
    },
    [environment, viewingMode, syncUrl],
  );

  const setUnifiedTab = useCallback((tab: UnifiedShellTab) => {
    setUnifiedTabState(tab);
  }, []);

  const clearDeepLink = useCallback(() => {
    setDeepLinkScanId(null);
    setDeepLinkInput(null);
  }, []);

  const clearHandoffReason = useCallback(() => {
    setHandoffReason(null);
  }, []);

  const switchEnvironment = useCallback(
    (target: PlatformEnvironment, options: SwitchOptions = {}) => {
      const {
        labTab: nextLabTab,
        avpSection: nextAvpSection,
        unifiedTab: nextUnifiedTab,
        reason,
        scanInput: nextScanInput,
        immediate = false,
      } = options;

      const resolvedLabTab = nextLabTab ?? labTab ?? 'lab';

      const commitSwitch = () => {
        if (nextAvpSection) setAvpSectionState(nextAvpSection);
        if (nextLabTab) setLabTabState(nextLabTab);
        if (nextUnifiedTab) {
          setUnifiedTabState(nextUnifiedTab);
        } else if (nextAvpSection === 'releases') {
          setUnifiedTabState('releases');
        } else if (
          nextAvpSection === 'workflows' ||
          nextAvpSection === 'prompt-studio' ||
          nextAvpSection === 'agent-setup'
        ) {
          setUnifiedTabState('workspace');
        } else if (nextLabTab) {
          setUnifiedTabState(mapLabTabToUnifiedTab(nextLabTab));
        }
        if (nextScanInput) {
          setDeepLinkInput(nextScanInput);
          setDeepLinkScanId(null);
        }
        if (reason) {
          setHandoffReason(reason);
        } else if (target === 'avp') {
          setHandoffReason(null);
        }
        setEnvironment(target);
        syncUrl(target, resolvedLabTab, false, nextScanInput, viewingMode);
        window.scrollTo({ top: 0, behavior: 'auto' });
      };

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (immediate || prefersReducedMotion || target === environment) {
        commitSwitch();
        return;
      }

      if (swapTimerRef.current) window.clearTimeout(swapTimerRef.current);
      if (endTimerRef.current) window.clearTimeout(endTimerRef.current);

      const direction: VeilTransitionState['direction'] =
        target === 'avp' ? 'to-avp' : target === 'lab' ? 'to-lab' : 'to-landing';
      const label =
        target === 'avp'
          ? 'Entering AVP100x Primary Platform'
          : target === 'lab'
            ? reason || 'Entering Toxicology Archive'
            : 'Returning to Crossover Gate';

      setVeil((prev) => ({
        active: true,
        target,
        direction,
        label,
        nonce: prev.nonce + 1,
      }));

      // Commit environment change mid-veil when screen coverage peaks
      swapTimerRef.current = window.setTimeout(() => {
        commitSwitch();
      }, 420);

      endTimerRef.current = window.setTimeout(() => {
        setVeil((prev) => ({ ...prev, active: false }));
      }, 880);
    },
    [environment, labTab, viewingMode, syncUrl],
  );

  return (
    <EnvironmentContext.Provider
      value={{
        environment,
        viewingMode,
        setViewingMode,
        avpSection,
        setAvpSection,
        labTab,
        setLabTab,
        unifiedTab,
        setUnifiedTab,
        isPublicRecordView,
        setPublicRecordView,
        deepLinkScanId,
        deepLinkInput,
        clearDeepLink,
        promptDraft,
        setPromptDraft: setPromptDraftState,
        wizardStep,
        setWizardStep: setWizardStepState,
        handoffReason,
        clearHandoffReason,
        veil,
        switchEnvironment,
      }}
    >
      {children}
    </EnvironmentContext.Provider>
  );
};

export function useEnvironment(): EnvironmentContextValue {
  const ctx = useContext(EnvironmentContext);
  if (!ctx) {
    throw new Error('useEnvironment must be used within EnvironmentProvider');
  }
  return ctx;
}
