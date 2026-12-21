// 광주 시내버스 정류장 API + 한국관광공사 TourAPI 실시간 데이터 기반 미니게임 스테이지 동적 생성기

import type { BusRoute, BusStop, TourismPlace } from '@/types';
import { CONTENT_TYPE_COLORS, CONTENT_TYPE_ICONS } from '@/types';
import { haversineMeters, isPlaceServedByStop } from '@/lib/transit-match';

export interface GamePlatform {
  x: number;
  y: number;
  w: number;
  h: number;
  type: 'ground' | 'bus' | 'subway';
  label?: string;
}

export interface GameCollectible {
  id: string;
  kind: 'tourism' | 'eco_leaf';
  name: string;
  desc: string;
  addr1: string;
  firstimage: string;
  categoryColor: string;
  categoryIcon: string;
  stopName: string;
  distMeters: number;
  x: number;
  y: number;
  w: number;
  h: number;
  collected: boolean;
}

export interface GameObstacle {
  id: string;
  kind: 'cone' | 'smog' | 'car';
  x: number;
  y: number;
  w: number;
  h: number;
  baseX: number;
  baseY: number;
  patrolRange: number;
  speed: number;
  phase: number;
}

export interface GeneratedStage {
  route: BusRoute;
  stopCount: number;
  levelLength: number;
  groundY: number;
  platforms: GamePlatform[];
  collectibles: GameCollectible[];
  obstacles: GameObstacle[];
  goalX: number;
  skyTheme: 'navy' | 'emerald' | 'sunset' | 'violet';
}

