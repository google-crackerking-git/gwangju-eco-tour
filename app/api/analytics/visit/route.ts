// 방문자 수 집계 및 사이버 범죄 예방용 접속 IP 로그 저장 API
// - 동일 IP는 한국시간(KST) 기준 하루 1회만 방문으로 집계
// - 접속 IP 로그는 수집일로부터 6개월(180일) 보관 후 자동 파기 (Firestore TTL 호환 expiresAt + 서버 자동 정리)

import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getFirebaseAdmin } from '@/lib/firebase-admin';

const RETENTION_DAYS = 180; // 6개월
const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000; // 인스턴스당 6시간마다 최대 1회 만료 로그 정리

let lastCleanupAt = 0;

function getKstDateString(now = new Date()): string {
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(kst.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function extractClientIp(request: NextRequest): string {
  const xff = request.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown';
}

async function purgeExpiredVisitLogs(db: FirebaseFirestore.Firestore) {
  const nowMs = Date.now();
  if (nowMs - lastCleanupAt < CLEANUP_INTERVAL_MS) return;
  lastCleanupAt = nowMs;

  try {
    const nowTs = Timestamp.fromMillis(nowMs);
    const expiredSnap = await db
      .collection('visit_logs')
      .where('expiresAt', '<=', nowTs)
      .limit(100)
      .get();

    if (expiredSnap.empty) return;

    const batch = db.batch();
    expiredSnap.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
  } catch (err) {
    console.error('[Visit Log Cleanup Error]', err);
  }
}

export async function GET() {
  try {
    const { db } = getFirebaseAdmin();
    const kstDate = getKstDateString();

    const [summaryDoc, dailyDoc] = await Promise.all([
      db.collection('analytics').doc('summary').get(),
      db.collection('analytics').doc(`daily_${kstDate}`).get(),
    ]);

    const totalVisits = Number(summaryDoc.data()?.totalVisits ?? 0);
    const todayVisits = Number(dailyDoc.data()?.count ?? 0);

    return NextResponse.json({
      success: true,
      data: { totalVisits, todayVisits, date: kstDate },
    });
  } catch (error) {
    console.error('[Visit Stats GET Error]', error);
    return NextResponse.json(
      { success: false, error: '방문자 수를 불러오지 못했습니다.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db } = getFirebaseAdmin();
    const kstDate = getKstDateString();
    const ip = extractClientIp(request);
    const userAgent = (request.headers.get('user-agent') || '').slice(0, 200);
    const ipHash = crypto.createHash('sha256').update(ip).digest('hex').slice(0, 20);

    const logDocRef = db.collection('visit_logs').doc(`${kstDate}_${ipHash}`);
    const summaryRef = db.collection('analytics').doc('summary');
    const dailyRef = db.collection('analytics').doc(`daily_${kstDate}`);

    const nowMs = Date.now();
    const createdAt = Timestamp.fromMillis(nowMs);
    const expiresAt = Timestamp.fromMillis(nowMs + RETENTION_MS);

    const result = await db.runTransaction(async (tx) => {
      const [logSnap, summarySnap, dailySnap] = await Promise.all([
        tx.get(logDocRef),
        tx.get(summaryRef),
        tx.get(dailyRef),
      ]);

      const currentTotal = Number(summarySnap.data()?.totalVisits ?? 0);
      const currentToday = Number(dailySnap.data()?.count ?? 0);

      if (logSnap.exists) {
        // 동일 IP 당일 재방문 — 카운트 증가 없이 현재 수치 반환
        return {
          totalVisits: currentTotal,
          todayVisits: currentToday,
          counted: false,
        };
      }

      tx.set(logDocRef, {
        ip,
        ipHash,
        date: kstDate,
        userAgent,
        createdAt,
        expiresAt,
      });

      tx.set(
        summaryRef,
        {
          totalVisits: FieldValue.increment(1),
          updatedAt: createdAt,
        },
        { merge: true }
      );

      tx.set(
        dailyRef,
        {
          date: kstDate,
          count: FieldValue.increment(1),
          updatedAt: createdAt,
        },
        { merge: true }
      );

      return {
        totalVisits: currentTotal + 1,
        todayVisits: currentToday + 1,
        counted: true,
      };
    });

    // 6개월(180일) 경과 만료 IP 로그 주기적 자동 삭제 (비동기)
    void purgeExpiredVisitLogs(db);

    return NextResponse.json({
      success: true,
      data: {
        totalVisits: result.totalVisits,
        todayVisits: result.todayVisits,
        date: kstDate,
      },
    });
  } catch (error) {
    console.error('[Visit Stats POST Error]', error);
    return NextResponse.json(
      { success: false, error: '방문자 집계 처리 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}
