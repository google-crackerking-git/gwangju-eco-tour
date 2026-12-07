'use client';

import { memo } from 'react';
import { MapMarker, CustomOverlayMap } from 'react-kakao-maps-sdk';
import type { BusStop } from '@/types';
import { useEcoTourStore } from '@/store/ecoTourStore';
import { getMarkerZoomScale } from '@/lib/map-scale';

interface BusStopMarkerProps {
  stop: BusStop;
  isSelected: boolean;
  hasTourism?: boolean;
  isMuted?: boolean;
  mapLevel?: number;
  zIndex?: number;
  onSelect: () => void;
}

// 한국형 버스정류장 표지판 형태 SVG 생성 (기둥 + 받침 + 표지판 + 버스 전면 아이콘)
function makeBusSignpostSvg(fill: string, stroke: string, strokeWidth: number, poleColor: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 46">
    <ellipse cx="18" cy="43" rx="6.5" ry="2.2" fill="#0F172A" opacity="0.28"/>
    <rect x="16" y="29" width="4" height="12.5" rx="1.5" fill="${poleColor}" stroke="#FFFFFF" stroke-width="1"/>
    <circle cx="18" cy="41.8" r="2.1" fill="${fill}" stroke="#FFFFFF" stroke-width="1"/>
    <rect x="3" y="2" width="30" height="29" rx="7" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/>
    <rect x="8" y="5.5" width="20" height="2.6" rx="1.3" fill="#FFFFFF" opacity="0.38"/>
    <rect x="9.5" y="10.2" width="17" height="13.8" rx="3" fill="#FFFFFF"/>
    <rect x="11.5" y="12.2" width="13" height="6.2" rx="1.2" fill="${fill}"/>
    <circle cx="13.2" cy="21.1" r="1.35" fill="${fill}"/>
    <circle cx="22.8" cy="21.1" r="1.35" fill="${fill}"/>
    <rect x="11" y="23.8" width="3.2" height="2.4" rx="1" fill="#FFFFFF"/>
    <rect x="21.8" y="23.8" width="3.2" height="2.4" rx="1" fill="#FFFFFF"/>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// 3가지 색상 상태별 표지판 SVG 사전 생성 (벡터 기반이라 줌 확대/축소 시 선명도 유지)
const SIGNPOST_SELECTED_SRC = makeBusSignpostSvg('#1E3A8A', '#FBBF24', 3.2, '#1E3A8A');
const SIGNPOST_COLOR_SRC = makeBusSignpostSvg('#1E3A8A', '#FFFFFF', 2.2, '#1E3A8A');
const SIGNPOST_GRAY_SRC = makeBusSignpostSvg('#94A3B8', '#FFFFFF', 2.2, '#64748B');

function BusStopMarker({
  stop,
  isSelected,
  hasTourism = true,
  isMuted = false,
  mapLevel = 5,
  zIndex,
  onSelect,
}: BusStopMarkerProps) {
  const { setSelectedStop, setNearbyTourism, selectedTourism } = useEcoTourStore();

  const scale = getMarkerZoomScale(mapLevel, isSelected);
  const baseWidth = isSelected
    ? 36
    : isMuted
      ? hasTourism
        ? 27
        : 20
      : hasTourism
        ? 30
        : 21;
  const width = Math.max(12, Math.round(baseWidth * scale));
  const height = Math.max(15, Math.round((width * 46) / 36));

  const src = isSelected
    ? SIGNPOST_SELECTED_SRC
    : isMuted
      ? SIGNPOST_GRAY_SRC
      : SIGNPOST_COLOR_SRC;

  return (
    <>
      <MapMarker
        position={{ lat: stop.lat, lng: stop.lng }}
        title={stop.nodeName}
        onClick={onSelect}
        zIndex={isSelected ? 10 : zIndex}
        image={{
          src,
          size: { width, height },
          options: {
            offset: { x: Math.round(width / 2), y: height },
          },
        }}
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
