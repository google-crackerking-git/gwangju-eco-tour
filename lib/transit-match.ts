// 광주 대중교통 정류장 ↔ 관광지 양방향 진입 매칭 유틸리티
// 단순 직선거리(Haversine)만 사용할 때 대형 공원·유원지·박물관의 뒷문/담장 너머 정류장이 선택되거나
// 정문 정류장 클릭 시 부지 안쪽 관광지가 300m 밖으로 누락되는 문제를 전 구간에서 일관되게 해결합니다.

import type { BusStationSummary, SelectedStop, SubwayStation, TourismPlace } from '@/types';

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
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

// 관광지명과 실제 정문 정류장명이 다른 대표 대형 시설/랜드마크 별칭 매핑
const LANDMARK_STOP_ALIASES: Array<{ placePattern: RegExp; stopKeywords: string[] }> = [
  { placePattern: /패밀리랜드|우치공원/, stopKeywords: ['우치공원'] },
  { placePattern: /증심사/, stopKeywords: ['증심사'] },
  { placePattern: /원효사/, stopKeywords: ['원효사'] },
  { placePattern: /국립광주박물관/, stopKeywords: ['국립광주박물관', '박물관'] },
  { placePattern: /광주시립미술관|중외공원|광주역사민속박물관/, stopKeywords: ['문화예술회관', '비엔날레', '중외공원'] },
  { placePattern: /비엔날레/, stopKeywords: ['비엔날레'] },
  { placePattern: /국립아시아문화전당|5[·.]?18\s*민주광장/, stopKeywords: ['문화전당'] },
  { placePattern: /펭귄마을|양림/, stopKeywords: ['양림', '기독병원'] },
  { placePattern: /송정역시장/, stopKeywords: ['광주송정역', '송정역'] },
  { placePattern: /챔피언스필드|무등경기장/, stopKeywords: ['챔피언스필드', '무등경기장'] },
  { placePattern: /월드컵경기장/, stopKeywords: ['월드컵경기장'] },
  { placePattern: /김대중컨벤션센터/, stopKeywords: ['김대중컨벤션센터'] },
  { placePattern: /지산유원지/, stopKeywords: ['지산유원지', '무등산파크'] },
  { placePattern: /호수생태원|광주호/, stopKeywords: ['호수생태원', '충효'] },
  { placePattern: /5[·.]?18\s*기념공원/, stopKeywords: ['5·18기념공원', '5.18기념공원', '상무시민공원'] },
  { placePattern: /풍암호수/, stopKeywords: ['풍암호수', '풍암저수지'] },
];

const GENERIC_TOKENS = new Set([
  '광주',
  '광주광역시',
  '전남광주통합특별시',
  '동구',
  '서구',
  '남구',
  '북구',
  '광산구',
  '공원',
  '광장',
  '센터',
  '거리',
  '마을',
  '시장',
  '입구',
  '사거리',
  '오거리',
  '삼거리',
  '주차장',
]);

export interface PlaceTokens {
  strong: string[]; // 관광지 고유 명칭 및 공식 진입 정류장 별칭
  roadOrArea: string[]; // 도로명·지명 기반 보조 토큰 (예: 우치로 -> 우치)
}

export function extractPlaceTokens(place: Pick<TourismPlace, 'title' | 'addr1'>): PlaceTokens {
  const strong: string[] = [];
  const roadOrArea: string[] = [];

  for (const rule of LANDMARK_STOP_ALIASES) {
    if (rule.placePattern.test(place.title) || rule.placePattern.test(place.addr1 || '')) {
      strong.push(...rule.stopKeywords);
    }
  }

  const titleParts = place.title
    .replace(/\[[^\]]*\]/g, ' ')
    .split(/[\s·\-()\/,]+/)
    .map((w) => w.replace(/^(광주|국립|시립|전남)/, '').trim())
    .filter((w) => w.length >= 2 && !GENERIC_TOKENS.has(w));
  strong.push(...titleParts);

  if (place.addr1) {
    const addrParts = place.addr1
      .split(/[\s()]+/)
      .map((w) => w.replace(/(대로|로|길|동|읍|면)$/, '').trim())
      .filter((w) => w.length >= 2 && !/^\d/.test(w) && !GENERIC_TOKENS.has(w));
    roadOrArea.push(...addrParts);
  }

  return {
    strong: Array.from(new Set(strong)),
    roadOrArea: Array.from(new Set(roadOrArea)),
  };
}

function normalizeStopName(name: string): string {
  return name.replace(/[\s·.\-()]/g, '');
}

/**
 * 특정 정류장명이 관광지의 공식 진입 정류장(명칭·별칭·도로명)과 얼마나 강하게 일치하는지 반환
 * 2 = 고유명칭/별칭 일치, 1 = 도로명/지역명 일치, 0 = 미일치
 */
