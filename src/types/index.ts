export type PlatformEnvironment = 'landing' | 'avp' | 'lab';

export type ViewingMode = 'here' | 'there';

export type AvpSection =
  | 'overview'
  | 'workflows'
  | 'prompt-studio'
  | 'agent-setup'
  | 'releases';

export type NavTab =
  | 'home'
  | 'archive'
  | 'three-step'
  | 'lab'
  | 'benchmark'
  | 'record'
  | 'methodology'
  | 'partners'
  | 'crossover';

export type UnifiedShellTab =
  | 'investigate'
  | 'archive'
  | 'workspace'
  | 'method'
  | 'releases'
  | 'admin';

export type CrossoverSide = 'toxicology' | 'avp';

export type AvpHubTab = 'playbooks' | 'prompt-lab' | 'whats-new';

export type PromptModel = 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';

export interface PromptPreset {
  id: string;
  title: string;
  category: string;
  prompt: string;
  model: PromptModel;
  createdAt: string;
  updatedAt: string;
}

export interface PromptHistoryEntry {
  id: string;
  prompt: string;
  response: string;
  model: PromptModel;
  createdAt: string;
}
