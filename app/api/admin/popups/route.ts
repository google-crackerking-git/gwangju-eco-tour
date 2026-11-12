import { NextRequest, NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/admin-auth';
import { getFirebaseAdmin } from '@/lib/firebase-admin';
import type { PopupItem } from '@/types/popup';
import { BADGE_COLOR_MAP } from '@/types/popup';

export const dynamic = 'force-dynamic';

// GET — 관리자용 전체 팝업 목록 조회
export async function GET() {
  const isAuth = await getAdminSession();
  if (!isAuth) {
    return NextResponse.json({ success: false, error: '관리자 인증이 필요합니다.' }, { status: 401 });
  }

  try {
    const { db } = getFirebaseAdmin();
    const snapshot = await db.collection('popups').get();

    const popups: PopupItem[] = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...(doc.data() as Omit<PopupItem, 'id'>),
    }));

    // 최신 등록 순 정렬
    popups.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return NextResponse.json({ success: true, data: popups });
  } catch (error) {
    console.error('[Admin Popups GET Error]', error);
    return NextResponse.json({ success: false, error: '팝업 목록 조회 실패' }, { status: 500 });
  }
}

// POST — 신규 팝업 등록
export async function POST(request: NextRequest) {
  const isAuth = await getAdminSession();
  if (!isAuth) {
    return NextResponse.json({ success: false, error: '관리자 인증이 필요합니다.' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const {
      title,
      badge = '안내',
      content = [],
      imageUrl = '',
      imageAlt = '',
      linkUrl = '',
      linkLabel = '',
      startDate = '',
      endDate = '',
      isActive = true,
    } = body;

    if (!title?.trim()) {
      return NextResponse.json({ success: false, error: '팝업 제목을 입력해주세요.' }, { status: 400 });
    }

    const { db } = getFirebaseAdmin();
    const docRef = db.collection('popups').doc();

    const newPopup: Omit<PopupItem, 'id'> = {
      title: title.trim(),
      badge,
      badgeColor: BADGE_COLOR_MAP[badge as keyof typeof BADGE_COLOR_MAP] || 'bg-blue-600 text-white',
      content: Array.isArray(content)
        ? content.map((c: string) => c.trim()).filter(Boolean)
        : String(content).split('\n').map((c) => c.trim()).filter(Boolean),
      imageUrl: imageUrl?.trim() || '',
      imageAlt: imageAlt?.trim() || `${title} 포스터`,
      linkUrl: linkUrl?.trim() || '',
      linkLabel: linkLabel?.trim() || '',
      startDate: startDate || '',
      endDate: endDate || '',
      isActive: Boolean(isActive),
      createdAt: new Date().toISOString(),
    };

    await docRef.set(newPopup);

    return NextResponse.json({
      success: true,
      data: { id: docRef.id, ...newPopup },
    });
  } catch (error) {
    console.error('[Admin Popups POST Error]', error);
    return NextResponse.json({ success: false, error: '팝업 등록 실패' }, { status: 500 });
  }
}
