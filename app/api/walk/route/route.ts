// 정류장/역 → 관광지 도보 이동 경로 조회 API Route
// OpenRouteService (foot-walking/geojson)를 서버에서 프록시 및 캐싱합니다.

import { NextRequest, NextResponse } from 'next/server';
import type { WalkCoord, WalkRouteData } from '@/types';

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

  const orsKey = (process.env.OPENROUTESERVICE_API_KEY || process.env.ORS_API_KEY || '').trim();
  if (!orsKey) {
    return NextResponse.json({
      success: true,
      data: buildFallbackRoute(sLat, sLng, eLat, eLng, 'missing_key'),
    });
  }

  try {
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
        radiuses: [800, 1000],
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

    const path: WalkCoord[] = rawCoords
      .filter((pt): pt is [number, number] => Array.isArray(pt) && pt.length >= 2 && Number.isFinite(pt[0]) && Number.isFinite(pt[1]))
      .map(([lng, lat]) => ({ lat, lng }));

    if (path.length < 2) {
      throw new Error('ORS 좌표 변환 결과가 부족합니다.');
    }

    const summary = feature?.properties?.summary;
    const distance = Number.isFinite(Number(summary?.distance))
      ? Math.round(Number(summary.distance))
      : Math.round(directDist);
    const duration = Number.isFinite(Number(summary?.duration))
      ? Math.max(10, Math.round(Number(summary.duration)))
      : Math.max(30, Math.round(distance / (4000 / 3600)));

    const result: WalkRouteData = {
      path,
      distance,
      duration,
      isFallback: false,
    };

    setCachedRoute(cacheKey, result);
    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    console.error('[Walk Route ORS Error]', error);
    return NextResponse.json({
      success: true,
      data: buildFallbackRoute(sLat, sLng, eLat, eLng, 'ors_error'),
    });
  }
}
