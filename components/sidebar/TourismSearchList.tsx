'use client';

import { useEffect, useMemo, useState } from 'react';
import { useEcoTourStore } from '@/store/ecoTourStore';
import type { BusStationSummary, SelectedStop, TourismPlace } from '@/types';
import { CONTENT_TYPE_COLORS, CONTENT_TYPE_ICONS, CONTENT_TYPE_LABELS } from '@/types';

interface TourismSearchListProps {
  onStopSelect: (stop: SelectedStop, initialTourism?: TourismPlace) => void;
  mobileCompact?: boolean;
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
}: TourismSearchListProps) {
  const {
    allTourism,
    activeCategories,
    allBusStations,
    setAllBusStations,
    subwayStations,
    setTransportMode,
  } = useEcoTourStore();

  const [query, setQuery] = useState('');
  const [isLoadingStations, setIsLoadingStations] = useState(false);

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
    let bestBus: NearestTransitInfo | null = null;
    for (const s of allBusStations) {
      if (Math.abs(place.mapy - s.lat) > 0.03 || Math.abs(place.mapx - s.lng) > 0.03) continue;
      const d = haversineMeters(place.mapy, place.mapx, s.lat, s.lng);
      if (!bestBus || d < bestBus.distMeters) {
        bestBus = {
          stop: {
            type: 'bus',
            id: s.nodeId,
            name: s.nodeName,
            arsId: s.arsId,
            lat: s.lat,
            lng: s.lng,
          },
          distMeters: d,
        };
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

  return (
    <div className="flex flex-col h-full">
      {/* 검색 입력창 */}
      <div className={`bg-white border-b border-slate-100 sticky top-0 z-10 ${mobileCompact ? 'p-2.5' : 'p-3'}`}>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">
            🔍
          </span>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="관광지·식당·주소 검색 (예: 문화전당, 양림동)"
            aria-label="관광지 이름으로 검색"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-8 py-2 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-100 transition-all"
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

        {/* 추천 키워드 칩 */}
        <div className="mt-2 flex flex-wrap gap-1">
          {QUICK_KEYWORDS.map((kw) => (
            <button
              key={kw}
              type="button"
              onClick={() => setQuery(kw)}
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors border ${
                query === kw
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-emerald-50/70 text-emerald-800 border-emerald-200/80 hover:bg-emerald-100'
              }`}
            >
              #{kw}
            </button>
          ))}
        </div>
      </div>

      {/* 검색 결과 목록 */}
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
    </div>
  );
}
