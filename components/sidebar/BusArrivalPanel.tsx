'use client';

import { useCallback, useEffect, useState } from 'react';
import { getBusLineKindStyle } from '@/lib/bus-styles';
import type { BusArrivalInfo } from '@/types';

interface BusArrivalPanelProps {
  stopId: string;
  arsId?: string;
  selectedRouteId?: string;
  compact?: boolean;
}

const METRO_LABELS: Record<string, string> = {
  '1': '나주',
  '2': '담양',
  '3': '장성',
  '4': '화순',
};

const MAX_COLLAPSED_ITEMS = 3;

export default function BusArrivalPanel({
  stopId,
  arsId,
  selectedRouteId,
  compact = false,
}: BusArrivalPanelProps) {
  const [arrivals, setArrivals] = useState<BusArrivalInfo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedTimeLabel, setUpdatedTimeLabel] = useState<string>('');
  const [isOpen, setIsOpen] = useState(!compact);
  const [showAll, setShowAll] = useState(false);

  const fetchArrivals = useCallback(async (signal?: AbortSignal, forceRefresh = false) => {
    setIsLoading(true);
    setError(null);
    try {
      const qs = forceRefresh ? '&refresh=1' : '';
      const res = await fetch(`/api/bus/arrivals?stopId=${encodeURIComponent(stopId)}${qs}`, {
        cache: 'no-store',
        signal,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || '도착 정보를 불러오지 못했습니다.');
      }
      setArrivals(json.data ?? []);
      const now = json.updatedAt ? new Date(json.updatedAt) : new Date();
      setUpdatedTimeLabel(
        now.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : '도착 정보 조회 실패');
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, [stopId]);

  useEffect(() => {
    setShowAll(false);
    setIsOpen(!compact);
    const controller = new AbortController();
    fetchArrivals(controller.signal, false);

    return () => {
      controller.abort();
    };
  }, [fetchArrivals, compact]);

  const visibleArrivals = showAll ? arrivals : arrivals.slice(0, MAX_COLLAPSED_ITEMS);
  const hiddenCount = Math.max(0, arrivals.length - MAX_COLLAPSED_ITEMS);
  const compactSummary = isLoading
    ? '조회 중...'
    : error
      ? '한도 초과/조회 실패'
      : arrivals.length === 0
        ? '도착 예정 없음'
        : arrivals
            .slice(0, 2)
            .map((a) => `${a.lineName}번 ${a.arriveSoon ? '곧도착' : `${a.remainMin}분`}`)
            .join(' · ');

  return (
    <div className={`${compact ? 'mb-2' : 'mb-3'} rounded-2xl border border-blue-100 bg-white shadow-xs overflow-hidden`}>
      {/* 헤더 */}
      <div className={`flex items-center justify-between gap-2 bg-gradient-to-r from-blue-50/90 to-emerald-50/60 px-3 ${compact && !isOpen ? 'py-1.5' : 'py-2 border-b border-blue-100/80'}`}>
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="flex items-center gap-1.5 min-w-0 text-left flex-1"
        >
          <span className="text-sm shrink-0">🚌</span>
          {compact && !isOpen ? (
            <span className="text-[11px] font-bold text-slate-800 truncate">
              {compactSummary}
            </span>
          ) : (
            <>
              <span className="text-xs font-extrabold text-slate-800 truncate">
                실시간 도착 정보
              </span>
              {arsId && (
                <span className="shrink-0 rounded-md bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 border border-slate-200/80">
                  {arsId}
                </span>
              )}
            </>
          )}
          {!isLoading && !error && (
            <span className="shrink-0 rounded-full bg-blue-600/10 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
              {arrivals.length}대
            </span>
          )}
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {updatedTimeLabel && !isLoading && (
            <span className="text-[10px] text-slate-400 tabular-nums hidden sm:inline">
              {updatedTimeLabel}
            </span>
          )}
          <button
            type="button"
            onClick={() => fetchArrivals(undefined, true)}
            disabled={isLoading}
            aria-label="버스 도착 정보 새로고침"
            title="도착 정보 새로고침"
            className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-slate-600 border border-slate-200 hover:bg-blue-50 hover:text-blue-700 transition-colors disabled:opacity-50"
          >
            <svg
              className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-label={isOpen ? '도착 정보 접기' : '도착 정보 펼치기'}
            className="text-[10px] font-bold text-slate-500 hover:text-slate-700 px-1.5 py-0.5 rounded-md bg-white/80 border border-slate-200/70"
          >
            {isOpen ? '접기 ▲' : '보기 ▼'}
          </button>
        </div>
      </div>

      {/* 본문 */}
      {isOpen && (
        <div className={compact ? 'p-2' : 'p-2.5'}>
          {isLoading && arrivals.length === 0 ? (
            <div className="space-y-1.5 py-1">
              <div className="h-9 rounded-xl bg-slate-100 animate-pulse" />
              <div className="h-9 rounded-xl bg-slate-100 animate-pulse" />
            </div>
          ) : error ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-rose-50 px-3 py-2 text-[11px] text-rose-700">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => fetchArrivals()}
                className="shrink-0 font-bold underline hover:no-underline"
              >
                다시 시도
              </button>
            </div>
          ) : arrivals.length === 0 ? (
            <p className="py-2 text-center text-[11px] text-slate-500">
              현재 도착 예정인 버스 정보가 없습니다.
            </p>
          ) : (
            <div className="space-y-1.5">
              {visibleArrivals.map((item, idx) => {
                const style = getBusLineKindStyle(item.lineKind);
                const isSelectedRoute = Boolean(selectedRouteId && item.lineId === selectedRouteId);
                const metroLabel = METRO_LABELS[item.metroFlag];

                return (
                  <div
                    key={`${item.lineId}-${item.remainMin}-${idx}`}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition-colors ${
                      isSelectedRoute
                        ? 'border-blue-300 bg-blue-50/70'
                        : 'border-slate-100 bg-slate-50/70'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold border"
                          style={{
                            backgroundColor: style.bg,
                            color: style.text,
                            borderColor: style.border,
                          }}
                        >
                          {style.label}
                        </span>
                        <span className="text-xs font-extrabold text-slate-900 truncate">
                          {item.lineName}
                        </span>
                        {isSelectedRoute && (
                          <span className="shrink-0 rounded-full bg-blue-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                            선택 노선
                          </span>
                        )}
                        {item.lowBus && (
                          <span className="shrink-0 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700">
                            저상
                          </span>
                        )}
                        {metroLabel && (
                          <span className="shrink-0 rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[9px] font-semibold text-slate-600">
                            {metroLabel}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">
                        {item.dirEnd ? `${item.dirEnd} 방면` : ''}
                        {item.currStopName ? ` · 현재 ${item.currStopName}` : ''}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      {item.arriveSoon ? (
                        <span className="inline-block rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-extrabold text-white shadow-xs animate-pulse">
                          곧 도착
                        </span>
                      ) : (
                        <span className="text-xs font-extrabold text-blue-800 tabular-nums">
                          {item.remainMin}분
                        </span>
                      )}
                      <p className="mt-0.5 text-[10px] text-slate-500 tabular-nums">
                        {item.remainStop > 0 ? `${item.remainStop}정거장 전` : '전 정류장'}
                      </p>
                    </div>
                  </div>
                );
              })}

              {hiddenCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowAll((prev) => !prev)}
                  className="w-full rounded-xl border border-slate-200/80 bg-slate-50 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  {showAll ? '간략히 보기 ▲' : `도착 예정 버스 전체 보기 (+${hiddenCount}대)`}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
