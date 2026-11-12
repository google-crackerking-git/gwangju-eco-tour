export type PopupBadge = '안내' | '공지' | '업데이트' | '중요' | '이벤트' | '점검';

export interface PopupItem {
  id: string;
  title: string;
  badge: PopupBadge;
  badgeColor?: string;
  content: string[];
  imageUrl?: string;
  imageAlt?: string;
  linkUrl?: string;
  linkLabel?: string;
  startDate?: string; // ISO or YYYY-MM-DDTHH:mm
  endDate?: string;   // ISO or YYYY-MM-DDTHH:mm
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

export const BADGE_COLOR_MAP: Record<PopupBadge, string> = {
  안내: 'bg-blue-600 text-white',
  공지: 'bg-emerald-600 text-white',
  업데이트: 'bg-purple-600 text-white',
  중요: 'bg-red-600 text-white',
  이벤트: 'bg-pink-600 text-white',
  점검: 'bg-amber-500 text-white',
};