export function getStopPlaceMatchLevel(stopName: string, tokens: PlaceTokens): 0 | 1 | 2 {
  const normStop = normalizeStopName(stopName);
  if (!normStop) return 0;

  for (const tok of tokens.strong) {
    const normTok = normalizeStopName(tok);
    if (normTok.length >= 2 && normStop.includes(normTok)) {
      return 2;
    }
  }
  for (const tok of tokens.roadOrArea) {
    const normTok = normalizeStopName(tok);
    if (normTok.length >= 2 && normStop.includes(normTok)) {
      return 1;
    }
  }
  return 0;
}

export interface NearestTransitInfo {
  stop: SelectedStop;
  distMeters: number;
}

/**
 * 관광지 기준으로 가장 이용하기 좋은 진입 정류장/지하철역을 선택합니다.
 * 단순 직선거리 외에 정류장명·도로명 일치 보정과 공식 ARS_ID 유무를 함께 반영합니다.
 */
export function findNearestTransitForPlace(
  place: TourismPlace,
  allBusStations: BusStationSummary[],
  subwayStations: SubwayStation[]
): NearestTransitInfo | null {
  const tokens = extractPlaceTokens(place);

  let bestBus: NearestTransitInfo | null = null;
  let bestBusScore = Infinity;

  // 1차로 가장 가까운 직선거리 파악 (불필요한 원거리 후보 제외)
  let minRawBusDist = Infinity;
  const nearBusCandidates: Array<{ station: BusStationSummary; dist: number }> = [];

  for (const s of allBusStations) {
    if (Math.abs(place.mapy - s.lat) > 0.03 || Math.abs(place.mapx - s.lng) > 0.03) continue;
    const dist = haversineMeters(place.mapy, place.mapx, s.lat, s.lng);
    if (dist < minRawBusDist) minRawBusDist = dist;
    if (dist <= 1500) {
      nearBusCandidates.push({ station: s, dist });
    }
  }

  for (const { station, dist } of nearBusCandidates) {
    // 최단 정류장보다 350m 이상 먼 곳은 진입 보정 대상에서 제외
    if (dist > minRawBusDist + 350) continue;

    const matchLevel = getStopPlaceMatchLevel(station.nodeName, tokens);
    let score = dist;
    if (matchLevel === 2) score -= 320;
    else if (matchLevel === 1) score -= 180;
    if (station.arsId) score -= 40;

    if (score < bestBusScore) {
      bestBusScore = score;
      bestBus = {
        stop: {
          type: 'bus',
          id: station.nodeId,
          name: station.nodeName,
          arsId: station.arsId,
          lat: station.lat,
          lng: station.lng,
        },
        distMeters: dist,
      };
    }
  }

  let bestSubway: NearestTransitInfo | null = null;
  for (const st of subwayStations) {
    const dist = haversineMeters(place.mapy, place.mapx, st.lat, st.lng);
    if (!bestSubway || dist < bestSubway.distMeters) {
      bestSubway = {
        stop: {
          type: 'subway',
          id: String(st.stationId),
          name: `${st.stationName}역`,
          lat: st.lat,
          lng: st.lng,
        },
        distMeters: dist,
      };
    }
  }

  // 지하철역이 400m 이내이고 버스정류장보다 가깝거나 60m 이내 차이면 지하철역 우선
  if (
    bestSubway &&
    (!bestBus || (bestSubway.distMeters <= bestBus.distMeters + 60 && bestSubway.distMeters <= 400))
  ) {
    return bestSubway;
  }
  return bestBus ?? bestSubway;
}

/**
 * 정류장/역이 특정 관광지를 안내할 수 있는지 판별합니다.
 * - 기본: 버스 정류장 300m / 지하철역 500m 이내
 * - 진입 연계 확장: 정류장명이 대형 관광지 고유명칭/별칭과 일치하면 최대 900m까지 포함
 *   (예: '우치공원' 정류장 클릭 시 공원 안쪽 707m 좌표의 '광주패밀리랜드'도 함께 안내)
 */
export function isPlaceServedByStop(
  stop: { type: 'bus' | 'subway'; name: string; lat: number; lng: number },
  place: TourismPlace,
  precomputedDist?: number
): boolean {
  const baseRadius = stop.type === 'subway' ? 500 : 300;
  const maxExtendedRadius = 900;

  if (precomputedDist === undefined) {
    const latDelta = maxExtendedRadius / 111000;
    const lngDelta = maxExtendedRadius / 88000;
    if (Math.abs(stop.lat - place.mapy) > latDelta || Math.abs(stop.lng - place.mapx) > lngDelta) {
      return false;
    }
  }

  const dist = precomputedDist ?? haversineMeters(stop.lat, stop.lng, place.mapy, place.mapx);
  if (dist <= baseRadius) return true;
  if (dist > maxExtendedRadius) return false;

  const tokens = extractPlaceTokens(place);
  return getStopPlaceMatchLevel(stop.name, tokens) === 2;
}
