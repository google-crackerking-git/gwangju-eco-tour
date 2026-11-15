import { BADGE_COLOR_MAP, type PopupBadge } from '@/types/popup';

const MAX_TITLE_LENGTH = 120;
const MAX_CONTENT_LINES = 50;
const MAX_LINE_LENGTH = 1000;
const MAX_URL_LENGTH = 500;
const MAX_LABEL_LENGTH = 50;
const MAX_ALT_LENGTH = 150;

/**
 * 배지 값이 허용된 PopupBadge 목록에 속하는지 검증합니다.
 */
export function isValidPopupBadge(badge: unknown): badge is PopupBadge {
  return typeof badge === 'string' && Object.prototype.hasOwnProperty.call(BADGE_COLOR_MAP, badge);
}

/**
 * URL이 http:, https:, 또는 안전한 단일 슬래시 상대 경로(/...)인지 검증합니다.
 * 빈 문자열은 허용(미사용)하며, javascript:/data: 등 위험하거나 잘못된 URL은 null을 반환합니다.
 */
export function sanitizePopupUrl(raw: unknown): string | null {
  if (raw === undefined || raw === null) return '';
  if (typeof raw !== 'string') return null;

  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > MAX_URL_LENGTH) return null;

  // 단일 슬래시로 시작하는 내부 상대 경로만 허용 (//example.com 차단)
  if (trimmed.startsWith('/')) {
    return trimmed.startsWith('//') ? null : trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * 날짜 문자열을 검증하고 ISO UTC 문자열로 정규화합니다.
 * 빈 값은 '' 반환, 잘못된 날짜 문자열은 null 반환.
 */
export function normalizePopupDate(raw: unknown): string | null {
  if (raw === undefined || raw === null) return '';
  if (typeof raw !== 'string') return null;

  const trimmed = raw.trim();
  if (!trimmed) return '';

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

/**
 * 저장된 ISO 날짜 문자열을 <input type="datetime-local"> 용 로컬 시간 문자열(YYYY-MM-DDTHH:mm)로 변환합니다.
 */
export function toLocalDateTimeInputValue(isoString?: string): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const pad = (n: number) => String(n).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

/**
 * 현재 시각이 팝업 게시 기간(startDate ~ endDate) 내에 있는지 검사합니다.
 * 손상된 날짜 형식은 안전을 위해 노출 제외(false)로 처리합니다.
 */
export function isPopupWithinPeriod(
  popup: { startDate?: string; endDate?: string },
  now: Date = new Date()
): boolean {
  if (popup.startDate) {
    const start = new Date(popup.startDate);
    if (Number.isNaN(start.getTime()) || start > now) return false;
  }
  if (popup.endDate) {
    const end = new Date(popup.endDate);
    if (Number.isNaN(end.getTime()) || end < now) return false;
  }
  return true;
}

export interface ValidatedPopupFields {
  title?: string;
  badge?: PopupBadge;
  badgeColor?: string;
  content?: string[];
  imageUrl?: string;
  imageAlt?: string;
  linkUrl?: string;
  linkLabel?: string;
  startDate?: string;
  endDate?: string;
  isActive?: boolean;
}

/**
 * 팝업 생성(POST) 및 부분 수정(PUT) 요청 본문을 검증 및 정규화합니다.
 */
export function validatePopupInput(
  rawBody: unknown,
  options: { partial: boolean }
): { data?: ValidatedPopupFields; error?: string } {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { error: '잘못된 요청 형식입니다.' };
  }

  const body = rawBody as Record<string, unknown>;
  const data: ValidatedPopupFields = {};

  if (!options.partial || body.title !== undefined) {
    if (typeof body.title !== 'string' || !body.title.trim()) {
      return { error: '팝업 제목을 입력해주세요.' };
    }
    const title = body.title.trim();
    if (title.length > MAX_TITLE_LENGTH) {
      return { error: `팝업 제목은 ${MAX_TITLE_LENGTH}자 이하로 입력해주세요.` };
    }
    data.title = title;
  }

  if (!options.partial || body.badge !== undefined) {
    const badgeInput = body.badge ?? '안내';
    if (!isValidPopupBadge(badgeInput)) {
      return { error: '유효하지 않은 구분(배지) 값입니다.' };
    }
    data.badge = badgeInput;
    data.badgeColor = BADGE_COLOR_MAP[badgeInput];
  }

  if (!options.partial || body.content !== undefined) {
    if (body.content !== undefined && !Array.isArray(body.content)) {
      return { error: '본문 형식이 올바르지 않습니다.' };
    }
    const lines = Array.isArray(body.content) ? body.content : [];
    const normalizedLines: string[] = [];
    for (const line of lines.slice(0, MAX_CONTENT_LINES)) {
      if (typeof line !== 'string') {
        return { error: '본문 항목은 문자열이어야 합니다.' };
      }
      const trimmedLine = line.trim();
      if (trimmedLine) {
        normalizedLines.push(trimmedLine.slice(0, MAX_LINE_LENGTH));
      }
    }
    data.content = normalizedLines;
  }

  if (!options.partial || body.imageUrl !== undefined) {
    const safeImageUrl = sanitizePopupUrl(body.imageUrl);
    if (safeImageUrl === null) {
      return { error: '이미지 URL은 http://, https:// 또는 /로 시작하는 올바른 경로여야 합니다.' };
    }
    data.imageUrl = safeImageUrl;
  }

  if (!options.partial || body.imageAlt !== undefined) {
    if (body.imageAlt !== undefined && typeof body.imageAlt !== 'string') {
      return { error: '이미지 설명 형식이 올바르지 않습니다.' };
    }
    const alt = typeof body.imageAlt === 'string' ? body.imageAlt.trim() : '';
    data.imageAlt = alt.slice(0, MAX_ALT_LENGTH) || (data.title ? `${data.title} 포스터` : '공지사항 포스터');
  }

  if (!options.partial || body.linkUrl !== undefined) {
    const safeLinkUrl = sanitizePopupUrl(body.linkUrl);
    if (safeLinkUrl === null) {
      return { error: '이동 링크 URL은 http://, https:// 또는 /로 시작하는 올바른 경로여야 합니다.' };
    }
    data.linkUrl = safeLinkUrl;
  }

  if (!options.partial || body.linkLabel !== undefined) {
    if (body.linkLabel !== undefined && typeof body.linkLabel !== 'string') {
      return { error: '버튼 문구 형식이 올바르지 않습니다.' };
    }
    const label = typeof body.linkLabel === 'string' ? body.linkLabel.trim() : '';
    data.linkLabel = (label || '자세히 보기').slice(0, MAX_LABEL_LENGTH);
  }

  if (!options.partial || body.startDate !== undefined) {
    const startDate = normalizePopupDate(body.startDate);
    if (startDate === null) {
      return { error: '게시 시작일시 형식이 올바르지 않습니다.' };
    }
    data.startDate = startDate;
  }

  if (!options.partial || body.endDate !== undefined) {
    const endDate = normalizePopupDate(body.endDate);
    if (endDate === null) {
      return { error: '게시 종료일시 형식이 올바르지 않습니다.' };
    }
    data.endDate = endDate;
  }

  if (data.startDate && data.endDate && new Date(data.startDate) > new Date(data.endDate)) {
    return { error: '게시 종료일시는 시작일시보다 같거나 늦어야 합니다.' };
  }

  if (!options.partial || body.isActive !== undefined) {
    if (body.isActive !== undefined && typeof body.isActive !== 'boolean') {
      return { error: '활성화 여부 값이 올바르지 않습니다.' };
    }
    data.isActive = body.isActive !== undefined ? Boolean(body.isActive) : true;
  }

  return { data };
}
