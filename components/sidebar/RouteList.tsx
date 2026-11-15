'use client';

import { useEffect, useState } from 'react';
import { useEcoTourStore } from '@/store/ecoTourStore';
import CharacterEmptyState from '@/components/character/CharacterEmptyState';
import type { BusRoute, BusStop, SelectedStop } from '@/types';

interface RouteListProps {
  onStopSelect: (stop: SelectedStop) => void;
}

// 광주광역시 시내버스 BIS LINE_KIND 유형별 색상/라벨
const BUS_LINE_KIND_STYLE: Record<string, { label: string; bg: string; text: string; border: string }> = {
  '1': { label: '급행', bg: '#FEE2E2', text: '#DC2626', border: '#FCA5A5' },
  '2': { label: '간선', bg: '#DBEAFE', text: '#1D4ED8', border: '#93C5FD' },
  '3': { label: '지선', bg: '#DCFCE7', text: '#15803D', border: '#86EFAC' },
  '4': { label: '마을', bg: '#FEF3C7', text: '#B45309', border: '#FCD34D' },
  '5': { label: '공항', bg: '#EDE9FE', text: '#6D28D9', border: '#C4B5FD' },
};

const DEFAULT_LINE_STYLE = { label: '버스', bg: '#E2E8F0', text: '#334155', border: '#CBD5E1' };

