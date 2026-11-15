// 즐겨찾기 CRUD API Route
// Firebase Admin SDK를 통해 Firestore에 접근합니다.
// 클라이언트는 Firebase에 직접 접근하지 않습니다.

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { getFirebaseAdmin } from '@/lib/firebase-admin';
import type { FavoritePlace, TourismContentType } from '@/types';

const VALID_CONTENT_TYPES: TourismContentType[] = [12, 14, 39, 32, 38];
function toContentType(value: unknown): TourismContentType {
  const num = Number(value);
  return VALID_CONTENT_TYPES.includes(num as TourismContentType)
    ? (num as TourismContentType)
    : 12;
}

export const dynamic = 'force-dynamic';

// GET — 즐겨찾기 목록 조회
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: '로그인이 필요합니다.' }, { status: 401 });
  }

  try {
    const { db } = getFirebaseAdmin();
    const snapshot = await db
      .collection('favorites')
      .doc(session.user.id)
      .collection('places')
      .orderBy('savedAt', 'desc')
      .get();

    const favorites: FavoritePlace[] = snapshot.docs.map((doc) => ({
      placeId: doc.id,
      ...(doc.data() as Omit<FavoritePlace, 'placeId'>),
    }));

    return NextResponse.json({ success: true, data: favorites });
  } catch (error) {
    console.error('[Favorites GET Error]', error);
    return NextResponse.json({ success: false, error: '즐겨찾기 목록 조회 실패' }, { status: 500 });
  }
}

// POST — 즐겨찾기 추가
export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: '로그인이 필요합니다.' }, { status: 401 });
  }

  try {
    const body: Omit<FavoritePlace, 'savedAt'> = await request.json();
    if (
      typeof body?.placeId !== 'string' ||
      !body.placeId.trim() ||
      body.placeId.length > 128 ||
      body.placeId.includes('/') ||
      typeof body.title !== 'string' ||
      !body.title.trim()
    ) {
      return NextResponse.json({ success: false, error: '유효하지 않은 장소 정보입니다.' }, { status: 400 });
    }

    const { db } = getFirebaseAdmin();

    const placeData: Omit<FavoritePlace, 'placeId'> = {
      title: body.title.trim(),
      contentTypeId: toContentType(body.contentTypeId),
      mapX: Number(body.mapX) || 0,
      mapY: Number(body.mapY) || 0,
      firstimage: typeof body.firstimage === 'string' ? body.firstimage : '',
      nearestStop: typeof body.nearestStop === 'string' ? body.nearestStop : '',
      savedAt: new Date().toISOString(),
    };

    await db
      .collection('favorites')
      .doc(session.user.id)
      .collection('places')
      .doc(body.placeId.trim())
      .set(placeData);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[Favorites POST Error]', error);
    return NextResponse.json({ success: false, error: '즐겨찾기 추가 실패' }, { status: 500 });
  }
}

// DELETE — 즐겨찾기 삭제
export async function DELETE(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: '로그인이 필요합니다.' }, { status: 401 });
  }

  try {
    const { placeId } = await request.json();
    if (typeof placeId !== 'string' || !placeId.trim() || placeId.length > 128 || placeId.includes('/')) {
      return NextResponse.json({ success: false, error: '유효하지 않은 placeId입니다.' }, { status: 400 });
    }

    const { db } = getFirebaseAdmin();

    await db
      .collection('favorites')
      .doc(session.user.id)
      .collection('places')
      .doc(placeId.trim())
      .delete();

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[Favorites DELETE Error]', error);
    return NextResponse.json({ success: false, error: '즐겨찾기 삭제 실패' }, { status: 500 });
  }
}
