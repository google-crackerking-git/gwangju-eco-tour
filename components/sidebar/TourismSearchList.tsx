'use client';

import { useEffect, useMemo, useState } from 'react';
import { useEcoTourStore } from '@/store/ecoTourStore';
import { GWANGJU_ECO_COURSES, type EcoCourseSpot } from '@/data/eco-courses';
import { formatCo2Grams, PINE_TREE_G_PER_DAY } from '@/lib/eco-carbon';
import type { BusStationSummary, SelectedStop, TourismPlace } from '@/types';
import { CONTENT_TYPE_COLORS, CONTENT_TYPE_ICONS, CONTENT_TYPE_LABELS } from '@/types';

type SubTab = 'search' | 'courses' | 'festivals';

interface FestivalItem {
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

function formatEventDate(ymd: string): string {
  if (!ymd || ymd.length !== 8) return ymd;
  return `${ymd.slice(0, 4)}.${ymd.slice(4, 6)}.${ymd.slice(6, 8)}`;
}

interface TourismSearchListProps {
  onStopSelect: (stop: SelectedStop, initialTourism?: TourismPlace) => void;
  mobileCompact?: boolean;
  onRequestExpand?: () => void;
}

const QUICK_KEYWORDS = [
  '국립아시아문화전당',
  '양림동',
  '송정역시장',
  '무등산',
  '5·18',
  '국립광주박물관',
];

const MAX_RESULTS = 40;

// 대형 공원·유원지·박물관 등 부지가 넓어 직선거리만으로는 뒷문/담장 너머 정류장이 잡힐 수 있는 곳의 공식 진입 정류장 키워드
const PREFERRED_STOP_KEYWORDS: Array<{ placePattern: RegExp; stopKeyword: string }> = [
  { placePattern: /패밀리랜드|우치공원/, stopKeyword: '우치공원' },
  { placePattern: /증심사/, stopKeyword: '증심사' },
  { placePattern: /국립광주박물관/, stopKeyword: '국립광주박물관' },
  { placePattern: /광주시립미술관|중외공원/, stopKeyword: '문화예술회관' },
  { placePattern: /국립아시아문화전당|5[·.]?18\s*민주광장/, stopKeyword: '문화전당' },
  { placePattern: /송정역시장/, stopKeyword: '광주송정역' },
];

function extractMatchTokens(place: TourismPlace): string[] {
  const tokens: string[] = [];
  for (const rule of PREFERRED_STOP_KEYWORDS) {
    if (rule.placePattern.test(place.title) || rule.placePattern.test(place.addr1 || '')) {
      tokens.push(rule.stopKeyword);
    }
  }
  const titleWords = place.title
    .replace(/\[[^\]]*\]/g, ' ')
    .split(/[\s·\-()]+/)
    .map((w) => w.replace(/^(광주|국립|시립)/, '').trim())
    .filter((w) => w.length >= 2);
  tokens.push(...titleWords);
  return Array.from(new Set(tokens));
}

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

interface NearestTransitInfo {
  stop: SelectedStop;
  distMeters: number;
}

