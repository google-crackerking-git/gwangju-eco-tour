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

type SignpostVariant = 'selected' | 'color' | 'gray';

const SIGNPOST_STYLES: Record<SignpostVariant, { fill: string; stroke: string; strokeWidth: number; poleColor: string }> = {
  selected: { fill: '#1E3A8A', stroke: '#FBBF24', strokeWidth: 3.2, poleColor: '#1E3A8A' },
  color: { fill: '#1E3A8A', stroke: '#FFFFFF', strokeWidth: 2.2, poleColor: '#1E3A8A' },
  gray: { fill: '#94A3B8', stroke: '#FFFFFF', strokeWidth: 2.2, poleColor: '#64748B' },
};

const signpostSvgCache: Record<string, string> = {};

// 한국형 버스정류장 표지판 형태 SVG 생성 (width/height 명시 + 크기별 캐싱으로 카카오맵 줌 리사이즈 즉시 반영)
function getBusSignpostSvg(variant: SignpostVariant, width: number, height: number): string {
  const key = `${variant}-${width}x${height}`;
  const cached = signpostSvgCache[key];
  if (cached) return cached;

  const { fill, stroke, strokeWidth, poleColor } = SIGNPOST_STYLES[variant];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 36 46">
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
  const uri = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  signpostSvgCache[key] = uri;
  return uri;
}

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
  const width = Math.max(10, Math.round(baseWidth * scale));
  const height = Math.max(13, Math.round((width * 46) / 36));

  const variant: SignpostVariant = isSelected ? 'selected' : isMuted ? 'gray' : 'color';
  const src = getBusSignpostSvg(variant, width, height);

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
