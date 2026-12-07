'use client';

import { memo } from 'react';
import { MapMarker, CustomOverlayMap } from 'react-kakao-maps-sdk';
import type { BusStop } from '@/types';
import { useEcoTourStore } from '@/store/ecoTourStore';

interface BusStopMarkerProps {
  stop: BusStop;
  isSelected: boolean;
  hasTourism?: boolean;
  isMuted?: boolean;
  zIndex?: number;
  onSelect: () => void;
}

function makeBusStopSvg(size: number, fill: string, stroke: string, strokeWidth: number, fontSize: number): string {
  const r = size / 2 - strokeWidth / 2;
  const cx = size / 2;
  const textY = Math.round(size * 0.67);
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${cx}" cy="${cx}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/><text x="${cx}" y="${textY}" fill="white" font-size="${fontSize}" text-anchor="middle">🚏</text></svg>`
  )}`;
}

// 5가지 상태별 정류장 아이콘 SVG 사전 생성 (모바일 다수 마커 렌더링 최적화)
const SELECTED_ICON = {
  src: makeBusStopSvg(36, '#1E3A8A', '#FBBF24', 4, 18),
  size: { width: 36, height: 36 },
};
const COLOR_NORMAL_ICON = {
  src: makeBusStopSvg(28, '#1E3A8A', '#FFFFFF', 2, 14),
  size: { width: 28, height: 28 },
};
const COLOR_SMALL_ICON = {
  src: makeBusStopSvg(18, '#1E3A8A', '#FFFFFF', 1.5, 9),
  size: { width: 18, height: 18 },
};
const GRAY_NORMAL_ICON = {
  src: makeBusStopSvg(26, '#9CA3AF', '#FFFFFF', 2, 13),
  size: { width: 26, height: 26 },
};
const GRAY_SMALL_ICON = {
  src: makeBusStopSvg(18, '#9CA3AF', '#FFFFFF', 1.5, 9),
  size: { width: 18, height: 18 },
};

function BusStopMarker({
  stop,
  isSelected,
  hasTourism = true,
  isMuted = false,
  zIndex,
  onSelect,
}: BusStopMarkerProps) {
  const { setSelectedStop, setNearbyTourism, selectedTourism } = useEcoTourStore();

  const icon = isSelected
    ? SELECTED_ICON
    : isMuted
      ? hasTourism
        ? GRAY_NORMAL_ICON
        : GRAY_SMALL_ICON
      : hasTourism
        ? COLOR_NORMAL_ICON
        : COLOR_SMALL_ICON;

  return (
    <>
      <MapMarker
        position={{ lat: stop.lat, lng: stop.lng }}
        title={stop.nodeName}
        onClick={onSelect}
        zIndex={isSelected ? 10 : zIndex}
        image={icon}
      />
      {isSelected && !selectedTourism && (
        <CustomOverlayMap
          position={{ lat: stop.lat, lng: stop.lng }}
          yAnchor={1.8}
          zIndex={20}
        >
          <div className="custom-marker-label bg-white border-2 border-blue-800 text-blue-900 pl-3 pr-2 py-1.5 rounded-lg text-sm font-bold shadow-lg whitespace-nowrap flex items-center gap-3">
            <div className="flex flex-col items-center">
              <span>{stop.nodeName}</span>
              {stop.arsId && <span className="text-[10px] text-gray-500 font-medium">{stop.arsId}</span>}
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedStop(null);
                setNearbyTourism([]);
              }}
              className="w-5 h-5 flex items-center justify-center rounded-full bg-blue-100 text-blue-800 hover:bg-blue-200 transition-colors shrink-0"
            >
              ✕
            </button>
          </div>
        </CustomOverlayMap>
      )}
    </>
  );
}

export default memo(BusStopMarker);
