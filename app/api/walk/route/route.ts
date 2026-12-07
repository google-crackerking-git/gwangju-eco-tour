// 정류장/역 → 관광지 도보 이동 경로 조회 API Route
// 1순위: TMAP 보행자 경로 안내 API (국내 횡단보도·골목길 최적화)
// 2순위: OpenRouteService (foot-walking/geojson, preference: shortest)
// 3순위: 직선 거리 폴백 (모두 실패 시)
// 24시간 서버 캐시로 API 호출 한도를 보호합니다.

import { NextRequest, NextResponse } from 'next/server';
import type { WalkCoord, WalkRouteData } from '@/types';

const TMAP_PEDESTRIAN_URL = 'https://apis.openapi.sk.com/tmap/routes/pedestrian?version=1';
const ORS_DIRECTIONS_URL = 'https://api.heigit.org/openrouteservice/v2/directions/foot-walking/geojson';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24시간
const MAX_CACHE_ENTRIES = 500;

interface CacheEntry {
  data: WalkRouteData;
  expiresAt: number;
}

const walkRouteCache = new Map<string, CacheEntry>();

function haversineDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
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

function parseCoordinate(raw: string | null, min: number, max: number): number | null {
  if (!raw) return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return num;
}

function connectRouteEndpoints(
  coords: WalkCoord[],
  sLat: number,
  sLng: number,
  eLat: number,
  eLng: number
): WalkCoord[] {
  if (coords.length === 0) return coords;
  const result = [...coords];
  const first = result[0];
  if (haversineDistanceMeters(sLat, sLng, first.lat, first.lng) > 8) {
    result.unshift({ lat: sLat, lng: sLng });
  }
  const last = result[result.length - 1];
  if (haversineDistanceMeters(eLat, eLng, last.lat, last.lng) > 8) {
    result.push({ lat: eLat, lng: eLng });
  }
  return result;
}

function buildFallbackRoute(
  sLat: number,
  sLng: number,
  eLat: number,
  eLng: number,
  reason: 'missing_key' | 'ors_error'
): WalkRouteData {
  const distance = Math.round(haversineDistanceMeters(sLat, sLng, eLat, eLng));
  // 평균 보행 속도 시속 4km (약 66.7m/min) 기준 추정
  const duration = Math.max(30, Math.round(distance / (4000 / 3600)));
  return {
    path: [
      { lat: sLat, lng: sLng },
      { lat: eLat, lng: eLng },
    ],
    distance,
    duration,
    isFallback: true,
    fallbackReason: reason,
  };
}

function setCachedRoute(key: string, data: WalkRouteData) {
  if (walkRouteCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = walkRouteCache.keys().next().value;
    if (oldestKey) walkRouteCache.delete(oldestKey);
  }
  walkRouteCache.set(key, {
    data,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

async function fetchTmapPedestrianRoute(
  appKey: string,
  sLat: number,
  sLng: number,
  eLat: number,
  eLng: number,
  directDist: number
): Promise<WalkRouteData> {
  const response = await fetch(TMAP_PEDESTRIAN_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      appKey,
    },
    body: JSON.stringify({
      startX: sLng,
      startY: sLat,
      endX: eLng,
      endY: eLat,
      startName: encodeURIComponent('출발지'),
      endName: encodeURIComponent('도착지'),
      reqCoordType: 'WGS84GEO',
      resCoordType: 'WGS84GEO',
      searchOption: '0',
    }),
    signal: AbortSignal.timeout(6000),
  });

  if (!response.ok) {
    throw new Error(`TMAP API 응답 오류: ${response.status}`);
  }

  const geojson = await response.json();
  const features: unknown = geojson?.features;
  if (!Array.isArray(features) || features.length === 0) {
    throw new Error('TMAP 응답에 경로 데이터가 없습니다.');
  }

  const rawPath: WalkCoord[] = [];
  let totalDistance: number | null = null;
  let totalTime: number | null = null;

  const pushPoint = (lng: number, lat: number) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const prev = rawPath[rawPath.length - 1];
    if (prev && Math.abs(prev.lat - lat) < 1e-7 && Math.abs(prev.lng - lng) < 1e-7) {
      return;
    }
    rawPath.push({ lat, lng });
  };

  for (const feature of features) {
    if (!feature || typeof feature !== 'object') continue;
    const props = (feature as { properties?: Record<string, unknown> }).properties;
    if (props) {
      if (totalDistance === null && Number.isFinite(Number(props.totalDistance))) {
        totalDistance = Math.round(Number(props.totalDistance));
      }
      if (totalTime === null && Number.isFinite(Number(props.totalTime))) {
        totalTime = Math.max(10, Math.round(Number(props.totalTime)));
      }
    }

    const geometry = (feature as { geometry?: { type?: string; coordinates?: unknown } }).geometry;
    if (!geometry) continue;

    if (geometry.type === 'LineString' && Array.isArray(geometry.coordinates)) {
      for (const pt of geometry.coordinates) {
        if (Array.isArray(pt) && pt.length >= 2) {
          pushPoint(Number(pt[0]), Number(pt[1]));
        }
      }
    } else if (geometry.type === 'Point' && Array.isArray(geometry.coordinates) && geometry.coordinates.length >= 2) {
      pushPoint(Number(geometry.coordinates[0]), Number(geometry.coordinates[1]));
    }
  }

  if (rawPath.length < 2) {
    throw new Error('TMAP 경로 좌표가 부족합니다.');
  }

  const path = connectRouteEndpoints(rawPath, sLat, sLng, eLat, eLng);
  const distance = totalDistance ?? Math.round(directDist);
  const duration = totalTime ?? Math.max(30, Math.round(distance / (4000 / 3600)));

  return {
    path,
    distance,
    duration,
    isFallback: false,
  };
}