export default function RouteList({ onStopSelect }: RouteListProps) {
  const {
    busRoutes,
    setBusRoutes,
    selectedBusRoute,
    setSelectedBusRoute,
    busStops,
    setBusStops,
    selectedRouteDir,
    setSelectedRouteDir,
  } = useEcoTourStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [isLoadingRoutes, setIsLoadingRoutes] = useState(false);
  const [isLoadingStops, setIsLoadingStops] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  // Fetch all routes on mount
  useEffect(() => {
    if (busRoutes.length > 0) return; // already cached in store
    setIsLoadingRoutes(true);
    setRouteError(null);

    fetch('/api/bus/routes')
      .then((res) => {
        if (!res.ok) throw new Error('노선 정보를 불러오지 못했습니다.');
        return res.json();
      })
      .then((json) => {
        setBusRoutes(json.data ?? []);
      })
      .catch((err: Error) => setRouteError(err.message))
      .finally(() => setIsLoadingRoutes(false));
  }, [busRoutes.length, setBusRoutes]);

  // Handle route selection → fetch stops
  async function handleRouteClick(route: BusRoute) {
    setSelectedBusRoute(route); // also clears stops/stop selection in store
    setIsLoadingStops(true);

    try {
      const res = await fetch(`/api/bus/stops?routeId=${route.routeId}`);
      if (!res.ok) throw new Error('정류장 정보를 불러오지 못했습니다.');
      const json = await res.json();
      const stops = (json.data as BusStop[]) ?? [];
      setBusStops(stops);
    } catch {
      setBusStops([]);
    } finally {
      setIsLoadingStops(false);
    }
  }

  const filtered = busRoutes.filter((r) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      r.routeNo.toLowerCase().includes(q) ||
      r.startNodeName.toLowerCase().includes(q) ||
      r.endNodeName.toLowerCase().includes(q)
    );
  });

  // ── Loading state (initial fetch) ──
  if (isLoadingRoutes) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-14">
        <span
          className="h-8 w-8 animate-spin rounded-full border-4 border-t-transparent"
          style={{ borderColor: 'var(--color-brand-navy)', borderTopColor: 'transparent' }}
          role="status"
          aria-label="로딩 중"
        />
        <p className="text-xs text-slate-400">광주 시내버스 노선을 불러오는 중...</p>
      </div>
    );
  }

  // ── Error state ──
  if (routeError) {
    return (
      <div className="flex flex-col items-center gap-2 py-10 text-center text-sm text-gray-500">
        <span>⚠️</span>
        <p>{routeError}</p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {/* Search */}
      <div className="sticky top-0 bg-white/95 backdrop-blur-xs z-10 px-3 pt-2.5 pb-2 border-b border-slate-100 space-y-2">
        <div className="relative flex items-center">
          <span className="absolute left-3 text-slate-400 text-xs pointer-events-none">🔍</span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="노선 번호 또는 정류장명 검색..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-8 py-2 text-xs sm:text-sm outline-none transition-all focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
            aria-label="버스 노선 검색"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="검색어 지우기"
              className="absolute right-2.5 w-5 h-5 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-600 text-[10px] font-bold flex items-center justify-center"
            >
              ✕
            </button>
          )}
        </div>

        {/* 노선 유형 컬러 범례 & 개수 */}
        <div className="flex items-center justify-between text-[10px] text-slate-500 px-0.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(['1', '2', '3', '4'] as const).map((k) => (
              <span key={k} className="inline-flex items-center gap-1">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: BUS_LINE_KIND_STYLE[k].text }}
                />
                <span>{BUS_LINE_KIND_STYLE[k].label}</span>
              </span>
            ))}
          </div>
          <span className="font-semibold text-slate-400">{filtered.length}개</span>
        </div>
      </div>

      {/* Route list */}
      {filtered.length === 0 ? (
        <CharacterEmptyState type="no-route" />
      ) : (
        <ul className="p-2 space-y-1.5">
          {filtered.map((route) => {
            const isSelected = selectedBusRoute?.routeId === route.routeId;
            const isLoadingThis = isSelected && isLoadingStops;
            const kindStyle = BUS_LINE_KIND_STYLE[route.routeType] ?? DEFAULT_LINE_STYLE;

            return (
              <li
                key={route.routeId}
                className={`rounded-xl border transition-all overflow-hidden ${
                  isSelected
                    ? 'border-blue-600 shadow-sm bg-blue-950'
                    : 'border-slate-200/80 bg-white hover:border-blue-300 hover:bg-blue-50/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleRouteClick(route)}
                  className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left"
                >
                  {/* Route type + number badge */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className="rounded-md px-1.5 py-0.5 text-[10px] font-extrabold border"
                      style={
                        isSelected
                          ? {
                              backgroundColor: 'rgba(255,255,255,0.18)',
                              color: '#fff',
                              borderColor: 'rgba(255,255,255,0.25)',
                            }
                          : {
                              backgroundColor: kindStyle.bg,
                              color: kindStyle.text,
                              borderColor: kindStyle.border,
                            }
                      }
                    >
                      {kindStyle.label}
                    </span>
                    <span
                      className={`text-xs sm:text-sm font-black tracking-tight min-w-[3.2rem] ${
                        isSelected ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {route.routeNo}
                    </span>
                  </div>

                  {/* Start ↔ End */}
                  <span
                    className={`min-w-0 flex-1 truncate text-xs ${
                      isSelected ? 'text-blue-100' : 'text-slate-500'
                    }`}
                  >
                    {route.startNodeName}
                    <span className="mx-1 opacity-50">↔</span>
                    {route.endNodeName}
                  </span>

                  {/* Spinner or chevron */}
                  {isLoadingThis ? (
                    <span
                      className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-t-transparent border-white"
                      role="status"
                    />
                  ) : (
                    <span className={`text-[10px] shrink-0 ${isSelected ? 'text-blue-200' : 'text-slate-300'}`}>
                      {isSelected ? '▼' : '›'}
                    </span>
                  )}
                </button>

                {isSelected && !isLoadingStops && busStops && busStops.length > 0 && (
                  <div
                    className="bg-slate-50 p-2.5 border-t border-slate-200/70 space-y-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <p className="text-[11px] text-slate-500 font-medium px-0.5">
                      방향을 선택한 뒤 지도에서 정류장을 눌러보세요 ({busStops.length}개 정류장)
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedRouteDir('up')}
                        className={`py-2 px-2.5 text-xs font-bold rounded-xl border transition-all text-center ${
                          selectedRouteDir === 'up'
                            ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <span>종점행</span>
                        <span className="text-[10px] font-normal opacity-90 block mt-0.5 truncate">
                          {route.endNodeName} 방면
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedRouteDir('down')}
                        className={`py-2 px-2.5 text-xs font-bold rounded-xl border transition-all text-center ${
                          selectedRouteDir === 'down'
                            ? 'bg-orange-500 text-white border-orange-500 shadow-sm'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <span>기점행</span>
                        <span className="text-[10px] font-normal opacity-90 block mt-0.5 truncate">
                          {route.startNodeName} 방면
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
