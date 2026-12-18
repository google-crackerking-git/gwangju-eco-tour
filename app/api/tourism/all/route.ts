import { NextRequest, NextResponse } from 'next/server';
import { fetchOdcloudAttractions, mergeOdcloudData } from '@/lib/odcloud';
import { fetchJnTourInfo, mergeJnTourData } from '@/lib/jntour';
import { fetchHeritagePlaces, mergeHeritageData } from '@/lib/heritage';
import { fetchHistorical518, mergeHistorical518 } from '@/lib/historical518';
import { fetchPathPlaces, mergePathData } from '@/lib/path';
import { fetchMarkets, mergeMarkets } from '@/lib/market';
import { fetchPetTourPlaces, mergePetTourData } from '@/lib/petTour';
import { applyCoordOverrides } from '@/lib/coord-overrides';

// 광주광역시(반경 20km) 전체 TourAPI 조회:
// 전남광주통합특별시 행정코드 개편(lDongRegnCd=12)으로 기존 areaCode=5가 누락되는 문제를 해결하기 위해
// 광주 중심좌표(35.1595, 126.8526) 기준 반경 20km locationBasedList2를 사용합니다.
const TOUR_API_BASE = 'https://apis.data.go.kr/B551011/KorService2/locationBasedList2';
const CONTENT_TYPES = [12, 14, 39, 32, 38]; // 관광지, 문화시설, 음식점, 숙박, 쇼핑
const GWANGJU_CENTER_LNG = '126.8526';
const GWANGJU_CENTER_LAT = '35.1595';
const GWANGJU_RADIUS = '20000';

export async function GET(request: NextRequest) {
  const rawKey = (process.env.TOUR_API_SERVICE_KEY || '').trim();
  const serviceKey = rawKey.includes('%') ? rawKey : encodeURIComponent(rawKey);

  if (!serviceKey) {
    return NextResponse.json({ success: false, error: 'API KEY missing' }, { status: 500 });
  }

  try {
    const [odcloudItems, jnTourItems, heritageItems, historical518Items, pathItems, marketItems, petItems, ...results] = await Promise.all([
      fetchOdcloudAttractions(),
      fetchJnTourInfo(),
      fetchHeritagePlaces(),
      fetchHistorical518(),
      fetchPathPlaces(),
      fetchMarkets(),
      fetchPetTourPlaces(),
      ...CONTENT_TYPES.map(async (contentTypeId) => {
        const apiUrl =
          `${TOUR_API_BASE}?serviceKey=${serviceKey}` +
          `&numOfRows=500&pageNo=1&MobileOS=ETC&MobileApp=GwangjuEcoTour&_type=json` +
          `&mapX=${GWANGJU_CENTER_LNG}&mapY=${GWANGJU_CENTER_LAT}&radius=${GWANGJU_RADIUS}` +
          `&contentTypeId=${contentTypeId}`;

        const response = await fetch(apiUrl, {
          next: { revalidate: 86400 }, // 24시간 캐시
        });

        if (!response.ok) return [];

        const data = await response.json();
        const items = data?.response?.body?.items?.item ?? [];
        const itemArray = Array.isArray(items) ? items : items ? [items] : [];

        return itemArray.map((item: any) => ({
          contentId: String(item.contentid ?? ''),
          contentTypeId,
          title: String(item.title ?? ''),
          addr1: String(item.addr1 ?? ''),
          addr2: String(item.addr2 ?? ''),
          firstimage: String(item.firstimage ?? ''),
          firstimage2: String(item.firstimage2 ?? ''),
          mapx: parseFloat(String(item.mapx ?? '0')),
          mapy: parseFloat(String(item.mapy ?? '0')),
          tel: String(item.tel ?? ''),
        }));
      }),
    ]);

    let allPlaces = results.flat();
    allPlaces = mergeOdcloudData(allPlaces, odcloudItems);
    allPlaces = mergeJnTourData(allPlaces, jnTourItems);
    allPlaces = mergeHeritageData(allPlaces, heritageItems);
    allPlaces = mergeHistorical518(allPlaces, historical518Items);
    allPlaces = mergePathData(allPlaces, pathItems);
    allPlaces = mergeMarkets(allPlaces, marketItems);
    allPlaces = mergePetTourData(allPlaces, petItems);

    // Filter out items without coordinates & apply verified coordinate overrides
    allPlaces = applyCoordOverrides(allPlaces.filter((p: any) => p.mapx && p.mapy));

    return NextResponse.json({ success: true, data: allPlaces });
  } catch (error) {
    console.error('[Tourism All API Error]', error);
    return NextResponse.json({ success: false, error: '관광지 전체 정보를 불러오는데 실패했습니다.' }, { status: 500 });
  }
}
