// 광주광역시 축제·행사 정보 조회 API Route (한국관광공사 TourAPI KorService2/searchFestival2)

import { NextResponse } from 'next/server';

const FESTIVAL_API_URL = 'https://apis.data.go.kr/B551011/KorService2/searchFestival2';
// 전남광주통합특별시 법정동 시도코드(12)로 조회 후 광주 권역(반경 25km) 축제·행사를 우선 필터링
const LDONG_REGN_CD = '12';
const GWANGJU_CENTER_LAT = 35.1595;
const GWANGJU_CENTER_LNG = 126.8526;
const GWANGJU_MAX_RADIUS_M = 25000;
const MOBILE_APP = 'GwangjuEcoTour';

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371e3;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dp / 2) * Math.sin(dp / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface FestivalItem {
  contentId: string;
  title: string;
  addr1: string;
  eventStartDate: string;
  eventEndDate: string;
  firstimage: string;
  mapx: number;
  mapy: number;
  tel: string;
}

function formatYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

export async function GET() {
  const rawKey = (process.env.TOUR_API_SERVICE_KEY || '').trim();
  const serviceKey = rawKey.includes('%') ? rawKey : encodeURIComponent(rawKey);

  if (!serviceKey) {
    return NextResponse.json({ success: false, error: 'API KEY missing' }, { status: 500 });
  }

  try {
    // 진행 중·예정 및 최근 60일 이내 광주 대표 축제·행사 조회
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 60);
    const todayYmd = formatYmd(new Date());

    const apiUrl =
      `${FESTIVAL_API_URL}?serviceKey=${serviceKey}` +
      `&MobileOS=ETC&MobileApp=${MOBILE_APP}&_type=json` +
      `&lDongRegnCd=${LDONG_REGN_CD}&eventStartDate=${formatYmd(startDate)}` +
      `&numOfRows=100&pageNo=1`;

    const res = await fetch(apiUrl, {
      next: { revalidate: 21600 }, // 6시간 캐시
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      throw new Error(`Festival API error: ${res.status}`);
    }

    const json = await res.json();
    const rawItems = json?.response?.body?.items?.item ?? [];
    const list = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];

    const allInGwangju: FestivalItem[] = list
      .map((item: Record<string, unknown>): FestivalItem => ({
        contentId: String(item.contentid ?? '').trim(),
        title: String(item.title ?? '').trim(),
        addr1: String(item.addr1 ?? '').trim(),
        eventStartDate: String(item.eventstartdate ?? '').trim(),
        eventEndDate: String(item.eventenddate ?? '').trim(),
        firstimage: String(item.firstimage ?? '').trim(),
        mapx: parseFloat(String(item.mapx ?? '0')),
        mapy: parseFloat(String(item.mapy ?? '0')),
        tel: String(item.tel ?? '').trim(),
      }))
      .filter(
        (f: FestivalItem) =>
          f.contentId &&
          f.title &&
          Number.isFinite(f.mapx) &&
          Number.isFinite(f.mapy) &&
          f.mapx !== 0 &&
          f.mapy !== 0 &&
          haversineMeters(GWANGJU_CENTER_LAT, GWANGJU_CENTER_LNG, f.mapy, f.mapx) <= GWANGJU_MAX_RADIUS_M
      );

    // 진행 중이거나 예정된 축제를 우선 표시하고, 비수기에는 최근 60일 이내 광주 축제를 함께 안내
    const activeOrUpcoming = allInGwangju.filter(
      (f) => !f.eventEndDate || f.eventEndDate >= todayYmd
    );
    const festivals = (activeOrUpcoming.length > 0 ? activeOrUpcoming : allInGwangju).sort(
      (a, b) => b.eventStartDate.localeCompare(a.eventStartDate)
    );

    return NextResponse.json(
      { success: true, data: festivals },
      { headers: { 'Cache-Control': 'public, max-age=1800, s-maxage=21600' } }
    );
  } catch (error) {
    console.error('[Festivals API Error]', error);
    return NextResponse.json({ success: true, data: [] });
  }
}
