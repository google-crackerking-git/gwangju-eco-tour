// 광주광역시 전체 버스 정류소 목록 조회 API Route
// 광주광역시 BIS API(stationInfo)를 서버에서 호출해 24시간 캐시합니다.

import { NextRequest, NextResponse } from 'next/server';
import type { BusStationSummary } from '@/types';
import { GWANGJU_SUBWAY_LINE1 } from '@/data/subway-stations';

const BIS_BASE_URL = 'http://apis.data.go.kr/6290000/gj_bis';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24시간

// 광주 BIS stationInfo API에 섞여 내려오는 도시철도 1호선 20개 역사 ID (ARS_ID 없음)
const SUBWAY_NODE_IDS = new Set([
  '1274', '1277', '1298', '1317', '1325', '1335', '1339', '1341', '1345', '1346',
  '1347', '1348', '1355', '1356', '1362', '1363', '1364', '1380', '1386', '1387',
]);

const SUBWAY_STATION_NAMES = new Set(
  GWANGJU_SUBWAY_LINE1.map((s) => s.stationName.replace(/[·\s]/g, '').replace(/역$/, ''))
);

function isSubwayStationRecord(station: BusStationSummary): boolean {
  if (SUBWAY_NODE_IDS.has(station.nodeId)) return true;
  if (!station.arsId && station.nodeName.endsWith('역')) {
    const normalized = station.nodeName.replace(/[·\s]/g, '').replace(/역$/, '');
    if (SUBWAY_STATION_NAMES.has(normalized)) return true;
  }
  return false;
}

let cachedStations: BusStationSummary[] | null = null;
let cacheExpiresAt = 0;

export async function GET(request: NextRequest) {
  const rawKey = (process.env.BUS_API_SERVICE_KEY || '').trim();
  const serviceKey = rawKey.includes('%') ? rawKey : encodeURIComponent(rawKey);

  if (!serviceKey) {
    return NextResponse.json(
      { success: false, error: 'BUS_API_SERVICE_KEY 환경변수가 설정되지 않았습니다.' },
      { status: 500 }
    );
  }

  const query = (request.nextUrl.searchParams.get('q') ?? '').trim().toLowerCase();

  try {
    let stationList: BusStationSummary[] = [];

    if (cachedStations && cacheExpiresAt > Date.now()) {
      stationList = cachedStations;
    } else {
      const apiUrl = `${BIS_BASE_URL}/stationInfo?serviceKey=${serviceKey}&resultType=json`;
      const response = await fetch(apiUrl, {
        next: { revalidate: 86400 },
        signal: AbortSignal.timeout(10000),
      });

      if (response.status === 429) {
        return NextResponse.json(
          {
            success: false,
            quotaExceeded: true,
            error: '일일 버스 정보 API 호출 한도를 초과했습니다.',
          },
          { status: 429 }
        );
      }

      if (!response.ok) {
        throw new Error(`BIS API 응답 오류: ${response.status}`);
      }

      const rawText = await response.text();
      let data: any;
      try {
        data = JSON.parse(rawText);
      } catch {
        if (rawText.includes('LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR') || rawText.includes('returnReasonCode>22<')) {
          return NextResponse.json(
            {
              success: false,
              quotaExceeded: true,
              error: '일일 버스 정보 API 호출 한도를 초과했습니다.',
            },
            { status: 429 }
          );
        }
        throw new Error('BIS 정류소 API JSON 파싱 실패');
      }

      if (String(data?.OpenAPI_ServiceResponse?.cmmMsgHeader?.returnReasonCode) === '22') {
        return NextResponse.json(
          {
            success: false,
            quotaExceeded: true,
            error: '일일 버스 정보 API 호출 한도를 초과했습니다.',
          },
          { status: 429 }
        );
      }

      let rawItems =
        data?.RESPONSE?.STATION_LIST?.ITEM ??
        data?.STATION_LIST?.ITEM ??
        data?.STATION_LIST ??
        [];

      if (!Array.isArray(rawItems)) {
        rawItems = rawItems ? [rawItems] : [];
      }

      stationList = rawItems
        .map((item: Record<string, unknown>): BusStationSummary => ({
          nodeId: String(item.BUSSTOP_ID ?? '').trim(),
          nodeName: String(item.BUSSTOP_NAME ?? '').trim(),
          arsId: String(item.ARS_ID ?? '').trim(),
          lat: parseFloat(String(item.LATITUDE ?? '0')),
          lng: parseFloat(String(item.LONGITUDE ?? '0')),
          nextStop: String(item.NEXT_BUSSTOP ?? '').trim() || undefined,
        }))
        .filter(
          (s: BusStationSummary) =>
            s.nodeId &&
            s.nodeName &&
            Number.isFinite(s.lat) &&
            Number.isFinite(s.lng) &&
            s.lat !== 0 &&
            s.lng !== 0 &&
            !isSubwayStationRecord(s)
        );

      cachedStations = stationList;
      cacheExpiresAt = Date.now() + CACHE_TTL_MS;
    }

    const result = query
      ? stationList.filter(
          (s) =>
            s.nodeName.toLowerCase().includes(query) ||
            s.arsId.toLowerCase().includes(query) ||
            s.nodeId.toLowerCase() === query
        )
      : stationList;

    return NextResponse.json(
      { success: true, data: result },
      { headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' } }
    );
  } catch (error) {
    console.error('[Bus Stations API Error]', error);
    return NextResponse.json(
      { success: false, error: '버스 정류장 목록을 불러오는데 실패했습니다.' },
      { status: 500 }
    );
  }
}