function createSeededRandom(seedStr: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickSkyTheme(routeType: string): GeneratedStage['skyTheme'] {
  if (routeType.includes('급행') || routeType.includes('좌석')) return 'sunset';
  if (routeType.includes('순환')) return 'violet';
  if (routeType.includes('지선') || routeType.includes('마을')) return 'emerald';
  return 'navy';
}

/**
 * 선택한 노선의 실제 정류장 목록 + 전체 TourAPI 관광지 데이터를 조합해
 * 매번 해당 노선만의 고유한 발판, 관광지 수집 아이템, 친환경 장애물을 동적으로 생성합니다.
 */
export function buildDynamicStage(
  route: BusRoute,
  rawStops: BusStop[],
  allTourism: TourismPlace[]
): GeneratedStage {
  const rand = createSeededRandom(`${route.routeId}-${route.routeNo}`);
  const groundY = 460;

  // 상행(정방향) 정류장 우선 사용, 없으면 전체 사용
  const upStops = rawStops.filter((s) => s.dir === 'up');
  const orderedStops = (upStops.length >= 4 ? upStops : rawStops)
    .slice()
    .sort((a, b) => a.nodeOrder - b.nodeOrder);

  // 게임 템포를 쾌적하게 유지하기 위해 정류장이 많으면 대표 정류장 12~16개를 균등 샘플링
  // (관광지가 연결된 정류장을 우선 보존!)
  const stopWithTourism = orderedStops.map((stop) => {
    const stopRef = { type: 'bus' as const, name: stop.nodeName, lat: stop.lat, lng: stop.lng };
    const matchedPlaces: Array<{ place: TourismPlace; dist: number }> = [];
    for (const place of allTourism) {
      if (Math.abs(stop.lat - place.mapy) > 0.01 || Math.abs(stop.lng - place.mapx) > 0.01) continue;
      const dist = haversineMeters(stop.lat, stop.lng, place.mapy, place.mapx);
      if (isPlaceServedByStop(stopRef, place, dist)) {
        matchedPlaces.push({ place, dist });
      }
    }
    matchedPlaces.sort((a, b) => a.dist - b.dist);
    return { stop, matchedPlaces };
  });

  const TARGET_STOPS = 14;
  let selectedStops = stopWithTourism;
  if (stopWithTourism.length > TARGET_STOPS) {
    const withTour = stopWithTourism.filter((item) => item.matchedPlaces.length > 0);
    const chosenIndices = new Set<number>([0, stopWithTourism.length - 1]);

    // 관광지 연계 정류장 최대 10개 우선 선택
    const tourStep = Math.max(1, Math.ceil(withTour.length / 10));
    for (let i = 0; i < withTour.length && chosenIndices.size < TARGET_STOPS - 2; i += tourStep) {
      const idx = stopWithTourism.indexOf(withTour[i]);
      if (idx >= 0) chosenIndices.add(idx);
    }

    // 남은 슬롯은 노선 전체에서 균등하게 채움
    const step = stopWithTourism.length / TARGET_STOPS;
    for (let i = 0; i < TARGET_STOPS && chosenIndices.size < TARGET_STOPS; i++) {
      chosenIndices.add(Math.min(stopWithTourism.length - 1, Math.floor(i * step)));
    }

    selectedStops = Array.from(chosenIndices)
      .sort((a, b) => a - b)
      .map((idx) => stopWithTourism[idx]);
  }

  // 정류장 데이터가 비정상적으로 적을 때 최소 6개 보장
  if (selectedStops.length === 0) {
    selectedStops = [
      {
        stop: {
          nodeId: 'fallback-1',
          nodeName: route.startNodeName || '출발 정류장',
          lat: 35.1595,
          lng: 126.8526,
          nodeOrder: 1,
        },
        matchedPlaces: [],
      },
      {
        stop: {
          nodeId: 'fallback-2',
          nodeName: route.endNodeName || '종점 정류장',
          lat: 35.1467,
          lng: 126.9203,
          nodeOrder: 2,
        },
        matchedPlaces: [],
      },
    ];
  }

  const platforms: GamePlatform[] = [];
  const collectibles: GameCollectible[] = [];
  const obstacles: GameObstacle[] = [];
  const usedPlaceIds = new Set<string>();

  const segmentWidth = 340;
  const startSafeX = 280;
  const levelLength = Math.max(2400, startSafeX + selectedStops.length * segmentWidth + 320);

  // 1. 지면 생성 (적당한 점프 갭 포함, 2단 점프로 누구나 안전하게 건널 수 있는 90~140px 폭)
  let gx = 0;
  platforms.push({ x: 0, y: groundY, w: 620, h: 100, type: 'ground' });
  gx = 620;
  while (gx < levelLength + 450) {
    const gap = gx < levelLength - 250 ? Math.round(95 + rand() * 55) : 0;
    gx += gap;
    const w = Math.round(380 + rand() * 300);
    platforms.push({ x: gx, y: groundY, w, h: 100, type: 'ground' });
    gx += w;
  }

  // 2. 실제 정류장 기반 공중 발판 + TourAPI 관광지 아이템 + 친환경 장애물 배치
  selectedStops.forEach(({ stop, matchedPlaces }, idx) => {
    const platX = startSafeX + idx * segmentWidth + Math.round(rand() * 45);
    const platY = Math.round(285 + (idx % 3 === 0 ? 45 : idx % 3 === 1 ? -15 : 20) + (rand() - 0.5) * 28);
    const platW = Math.max(175, Math.min(265, stop.nodeName.length * 14 + 78));
    const isSubwayTransfer = stop.nodeName.includes('역');

    platforms.push({
      x: platX,
      y: platY,
      w: platW,
      h: 36,
      type: isSubwayTransfer ? 'subway' : 'bus',
      label: `${isSubwayTransfer ? '🚇' : '🚌'} ${stop.nodeName}`,
    });

    // 이 정류장 주변의 아직 배치되지 않은 TourAPI 관광지 선택
    const candidate = matchedPlaces.find((m) => !usedPlaceIds.has(m.place.contentId));
    if (candidate) {
      usedPlaceIds.add(candidate.place.contentId);
      const { place, dist } = candidate;
      collectibles.push({
        id: `tour-${place.contentId}`,
        kind: 'tourism',
        name: place.title,
        desc: place.addr1 || `${stop.nodeName} 인근 도보 ${Math.round(dist)}m`,
        addr1: place.addr1 || '',
        firstimage: place.firstimage || place.firstimage2 || '',
        categoryColor: CONTENT_TYPE_COLORS[place.contentTypeId] || '#059669',
        categoryIcon: CONTENT_TYPE_ICONS[place.contentTypeId] || '📍',
        stopName: stop.nodeName,
        distMeters: Math.round(dist),
        x: platX + Math.round(platW / 2) - 24,
        y: platY - 76,
        w: 48,
        h: 48,
        collected: false,
      });
    } else {
      // 주변 관광지가 없는 정류장은 탄소중립 에코 나뭇잎 보너스 배치
      collectibles.push({
        id: `leaf-${stop.nodeId}-${idx}`,
        kind: 'eco_leaf',
        name: `${stop.nodeName} 에코 스탬프`,
        desc: `대중교통 이용으로 CO₂를 절감했어요!`,
        addr1: '',
        firstimage: '',
        categoryColor: '#10B981',
        categoryIcon: '🌱',
        stopName: stop.nodeName,
        distMeters: 0,
        x: platX + Math.round(platW / 2) - 20,
        y: platY - 68,
        w: 40,
        h: 40,
        collected: false,
      });
    }

    // 3. 정류장 사이 구간에 친환경 테마 장애물 동적 생성 (초반 안전 구간 제외)
    if (idx >= 1 && idx < selectedStops.length - 1) {
      const obsRoll = rand();
      const midX = platX + platW + 35;

      // 지면이 있는 위치에만 지면 장애물(라바콘/내연기관 차량) 배치
      const hasGroundAtMid = platforms.some(
        (p) => p.type === 'ground' && midX >= p.x + 35 && midX + 56 <= p.x + p.w - 35
      );

      if (obsRoll < 0.36 && hasGroundAtMid) {
        // 도로 공사 라바콘
        obstacles.push({
          id: `cone-${idx}`,
          kind: 'cone',
          x: midX,
          y: groundY - 36,
          w: 30,
          h: 36,
          baseX: midX,
          baseY: groundY - 36,
          patrolRange: 0,
          speed: 0,
          phase: 0,
        });
      } else if (obsRoll < 0.68 && hasGroundAtMid) {
        // 순찰하는 내연기관 승용차 (점프로 뛰어넘기!)
        obstacles.push({
          id: `car-${idx}`,
          kind: 'car',
          x: midX,
          y: groundY - 34,
          w: 58,
          h: 34,
          baseX: midX,
          baseY: groundY - 34,
          patrolRange: 65,
          speed: 1.4 + rand() * 0.9,
          phase: rand() * Math.PI * 2,
        });
      } else {
        // 공중 부유 매연 구름 (탄소배출 회피!)
        const smogY = Math.max(150, platY - 125 + Math.round(rand() * 55));
        obstacles.push({
          id: `smog-${idx}`,
          kind: 'smog',
          x: platX + Math.round(platW * 0.7),
          y: smogY,
          w: 48,
          h: 34,
          baseX: platX + Math.round(platW * 0.7),
          baseY: smogY,
          patrolRange: 45,
          speed: 1.8 + rand() * 0.8,
          phase: rand() * Math.PI * 2,
        });
      }
    }
  });

  return {
    route,
    stopCount: selectedStops.length,
    levelLength,
    groundY,
    platforms,
    collectibles,
    obstacles,
    goalX: levelLength - 130,
    skyTheme: pickSkyTheme(route.routeType),
  };
}