async function fetchOrsWalkingRoute(
  orsKey: string,
  sLat: number,
  sLng: number,
  eLat: number,
  eLng: number,
  directDist: number
): Promise<WalkRouteData> {
  const response = await fetch(ORS_DIRECTIONS_URL, {
    method: 'POST',
    headers: {
      Authorization: orsKey,
      'Content-Type': 'application/json',
      Accept: 'application/json, application/geo+json',
    },
    body: JSON.stringify({
      coordinates: [
        [sLng, sLat],
        [eLng, eLat],
      ],
      preference: 'shortest',
      continue_straight: false,
      radiuses: [350, 350],
      instructions: false,
      elevation: false,
    }),
    signal: AbortSignal.timeout(6000),
  });

  if (!response.ok) {
    throw new Error(`ORS API 응답 오류: ${response.status}`);
  }

  const geojson = await response.json();
  const feature = geojson?.features?.[0];
  const rawCoords: unknown = feature?.geometry?.coordinates;

  if (!Array.isArray(rawCoords) || rawCoords.length < 2) {
    throw new Error('ORS 응답에 유효한 경로 좌표가 없습니다.');
  }

  const rawPath: WalkCoord[] = rawCoords
    .filter((pt): pt is [number, number] => Array.isArray(pt) && pt.length >= 2 && Number.isFinite(pt[0]) && Number.isFinite(pt[1]))
    .map(([lng, lat]) => ({ lat, lng }));

  if (rawPath.length < 2) {
    throw new Error('ORS 좌표 변환 결과가 부족합니다.');
  }

  const path = connectRouteEndpoints(rawPath, sLat, sLng, eLat, eLng);
  const summary = feature?.properties?.summary;
  const distance = Number.isFinite(Number(summary?.distance))
    ? Math.round(Number(summary.distance))
    : Math.round(directDist);
  const duration = Number.isFinite(Number(summary?.duration))
    ? Math.max(10, Math.round(Number(summary.duration)))
    : Math.max(30, Math.round(distance / (4000 / 3600)));

  return {
    path,
    distance,
    duration,
    isFallback: false,
  };
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const sLat = parseCoordinate(searchParams.get('sLat'), -90, 90);
  const sLng = parseCoordinate(searchParams.get('sLng'), -180, 180);
  const eLat = parseCoordinate(searchParams.get('eLat'), -90, 90);
  const eLng = parseCoordinate(searchParams.get('eLng'), -180, 180);

  if (sLat === null || sLng === null || eLat === null || eLng === null) {
    return NextResponse.json(
      { success: false, error: '유효한 출발지/도착지 좌표가 필요합니다.' },
      { status: 400 }
    );
  }

  // 매우 근접한 동일 지점(5m 미만)은 API 호출 없이 바로 반환
  const directDist = haversineDistanceMeters(sLat, sLng, eLat, eLng);
  if (directDist < 5) {
    return NextResponse.json({
      success: true,
      data: {
        path: [
          { lat: sLat, lng: sLng },
          { lat: eLat, lng: eLng },
        ],
        distance: Math.round(directDist),
        duration: 10,
        isFallback: false,
      } satisfies WalkRouteData,
    });
  }

  const cacheKey = `${sLat.toFixed(5)},${sLng.toFixed(5)}->${eLat.toFixed(5)},${eLng.toFixed(5)}`;
  const cached = walkRouteCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json({ success: true, data: cached.data });
  }
  if (cached) {
    walkRouteCache.delete(cacheKey);
  }

  const tmapKey = (process.env.TMAP_APP_KEY || '').trim();
  const orsKey = (process.env.OPENROUTESERVICE_API_KEY || process.env.ORS_API_KEY || '').trim();

  if (!tmapKey && !orsKey) {
    return NextResponse.json({
      success: true,
      data: buildFallbackRoute(sLat, sLng, eLat, eLng, 'missing_key'),
    });
  }

  // 1순위: TMAP 보행자 경로 API
  if (tmapKey) {
    try {
      const result = await fetchTmapPedestrianRoute(tmapKey, sLat, sLng, eLat, eLng, directDist);
      setCachedRoute(cacheKey, result);
      return NextResponse.json({ success: true, data: result });
    } catch (error) {
      console.error('[Walk Route TMAP Error]', error);
    }
  }

  // 2순위: OpenRouteService 최단 경로 폴백
  if (orsKey) {
    try {
      const result = await fetchOrsWalkingRoute(orsKey, sLat, sLng, eLat, eLng, directDist);
      setCachedRoute(cacheKey, result);
      return NextResponse.json({ success: true, data: result });
    } catch (error) {
      console.error('[Walk Route ORS Error]', error);
    }
  }

  return NextResponse.json({
    success: true,
    data: buildFallbackRoute(sLat, sLng, eLat, eLng, 'ors_error'),
  });
}