export default function TourismSearchList({
  onStopSelect,
  mobileCompact = false,
  onRequestExpand,
}: TourismSearchListProps) {
  const {
    allTourism,
    activeCategories,
    allBusStations,
    setAllBusStations,
    subwayStations,
    setTransportMode,
  } = useEcoTourStore();

  const [subTab, setSubTab] = useState<SubTab>('search');
  const [query, setQuery] = useState('');
  const [isLoadingStations, setIsLoadingStations] = useState(false);
  const [festivals, setFestivals] = useState<FestivalItem[]>([]);
  const [isLoadingFestivals, setIsLoadingFestivals] = useState(false);
  const [hasLoadedFestivals, setHasLoadedFestivals] = useState(false);

  // 가까운 정류장 자동 매칭을 위해 전체 버스 정류소 목록 보장
  useEffect(() => {
    if (allBusStations.length > 0 || isLoadingStations) return;
    setIsLoadingStations(true);
    fetch('/api/bus/stations')
      .then((res) => res.json())
      .then((json) => {
        if (json?.success && Array.isArray(json.data)) {
          setAllBusStations(json.data as BusStationSummary[]);
        }
      })
      .catch(() => {})
      .finally(() => setIsLoadingStations(false));
  }, [allBusStations.length, isLoadingStations, setAllBusStations]);

  // 축제·행사 탭 최초 진입 시 TourAPI searchFestival2 호출
  useEffect(() => {
    if (subTab !== 'festivals' || hasLoadedFestivals || isLoadingFestivals) return;
    setIsLoadingFestivals(true);
    fetch('/api/tourism/festivals')
      .then((res) => res.json())
      .then((json) => {
        if (json?.success && Array.isArray(json.data)) {
          setFestivals(json.data as FestivalItem[]);
        }
      })
      .catch(() => {})
      .finally(() => {
        setIsLoadingFestivals(false);
        setHasLoadedFestivals(true);
      });
  }, [subTab, hasLoadedFestivals, isLoadingFestivals]);

  const matchedPlaces = useMemo(() => {
    const q = query.trim().toLowerCase();
    const categoryFiltered = allTourism.filter((p) =>
      activeCategories.includes(p.contentTypeId)
    );

    if (!q) {
      // 검색어가 비어있을 때는 공식 관광명소/문화유산/이미지가 있는 대표 장소 우선 추천
      return [...categoryFiltered]
        .sort((a, b) => {
          const scoreA = (a.isOfficial ? 3 : 0) + (a.firstimage ? 2 : 0) + (a.isHeritage ? 1 : 0);
          const scoreB = (b.isOfficial ? 3 : 0) + (b.firstimage ? 2 : 0) + (b.isHeritage ? 1 : 0);
          return scoreB - scoreA;
        })
        .slice(0, 20);
    }

    const exact: TourismPlace[] = [];
    const prefix: TourismPlace[] = [];
    const partial: TourismPlace[] = [];

    for (const p of categoryFiltered) {
      const titleLower = p.title.toLowerCase();
      const addrLower = (p.addr1 || '').toLowerCase();
      if (titleLower === q) {
        exact.push(p);
      } else if (titleLower.startsWith(q)) {
        prefix.push(p);
      } else if (titleLower.includes(q) || addrLower.includes(q)) {
        partial.push(p);
      }
    }

    return [...exact, ...prefix, ...partial].slice(0, MAX_RESULTS);
  }, [allTourism, activeCategories, query]);

  const findNearestTransit = (place: TourismPlace): NearestTransitInfo | null => {
    const matchTokens = extractMatchTokens(place);
    const busCandidates: NearestTransitInfo[] = [];

    for (const s of allBusStations) {
      if (Math.abs(place.mapy - s.lat) > 0.03 || Math.abs(place.mapx - s.lng) > 0.03) continue;
      const d = haversineMeters(place.mapy, place.mapx, s.lat, s.lng);
      busCandidates.push({
        stop: {
          type: 'bus',
          id: s.nodeId,
          name: s.nodeName,
          arsId: s.arsId,
          lat: s.lat,
          lng: s.lng,
        },
        distMeters: d,
      });
    }

    busCandidates.sort((a, b) => a.distMeters - b.distMeters);
    let bestBus: NearestTransitInfo | null = busCandidates[0] ?? null;

    // 최단 직선 정류장 대비 250m 이내에 관광지명/공식 진입 정류장명이 일치하는 정류장이 있으면 우선 선택
    if (bestBus && matchTokens.length > 0) {
      const preferred = busCandidates.find(
        (c) =>
          c.distMeters <= bestBus!.distMeters + 250 &&
          Boolean(c.stop.arsId) &&
          matchTokens.some((tok) => c.stop.name.includes(tok))
      );
      if (preferred) {
        bestBus = preferred;
      }
    }

    let bestSubway: NearestTransitInfo | null = null;
    for (const st of subwayStations) {
      const d = haversineMeters(place.mapy, place.mapx, st.lat, st.lng);
      if (!bestSubway || d < bestSubway.distMeters) {
        bestSubway = {
          stop: {
            type: 'subway',
            id: String(st.stationId),
            name: `${st.stationName}역`,
            lat: st.lat,
            lng: st.lng,
          },
          distMeters: d,
        };
      }
    }

    // 지하철역이 350m 이내이고 버스정류장보다 가깝거나 80m 이내 차이면 지하철역 우선
    if (bestSubway && (!bestBus || bestSubway.distMeters <= bestBus.distMeters + 60 && bestSubway.distMeters <= 400)) {
      return bestSubway;
    }
    return bestBus ?? bestSubway;
  };

  const handlePlaceClick = (place: TourismPlace, nearest: NearestTransitInfo | null) => {
    if (!nearest) return;
    setTransportMode(nearest.stop.type);
    onStopSelect(nearest.stop, { ...place, dist: nearest.distMeters });
  };

  const handleCourseSpotClick = (spot: EcoCourseSpot) => {
    const matched = allTourism.find((p) =>
      p.title.replace(/\s+/g, '').includes(spot.searchKeyword.replace(/\s+/g, ''))
    );
    const place: TourismPlace = matched ?? {
      contentId: `course_${spot.name}`,
      contentTypeId: spot.contentTypeId,
      title: spot.name,
      addr1: spot.addr1,
      firstimage: '',
      mapx: spot.lng,
      mapy: spot.lat,
      dist: 0,
    };
    const nearest = findNearestTransit(place);
    handlePlaceClick(place, nearest);
  };

  const handleFestivalClick = (festival: FestivalItem) => {
    const place: TourismPlace = {
      contentId: festival.contentId,
      contentTypeId: 14,
      title: festival.title,
      addr1: festival.addr1,
      firstimage: festival.firstimage,
      mapx: festival.mapx,
      mapy: festival.mapy,
      dist: 0,
      tel: festival.tel,
    };
    const nearest = findNearestTransit(place);
    handlePlaceClick(place, nearest);
  };

  const todayYmd = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  }, []);

  return (
    <div className="flex flex-col h-full">
      {/* 서브 탭 스위처 (장소 검색 / 에코 코스 / 축제·행사) */}
      <div className={`bg-white border-b border-slate-100 sticky top-0 z-10 ${mobileCompact ? 'px-2.5 pt-1.5 pb-1.5' : 'px-3 pt-2.5 pb-2.5'}`}>
        <div className={`grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-0.5 ${subTab === 'search' ? 'mb-1.5' : ''}`}>
          <button
            type="button"
            onClick={() => setSubTab('search')}
            className={`rounded-lg py-1 text-[11px] font-bold transition-all ${
              subTab === 'search'
                ? 'bg-white text-emerald-800 shadow-2xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            🔍 장소 검색
          </button>
          <button
            type="button"
            onClick={() => setSubTab('courses')}
            className={`rounded-lg py-1 text-[11px] font-bold transition-all ${
              subTab === 'courses'
                ? 'bg-white text-emerald-800 shadow-2xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            🌿 에코 코스
          </button>
          <button
            type="button"
            onClick={() => setSubTab('festivals')}
            className={`rounded-lg py-1 text-[11px] font-bold transition-all ${
              subTab === 'festivals'
                ? 'bg-white text-purple-700 shadow-2xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            🎉 축제·행사
          </button>
        </div>

        {subTab === 'search' && (
          <>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">
                🔍
              </span>
              <input
                type="text"
                value={query}
                onFocus={() => {
                  if (mobileCompact) onRequestExpand?.();
                }}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="관광지·식당·주소 검색 (예: 문화전당, 양림동)"
                aria-label="관광지 이름으로 검색"
                className={`w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-8 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-100 transition-all ${
                  mobileCompact ? 'py-1.5' : 'py-2'
                }`}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="검색어 지우기"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-200 text-slate-600 hover:bg-slate-300 flex items-center justify-center text-[10px]"
                >
                  ✕
                </button>
              )}
            </div>

            {/* 추천 키워드 칩 (모바일에서는 가로 1줄 스크롤로 압축해 목록 공간 확보) */}
            <div className={`mt-1.5 flex gap-1 ${mobileCompact ? 'flex-nowrap overflow-x-auto pb-0.5' : 'flex-wrap'}`}>
              {QUICK_KEYWORDS.map((kw) => (
                <button
                  key={kw}
                  type="button"
                  onClick={() => setQuery(kw)}
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors border whitespace-nowrap ${
                    query === kw
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-emerald-50/70 text-emerald-800 border-emerald-200/80 hover:bg-emerald-100'
                  }`}
                >
                  #{kw}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* 탭별 본문 */}
      {subTab === 'courses' ? (
        <div className={`flex-1 overflow-y-auto space-y-2.5 ${mobileCompact ? 'p-2.5' : 'p-3'}`}>
          <p className="text-[11px] text-slate-500 px-0.5">
            🌱 자가용 없이 대중교통과 도보로 즐기는 광주 추천 친환경 코스입니다. 경유지를 누르면 최단 정류장과 도보 경로가 바로 열립니다.
          </p>
          {GWANGJU_ECO_COURSES.map((course) => {
            const pineDays = Math.round(course.co2SavedGrams / PINE_TREE_G_PER_DAY);
            return (
              <div
                key={course.id}
                className="rounded-2xl bg-white border border-emerald-200/80 shadow-2xs p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      <span className="rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold px-2 py-0.5">
                        {course.badge}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-500">
                        {course.durationLabel}
                      </span>
                    </div>
                    <h4 className="font-extrabold text-xs sm:text-sm text-slate-900">
                      {course.title}
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      {course.subtitle}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50/80 border border-emerald-100 px-2.5 py-1.5 text-[11px]">
                  <span className="font-semibold text-blue-900 truncate">{course.transitLabel}</span>
                  <span className="font-extrabold text-emerald-700 shrink-0">
                    🌱 CO₂ -{formatCo2Grams(course.co2SavedGrams)} (🌲 {pineDays}일치)
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {course.spots.map((spot, idx) => (
                    <button
                      key={spot.name}
                      type="button"
                      onClick={() => handleCourseSpotClick(spot)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 px-2 py-1 text-[11px] font-bold text-slate-700 hover:text-emerald-800 transition-colors"
                    >
                      <span className="w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span>{spot.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : subTab === 'festivals' ? (
        <div className={`flex-1 overflow-y-auto space-y-2 ${mobileCompact ? 'p-2.5' : 'p-3'}`}>
          <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5">
            <span>🎉 광주광역시 진행·예정 축제·행사 (TourAPI)</span>
            <span className="font-semibold text-purple-700">{festivals.length}건</span>
          </div>

          {isLoadingFestivals ? (
            <div className="py-10 text-center text-xs text-slate-400">
              광주 축제·행사 정보를 불러오는 중입니다...
            </div>
          ) : festivals.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 space-y-1">
              <p>현재 예정된 광주 축제·행사 정보가 없습니다.</p>
              <p className="text-[11px]">장소 검색 또는 에코 코스 탭을 이용해 보세요.</p>
            </div>
          ) : (
            festivals.map((festival) => {
              const isOngoing =
                festival.eventStartDate <= todayYmd &&
                (!festival.eventEndDate || festival.eventEndDate >= todayYmd);
              const isEnded = Boolean(festival.eventEndDate && festival.eventEndDate < todayYmd);
              const nearest = findNearestTransit({
                contentId: festival.contentId,
                contentTypeId: 14,
                title: festival.title,
                addr1: festival.addr1,
                firstimage: festival.firstimage,
                mapx: festival.mapx,
                mapy: festival.mapy,
                dist: 0,
              });
              return (
                <button
                  key={festival.contentId}
                  type="button"
                  onClick={() => handleFestivalClick(festival)}
                  className="w-full text-left bg-white hover:bg-purple-50/40 rounded-xl border border-slate-200/80 hover:border-purple-300 p-2.5 shadow-2xs transition-all group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 mb-1">
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                            isOngoing
                              ? 'bg-purple-600 text-white'
                              : isEnded
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {isOngoing ? '진행중' : isEnded ? '최근 행사' : '예정'}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500">
                          {formatEventDate(festival.eventStartDate)}
                          {festival.eventEndDate ? ` ~ ${formatEventDate(festival.eventEndDate)}` : ''}
                        </span>
                      </div>
                      <p className="font-bold text-xs sm:text-sm text-slate-900 truncate group-hover:text-purple-800">
                        {festival.title}
                      </p>
                      {festival.addr1 && (
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">{festival.addr1}</p>
                      )}
                    </div>
                    <span className="text-[11px] font-bold text-purple-700 bg-purple-50 border border-purple-200 rounded-lg px-2 py-1 shrink-0">
                      경로 →
                    </span>
                  </div>
                  {nearest && (
                    <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
                      <span className="text-slate-600 font-medium truncate">
                        {nearest.stop.type === 'subway' ? '🚇' : '🚏'}{' '}
                        <strong className="text-blue-900">{nearest.stop.name}</strong>
                      </span>
                      <span className="text-emerald-700 font-bold shrink-0 ml-2">
                        도보 {Math.round(nearest.distMeters)}m
                      </span>
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>
      ) : (
        <div className={`flex-1 overflow-y-auto space-y-2 ${mobileCompact ? 'p-2.5' : 'p-3'}`}>
          <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5">
            <span>
              {query.trim()
                ? `검색 결과 ${matchedPlaces.length}곳`
                : `🌿 광주 추천 에코 명소 ${matchedPlaces.length}곳`}
            </span>
            <span className="text-[10px] text-emerald-700 font-semibold">
              터치 시 최단 정류장·도보경로 자동 연결
            </span>
          </div>

          {matchedPlaces.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              일치하는 관광지가 없습니다. 다른 검색어나 카테고리를 선택해 보세요.
            </div>
          ) : (
            matchedPlaces.map((place) => {
              const nearest = findNearestTransit(place);
              const color = CONTENT_TYPE_COLORS[place.contentTypeId];
              return (
                <button
                  key={place.contentId}
                  type="button"
                  onClick={() => handlePlaceClick(place, nearest)}
                  className="w-full text-left bg-white hover:bg-emerald-50/40 rounded-xl border border-slate-200/80 hover:border-emerald-300 p-2.5 shadow-2xs transition-all group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 mb-1">
                        <span
                          className="px-1.5 py-0.5 rounded-full text-white text-[10px] font-bold shrink-0"
                          style={{ backgroundColor: color }}
                        >
                          {CONTENT_TYPE_ICONS[place.contentTypeId]} {CONTENT_TYPE_LABELS[place.contentTypeId]}
                        </span>
                        {place.isOfficial && (
                          <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded-full">
                            명소
                          </span>
                        )}
                      </div>
                      <p className="font-bold text-xs sm:text-sm text-slate-900 truncate group-hover:text-emerald-800">
                        {place.title}
                      </p>
                      {place.addr1 && (
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">{place.addr1}</p>
                      )}
                    </div>
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1 shrink-0">
                      경로 보기 →
                    </span>
                  </div>

                  {nearest && (
                    <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
                      <span className="text-slate-600 font-medium truncate">
                        {nearest.stop.type === 'subway' ? '🚇' : '🚏'} 가장 가까운{' '}
                        <strong className="text-blue-900">{nearest.stop.name}</strong>
                        {nearest.stop.arsId ? ` (${nearest.stop.arsId})` : ''}
                      </span>
                      <span className="text-emerald-700 font-bold shrink-0 ml-2">
                        도보 {Math.round(nearest.distMeters)}m
                      </span>
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
