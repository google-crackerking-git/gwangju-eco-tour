'use client';

import { useEffect, useState } from 'react';
import { useEcoTourStore } from '@/store/ecoTourStore';
import type { SelectedStop } from '@/types';

interface SubwayStationListProps {
  onStopSelect: (stop: SelectedStop) => void;
}

export default function SubwayStationList({ onStopSelect }: SubwayStationListProps) {
  const [isOpen, setIsOpen] = useState(true);
  const { subwayStations, setSubwayStations, selectedStop } = useEcoTourStore();

  useEffect(() => {
    if (subwayStations.length > 0) return;
    fetch('/api/subway/stations')
      .then((res) => res.json())
      .then((json) => { if (json.success) setSubwayStations(json.data); })
      .catch(console.error);
  }, [subwayStations.length, setSubwayStations]);

  return (
    <div className="flex flex-col p-2.5 space-y-2">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex w-full items-center gap-3 px-3.5 py-3 rounded-2xl text-left transition-all shadow-xs border border-purple-200 bg-gradient-to-r from-purple-50 to-indigo-50 hover:from-purple-100/80 hover:to-indigo-100/80 shrink-0"
      >
        <div className="shrink-0 rounded-xl w-9 h-9 bg-purple-600 text-white flex items-center justify-center font-bold text-base shadow-xs">
          🚇
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-extrabold text-purple-950">광주 도시철도 1호선</p>
          <p className="truncate text-[11px] text-purple-700/80 mt-0.5">녹동 ~ 평동 · 반경 500m 탐색</p>
        </div>
        <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold bg-purple-600 text-white">
          20개역
        </span>
        <span className="text-purple-500 text-xs">{isOpen ? '▲' : '▼'}</span>
      </button>

      {/* 지하철 역 목록 (노선도 타임라인 스타일) */}
      {isOpen && (
        <div className="bg-white rounded-2xl border border-slate-200/80 py-1.5 divide-y divide-slate-100/80 overflow-hidden">
          {subwayStations.map((station, idx) => {
            const cleanName = station.stationName.replace(/역$/, '');
            const isSelected =
              selectedStop?.type === 'subway' && selectedStop.id === String(station.stationId);

            return (
              <button
                type="button"
                key={station.stationId}
                onClick={() =>
                  onStopSelect({
                    type: 'subway',
                    id: String(station.stationId),
                    name: cleanName,
                    lat: station.lat,
                    lng: station.lng,
                  })
                }
                className={`w-full text-left px-3.5 py-2.5 transition-colors flex items-center justify-between ${
                  isSelected ? 'bg-purple-600 text-white' : 'hover:bg-purple-50/70'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative flex items-center justify-center w-4 shrink-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full border-2 ${
                        isSelected
                          ? 'bg-white border-purple-200 scale-110'
                          : 'bg-purple-500 border-purple-200'
                      }`}
                    />
                  </div>
                  <span
                    className={`text-[10px] font-bold tabular-nums w-4 ${
                      isSelected ? 'text-purple-200' : 'text-slate-400'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span
                    className={`text-xs sm:text-sm font-bold truncate ${
                      isSelected ? 'text-white' : 'text-slate-800'
                    }`}
                  >
                    {cleanName}역
                  </span>
                </div>
                <span
                  className={`text-[11px] font-medium shrink-0 ${
                    isSelected ? 'text-purple-100' : 'text-slate-400'
                  }`}
                >
                  {isSelected ? '선택됨' : '주변 보기 ›'}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
