import { unstable_cache } from 'next/cache';
import { getFirebaseAdmin } from '@/lib/firebase-admin';
import type { PopupItem } from '@/types/popup';

export const POPUPS_CACHE_TAG = 'popups';

/**
 * 활성 상태(isActive === true)인 팝업 목록을 Firestore에서 조회하고 서버 캐시에 저장합니다.
 * 관리자 등록/수정/삭제 시 revalidateTag(POPUPS_CACHE_TAG, { expire: 0 })로 즉시 무효화됩니다.
 */
export const getCachedActivePopups = unstable_cache(
  async (): Promise<PopupItem[]> => {
    const { db } = getFirebaseAdmin();
    const snapshot = await db
      .collection('popups')
      .where('isActive', '==', true)
      .get();

    const items: PopupItem[] = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...(doc.data() as Omit<PopupItem, 'id'>),
    }));

    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return items;
  },
  ['active-popups-list'],
  {
    tags: [POPUPS_CACHE_TAG],
    revalidate: 300, // 최대 5분마다 자동 갱신
  }
);
