import { NextRequest, NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/admin-auth';
import { getFirebaseAdmin } from '@/lib/firebase-admin';
import type { PopupItem } from '@/types/popup';
import { BADGE_COLOR_MAP } from '@/types/popup';

// PUT — 팝업 정보 수정 및 활성화/비활성화 토글
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const isAuth = await getAdminSession();
  if (!isAuth) {
    return NextResponse.json({ success: false, error: '관리자 인증이 필요합니다.' }, { status: 401 });
  }

  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ success: false, error: '팝업 ID가 필요합니다.' }, { status: 400 });
    }

    const body = await request.json();
    const { db } = getFirebaseAdmin();
    const docRef = db.collection('popups').doc(id);
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      return NextResponse.json({ success: false, error: '존재하지 않는 팝업입니다.' }, { status: 404 });
    }

    const updateData: Partial<PopupItem> = {
      updatedAt: new Date().toISOString(),
    };

    if (body.title !== undefined) updateData.title = String(body.title).trim();
    if (body.badge !== undefined) {
      updateData.badge = body.badge;
      updateData.badgeColor = BADGE_COLOR_MAP[body.badge as keyof typeof BADGE_COLOR_MAP] || 'bg-blue-600 text-white';
    }
    if (body.content !== undefined) {
      updateData.content = Array.isArray(body.content)
        ? body.content.map((c: string) => c.trim()).filter(Boolean)
        : String(body.content).split('\n').map((c) => c.trim()).filter(Boolean);
    }
    if (body.imageUrl !== undefined) updateData.imageUrl = String(body.imageUrl).trim();
    if (body.imageAlt !== undefined) updateData.imageAlt = String(body.imageAlt).trim();
    if (body.linkUrl !== undefined) updateData.linkUrl = String(body.linkUrl).trim();
    if (body.linkLabel !== undefined) updateData.linkLabel = String(body.linkLabel).trim();
    if (body.startDate !== undefined) updateData.startDate = body.startDate;
    if (body.endDate !== undefined) updateData.endDate = body.endDate;
    if (body.isActive !== undefined) updateData.isActive = Boolean(body.isActive);

    await docRef.update(updateData);

    return NextResponse.json({ success: true, data: { id, ...updateData } });
  } catch (error) {
    console.error('[Admin Popups PUT Error]', error);
    return NextResponse.json({ success: false, error: '팝업 수정 실패' }, { status: 500 });
  }
}

// DELETE — 팝업 삭제
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const isAuth = await getAdminSession();
  if (!isAuth) {
    return NextResponse.json({ success: false, error: '관리자 인증이 필요합니다.' }, { status: 401 });
  }

  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ success: false, error: '팝업 ID가 필요합니다.' }, { status: 400 });
    }

    const { db } = getFirebaseAdmin();
    const docRef = db.collection('popups').doc(id);
    await docRef.delete();

    return NextResponse.json({ success: true, message: '팝업이 삭제되었습니다.' });
  } catch (error) {
    console.error('[Admin Popups DELETE Error]', error);
    return NextResponse.json({ success: false, error: '팝업 삭제 실패' }, { status: 500 });
  }
}
