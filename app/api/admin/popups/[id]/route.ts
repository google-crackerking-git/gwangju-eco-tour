import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getAdminSession } from '@/lib/admin-auth';
import { getFirebaseAdmin } from '@/lib/firebase-admin';
import { POPUPS_CACHE_TAG } from '@/lib/popups';
import { validatePopupInput } from '@/lib/popup-utils';
import type { PopupItem } from '@/types/popup';

function isValidDocId(id: string): boolean {
  return Boolean(id && id.length <= 128 && !id.includes('/'));
}

// PUT — 팝업 정보 수정 및 활성화/비활성화 토글
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

  const { data: validated, error: validationError } = validatePopupInput(body, { partial: true });
  if (validationError || !validated) {
    return NextResponse.json(
      { success: false, error: validationError || '입력값이 올바르지 않습니다.' },
      { status: 400 }
    );
  }

  try {
    const { id } = await params;
    if (!isValidDocId(id)) {
      return NextResponse.json({ success: false, error: '유효하지 않은 팝업 ID입니다.' }, { status: 400 });
    }

    const { db } = getFirebaseAdmin();
    const docRef = db.collection('popups').doc(id);
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      return NextResponse.json({ success: false, error: '존재하지 않는 팝업입니다.' }, { status: 404 });
    }

    const existing = docSnap.data() as PopupItem;
    const effectiveStart = validated.startDate !== undefined ? validated.startDate : existing.startDate;
    const effectiveEnd = validated.endDate !== undefined ? validated.endDate : existing.endDate;

    if (effectiveStart && effectiveEnd && new Date(effectiveStart) > new Date(effectiveEnd)) {
      return NextResponse.json(
        { success: false, error: '게시 종료일시는 시작일시보다 같거나 늦어야 합니다.' },
        { status: 400 }
      );
    }

    const updateData: Partial<PopupItem> = {
      ...validated,
      updatedAt: new Date().toISOString(),
    };

    await docRef.update(updateData);
    revalidateTag(POPUPS_CACHE_TAG, { expire: 0 });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[Admin Popups PUT Error]', error);
    return NextResponse.json({ success: false, error: '팝업 수정에 실패했습니다.' }, { status: 500 });
  }
}

// DELETE — 팝업 삭제
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const isAuth = await getAdminSession();
  if (!isAuth) {
    return NextResponse.json({ success: false, error: '관리자 인증이 필요합니다.' }, { status: 401 });
  }

  try {
    const { id } = await params;
    if (!isValidDocId(id)) {
      return NextResponse.json({ success: false, error: '유효하지 않은 팝업 ID입니다.' }, { status: 400 });
    }

    const { db } = getFirebaseAdmin();
    const docRef = db.collection('popups').doc(id);
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      return NextResponse.json({ success: false, error: '존재하지 않는 팝업입니다.' }, { status: 404 });
    }

    await docRef.delete();
    revalidateTag(POPUPS_CACHE_TAG, { expire: 0 });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[Admin Popups DELETE Error]', error);
    return NextResponse.json({ success: false, error: '팝업 삭제에 실패했습니다.' }, { status: 500 });
  }
}
