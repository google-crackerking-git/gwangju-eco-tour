import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getAdminSession } from '@/lib/admin-auth';
import { getFirebaseAdmin } from '@/lib/firebase-admin';
import { POPUPS_CACHE_TAG } from '@/lib/popups';
import { validatePopupInput } from '@/lib/popup-utils';
import type { PopupItem } from '@/types/popup';

export const dynamic = 'force-dynamic';

// GET — 관리자: 전체 팝업 목록 조회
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

    // 최신 등록순으로 정렬
    popups.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return NextResponse.json({ success: true, data: popups });
  } catch (error) {
    console.error('[Admin Popups GET Error]', error);
    return NextResponse.json({ success: false, error: '팝업 목록 조회 실패' }, { status: 500 });
  }
}

// POST — 관리자: 새 팝업 등록
export async function POST(request: NextRequest) {
  const isAuth = await getAdminSession();
  if (!isAuth) {
    return NextResponse.json({ success: false, error: '관리자 인증이 필요합니다.' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: '잘못된 JSON 요청입니다.' }, { status: 400 });
  }

  const { data: validated, error: validationError } = validatePopupInput(body, { partial: false });
  if (validationError || !validated) {
    return NextResponse.json(
      { success: false, error: validationError || '입력값이 올바르지 않습니다.' },
      { status: 400 }
    );
  }

  try {
    const { db } = getFirebaseAdmin();
    const docRef = db.collection('popups').doc();
    const now = new Date().toISOString();

    const newPopup: PopupItem = {
      id: docRef.id,
      title: validated.title!,
      badge: validated.badge!,
      badgeColor: validated.badgeColor!,
      content: validated.content ?? [],
      imageUrl: validated.imageUrl ?? '',
      imageAlt: validated.imageAlt ?? `${validated.title} 포스터`,
      linkUrl: validated.linkUrl ?? '',
      linkLabel: validated.linkLabel ?? '자세히 보기',
      startDate: validated.startDate ?? '',
      endDate: validated.endDate ?? '',
      isActive: validated.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    };

    await docRef.set(newPopup);
    revalidateTag(POPUPS_CACHE_TAG, { expire: 0 });

    return NextResponse.json({ success: true, data: newPopup });
  } catch (error) {
    console.error('[Admin Popups POST Error]', error);
    return NextResponse.json({ success: false, error: '팝업 등록에 실패했습니다.' }, { status: 500 });
  }
}
