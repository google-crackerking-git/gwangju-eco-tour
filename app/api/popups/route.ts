import { NextResponse } from 'next/server';
import { getFirebaseAdmin } from '@/lib/firebase-admin';
import type { PopupItem } from '@/types/popup';

export const dynamic = 'force-dynamic';

// GET — 현재 게시 중인(활성화 및 유효 기간 내) 팝업 조회 (공개 API)
export async function GET() {
  try {
    const { db } = getFirebaseAdmin();
    const snapshot = await db
      .collection('popups')
      .where('isActive', '==', true)
      .get();

    const now = new Date();
    const activePopups: PopupItem[] = [];

    snapshot.docs.forEach((doc) => {
      const data = doc.data() as Omit<PopupItem, 'id'>;
      // 시작일시 검사
      if (data.startDate && new Date(data.startDate) > now) return;
      // 종료일시 검사
      if (data.endDate && new Date(data.endDate) < now) return;

      activePopups.push({
        id: doc.id,
        ...data,
      });
    });

    // 최신 등록 순으로 정렬
    activePopups.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return NextResponse.json({
      success: true,
      data: activePopups[0] || null, // 대표 활성 팝업
      list: activePopups,            // 유효 팝업 전체 목록
    });
  } catch (error) {
    console.error('[Public Popups GET Error]', error);
    // 에러 발생 시에도 메인 화면이 깨지지 않도록 빈 데이터 반환
    return NextResponse.json({ success: true, data: null, list: [] });
  }
}
