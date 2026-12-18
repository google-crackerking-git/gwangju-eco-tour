'use client';

import { useEffect, useMemo, useState } from 'react';
import { useEcoTourStore } from '@/store/ecoTourStore';
import CharacterEmptyState from '@/components/character/CharacterEmptyState';
import { BUS_LINE_KIND_STYLE, DEFAULT_BUS_LINE_STYLE } from '@/lib/bus-styles';
import type { BusRoute, BusStationSummary, BusStop, SelectedStop } from '@/types';

interface RouteListProps {
  onStopSelect: (stop: SelectedStop) => void;
  mobileCompact?: boolean;
  onRequestExpand?: () => void;
}

type SearchMode = 'route' | 'stop';

const DEFAULT_LINE_STYLE = DEFAULT_BUS_LINE_STYLE;
const MAX_STOP_RESULTS = 60;

export default function RouteList({
  onStopSelect,
  mobileCompact = false,
  onRequestExpand,
}: RouteListProps) {
  const {
    busRoutes,
    setBusRoutes,
    allBusStations,
    setAllBusStations,
    selectedBusRoute,
    setSelectedBusRoute,
    busStops,
    setBusStops,
    selectedRouteDir,
    setSelectedRouteDir,
    selectedStop,
  } = useEcoTourStore();

  const [searchMode, setSearchMode] = useState<SearchMode>('route');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoadingRoutes, setIsLoadingRoutes] = useState(false);
  const [isLoadingStations, setIsLoadingStations] = useState(false);
  const [isLoadingStops, setIsLoadingStops] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [stationError, setStationError] = useState<string | null>(null);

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

  async function loadBusStations() {
    if (allBusStations.length > 0 || isLoadingStations) return;
    setIsLoadingStations(true);
    setStationError(null);

    try {
      const res = await fetch('/api/bus/stations');
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || '정류장 목록을 불러오지 못했습니다.');
      }
      setAllBusStations((json.data as BusStationSummary[]) ?? []);
    } catch (err) {
      setStationError(err instanceof Error ? err.message : '정류장 목록 조회 실패');
    } finally {
      setIsLoadingStations(false);
    }
  }

  function handleSearchModeChange(mode: SearchMode) {
    setSearchMode(mode);
    if (mode === 'stop') {
      void loadBusStations();
    }
  }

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

  function handleStationClick(station: BusStationSummary) {
    onStopSelect({
      type: 'bus',
      id: station.nodeId,
      name: station.nodeName,
      arsId: station.arsId,
      lat: station.lat,
      lng: station.lng,
    });
  }

  const filteredRoutes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return busRoutes;
    return busRoutes.filter(
      (r) =>
        r.routeNo.toLowerCase().includes(q) ||
        r.startNodeName.toLowerCase().includes(q) ||
        r.endNodeName.toLowerCase().includes(q)
    );
  }, [busRoutes, searchQuery]);

  const filteredStations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const exact: BusStationSummary[] = [];
    const prefix: BusStationSummary[] = [];
    const partial: BusStationSummary[] = [];

    for (const s of allBusStations) {
      const nameLower = s.nodeName.toLowerCase();
      const arsLower = s.arsId.toLowerCase();
      const idLower = s.nodeId.toLowerCase();

      if (arsLower === q || nameLower === q || idLower === q) {
        exact.push(s);
      } else if (arsLower.startsWith(q) || nameLower.startsWith(q)) {
        prefix.push(s);
      } else if (nameLower.includes(q) || arsLower.includes(q)) {
        partial.push(s);
      }
    }

    return [...exact, ...prefix, ...partial].slice(0, MAX_STOP_RESULTS);
  }, [allBusStations, searchQuery]);

  // ── Loading state (initial route fetch) ──
  if (searchMode === 'route' && isLoadingRoutes) {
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
  if (searchMode === 'route' && routeError) {
    return (
      <div className="flex flex-col items-center gap-2 py-10 text-center text-sm text-gray-500">
        <span>⚠️</span>
        <p>{routeError}</p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {/* Search Header */}
      <div className={`sticky top-0 bg-white/95 backdrop-blur-xs z-10 border-b border-slate-100 ${mobileCompact ? 'px-2.5 pt-1.5 pb-1.5 space-y-1.5' : 'px-3 pt-2.5 pb-2 space-y-2'}`}>
        {/* 검색 대상 체크 선택 (노선번호 vs 정류장명·번호) */}
        <div
          role="radiogroup"
          aria-label="검색 대상 선택"
          className="grid grid-cols-2 gap-1.5"
        >
          <button
            type="button"
            role="radio"
            aria-checked={searchMode === 'route'}
            onClick={() => handleSearchModeChange('route')}
            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-bold transition-all ${
              searchMode === 'route'
                ? 'border-blue-600 bg-blue-50 text-blue-900 shadow-2xs'
                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
            }`}
          >
            <span
              className={`flex h-3.5 w-3.5 items-center justify-center rounded border text-[9px] leading-none ${
                searchMode === 'route'
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-300 bg-white text-transparent'
              }`}
            >
              ✓
            </span>
            <span>노선번호 검색</span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={searchMode === 'stop'}
            onClick={() => handleSearchModeChange('stop')}
            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-bold transition-all ${
              searchMode === 'stop'
                ? 'border-blue-600 bg-blue-50 text-blue-900 shadow-2xs'
                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
            }`}
          >
            <span
              className={`flex h-3.5 w-3.5 items-center justify-center rounded border text-[9px] leading-none ${
                searchMode === 'stop'
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-300 bg-white text-transparent'
              }`}
            >
              ✓
            </span>
            <span>정류장명 · 번호</span>
          </button>
        </div>

        {/* 검색 입력창 */}
        <div className="relative flex items-center">
          <span className="absolute left-3 text-slate-400 text-xs pointer-events-none">🔍</span>
          <input
            type="text"
            value={searchQuery}
            onFocus={() => {
              if (mobileCompact) onRequestExpand?.();
            }}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              searchMode === 'route'
                ? '노선 번호 또는 기점·종점 검색 (예: 518)'
                : '정류장명 또는 정류장번호 검색 (예: 전남여고, 1128)'
            }
            className={`w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-8 text-xs sm:text-sm outline-none transition-all focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100 ${mobileCompact ? 'py-1.5' : 'py-2'}`}
            aria-label={searchMode === 'route' ? '노선번호 검색' : '정류장명 또는 정류장번호 검색'}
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

        {/* 하위 범례 / 검색 결과 수 */}
        {searchMode === 'route' ? (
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
            <span className="font-semibold text-slate-400">{filteredRoutes.length}개</span>
          </div>
        ) : (
          <div className="flex items-center justify-between text-[10px] text-slate-500 px-0.5">
            <span>정류장 이름 또는 4자리 번호(ARS ID)로 검색</span>
            <span className="font-semibold text-slate-400">
              {searchQuery.trim()
                ? `${filteredStations.length}${filteredStations.length === MAX_STOP_RESULTS ? '+' : ''}개`
                : `총 ${allBusStations.length.toLocaleString()}개`}
            </span>
          </div>
        )}
      </div>

      {/* Results List */}
      {searchMode === 'route' ? (
        filteredRoutes.length === 0 ? (
          <CharacterEmptyState type="no-route" />
        ) : (
          <ul className="p-2 space-y-1.5">
            {filteredRoutes.map((route) => {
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
                                backgroundColor: 'rgba(255,255,255,0.16)',
                                color: '#FFFFFF',
                                borderColor: 'rgba(255,255,255,0.28)',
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
                        className={`min-w-[44px] text-sm font-extrabold ${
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
        )
      ) : isLoadingStations ? (
        <div className="flex flex-col items-center justify-center gap-2 py-12">
          <span
            className="h-7 w-7 animate-spin rounded-full border-4 border-t-transparent"
            style={{ borderColor: 'var(--color-brand-navy)', borderTopColor: 'transparent' }}
            role="status"
            aria-label="정류장 로딩 중"
          />
          <p className="text-xs text-slate-400">광주 버스 정류장 정보를 불러오는 중...</p>
        </div>
      ) : stationError ? (
        <div className="flex flex-col items-center gap-2 py-8 px-4 text-center text-xs text-rose-600">
          <span>⚠️</span>
          <p>{stationError}</p>
          <button
            type="button"
            onClick={() => void loadBusStations()}
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 transition-colors"
          >
            다시 시도
          </button>
        </div>
      ) : !searchQuery.trim() ? (
        <div className="flex flex-col items-center justify-center gap-1.5 py-10 px-4 text-center">
          <span className="text-2xl">🚏</span>
          <p className="text-xs font-bold text-slate-700">정류장명 또는 정류장번호를 입력하세요</p>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            예: <span className="font-semibold text-slate-600">전남여고</span>,{' '}
            <span className="font-semibold text-slate-600">금남로</span>,{' '}
            <span className="font-semibold text-slate-600">1128</span>
          </p>
        </div>
      ) : filteredStations.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-1.5 py-10 px-4 text-center">
          <span className="text-2xl">🔍</span>
          <p className="text-xs font-bold text-slate-700">일치하는 정류장이 없습니다</p>
          <p className="text-[11px] text-slate-400">정류장 이름이나 4자리 정류장번호를 다시 확인해 주세요.</p>
        </div>
      ) : (
        <ul className="p-2 space-y-1.5">
          {filteredStations.map((station) => {
            const isSelected = selectedStop?.type === 'bus' && selectedStop.id === station.nodeId;
            return (
              <li
                key={station.nodeId}
                className={`rounded-xl border transition-all overflow-hidden ${
                  isSelected
                    ? 'border-blue-600 bg-blue-950 shadow-sm'
                    : 'border-slate-200/80 bg-white hover:border-blue-300 hover:bg-blue-50/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleStationClick(station)}
                  className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left"
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm ${
                      isSelected ? 'bg-white/15 text-white' : 'bg-blue-50 text-blue-800'
                    }`}
                  >
                    🚏
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`truncate text-xs sm:text-sm font-extrabold ${
                          isSelected ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {station.nodeName}
                      </span>
                      {station.arsId && (
                        <span
                          className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold border ${
                            isSelected
                              ? 'border-white/25 bg-white/15 text-blue-100'
                              : 'border-slate-200 bg-slate-100 text-slate-600'
                          }`}
                        >
                          {station.arsId}
                        </span>
                      )}
                    </div>
                    {station.nextStop && (
                      <p
                        className={`mt-0.5 truncate text-[11px] ${
                          isSelected ? 'text-blue-200' : 'text-slate-500'
                        }`}
                      >
                        → {station.nextStop} 방면
                      </p>
                    )}
                  </div>
                  <span className={`text-[10px] shrink-0 ${isSelected ? 'text-blue-200' : 'text-slate-300'}`}>
                    ›
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
