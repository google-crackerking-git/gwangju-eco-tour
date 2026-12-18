// 광주광역시 축제·행사 정보 조회 API Route (한국관광공사 TourAPI KorService2/searchFestival2)

import { NextResponse } from 'next/server';

const FESTIVAL_API_URL = 'https://apis.data.go.kr/B551011/KorService2/searchFestival2';
const AREA_CODE = '5'; // 광주광역시
const MOBILE_APP = 'GwangjuEcoTour';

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
    // 진행 중이거나 다가오는 광주 축제·행사를 포함하기 위해 30일 전부터 조회
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 30);
    const todayYmd = formatYmd(new Date());

    const url = new URL(FESTIVAL_API_URL);
    url.searchParams.set('serviceKey', serviceKey);
    url.searchParams.set('MobileOS', 'ETC');
    url.searchParams.set('MobileApp', MOBILE_APP);
    url.searchParams.set('_type', 'json');
    url.searchParams.set('areaCode', AREA_CODE);
    url.searchParams.set('eventStartDate', formatYmd(startDate));
    url.searchParams.set('numOfRows', '50');
    url.searchParams.set('pageNo', '1');

    const res = await fetch(url.toString(), {
      next: { revalidate: 21600 }, // 6시간 캐시
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      throw new Error(`Festival API error: ${res.status}`);
    }

    const json = await res.json();
    const rawItems = json?.response?.body?.items?.item ?? [];
    const list = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];

    const festivals: FestivalItem[] = list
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
          (!f.eventEndDate || f.eventEndDate >= todayYmd)
      )
      .sort((a: FestivalItem, b: FestivalItem) => a.eventStartDate.localeCompare(b.eventStartDate));

    return NextResponse.json(
      { success: true, data: festivals },
      { headers: { 'Cache-Control': 'public, max-age=1800, s-maxage=21600' } }
    );
  } catch (error) {
    console.error('[Festivals API Error]', error);
    return NextResponse.json({ success: true, data: [] });
  }
}
