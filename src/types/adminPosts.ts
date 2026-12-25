export type AdminPostProfile = 'toxicology' | 'avp';

export type AdminPostVoice =
  | 'Clinical Investigator'
  | 'Sharp Builder'
  | 'Signal Brief';

export interface AdminDailyPost {
  id: string;
  slotIndex: 0 | 1 | 2;
  slotTime: string;
  focusTopic: string;
  copy: string;
  cardHeadline: string;
  cardMetricLabel: string;
  cardMetricValue: string;
  cardTakeaway: string;
  posted: boolean;
  postedAt?: string | null;
}

export interface AdminDailyPostBundle {
  key: string; // `${date}:${profile}`
  date: string;
  profile: AdminPostProfile;
  handle: '@toxicologyavp' | '@Avp100x';
  voice: AdminPostVoice;
  posts: AdminDailyPost[];
  updatedAt: string;
  source: 'gemini' | 'template' | 'edited';
}
