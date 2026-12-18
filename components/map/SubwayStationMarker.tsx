'use client';

import { memo } from 'react';
import { MapMarker, CustomOverlayMap } from 'react-kakao-maps-sdk';
import type { SubwayStation } from '@/types';
import { useEcoTourStore } from '@/store/ecoTourStore';
import { getMarkerZoomScale } from '@/lib/map-scale';

interface SubwayStationMarkerProps {
  station: SubwayStation;
  isSelected: boolean;
  hasTourism?: boolean;
  mapLevel?: number;
  onSelect: () => void;
}

const subwaySvgCache: Record<string, string> = {};

// Figma 디자인 키트(Marker / Subway Station) 기반 광주 1호선 지하철역 핀 SVG
function getSubwayPinSvg(isSelected: boolean, width: number, height: number): string {
  const key = `${isSelected ? 'sel' : 'def'}-${width}x${height}`;
  const cached = subwaySvgCache[key];
  if (cached) return cached;

  const stroke = isSelected ? '#FBBF24' : '#FFFFFF';
  const strokeWidth = isSelected ? 3.2 : 2.2;
  const tipStrokeWidth = isSelected ? 1.8 : 1.4;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 36 44">
    <ellipse cx="18" cy="41.5" rx="6" ry="2" fill="#0F172A" opacity="0.28"/>
    <path d="M13 30 L18 40 L23 30 Z" fill="#7C3AED" stroke="${stroke}" stroke-width="${tipStrokeWidth}" stroke-linejoin="round"/>
    <rect x="3" y="2" width="30" height="29" rx="8" fill="#7C3AED" stroke="${stroke}" stroke-width="${strokeWidth}"/>
    <rect x="10.5" y="7" width="15" height="16.5" rx="3.5" fill="#FFFFFF"/>
    <rect x="12.8" y="9.5" width="10.4" height="6.5" rx="1.5" fill="#7C3AED"/>
    <circle cx="14.2" cy="19.5" r="1.4" fill="#7C3AED"/>
    <circle cx="21.8" cy="19.5" r="1.4" fill="#7C3AED"/>
    <path d="M13 24 L10.5 27.5 M23 24 L25.5 27.5 M11.5 26.2 L24.5 26.2" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`;
  const uri = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  subwaySvgCache[key] = uri;
  return uri;
}

function SubwayStationMarker({ station, isSelected, mapLevel = 5, onSelect }: SubwayStationMarkerProps) {
  const { setSelectedStop, setNearbyTourism, selectedTourism } = useEcoTourStore();
  const scale = getMarkerZoomScale(mapLevel, isSelected);
  const width = Math.max(12, Math.round((isSelected ? 36 : 28) * scale));
  const height = Math.max(15, Math.round((width * 44) / 36));
  const src = getSubwayPinSvg(isSelected, width, height);

  return (
    <>
      <MapMarker
        position={{ lat: station.lat, lng: station.lng }}
        title={station.stationName}
        onClick={onSelect}
        zIndex={isSelected ? 15 : 5}
        image={{
          src,
          size: { width, height },
          options: {
            offset: { x: Math.round(width / 2), y: height },
          },
        }}
      />
      {isSelected && !selectedTourism && (
        <CustomOverlayMap position={{ lat: station.lat, lng: station.lng }} yAnchor={1.85} zIndex={25}>
          <div className="bg-white border-2 border-purple-700 text-purple-900 pl-2.5 pr-1.5 py-1 rounded-full text-xs font-bold shadow-lg whitespace-nowrap flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 rounded-full bg-purple-700 text-white text-[10px] font-extrabold leading-none">
              {station.lineNumber}호선
            </span>
            <span>
              {station.stationName.endsWith('역') ? station.stationName : `${station.stationName}역`}
            </span>
            <button
              type="button"
              aria-label="선택된 역 닫기"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedStop(null);
                setNearbyTourism([]);
              }}
              className="w-4.5 h-4.5 flex items-center justify-center rounded-full bg-purple-100 text-purple-800 hover:bg-purple-200 transition-colors text-[10px] shrink-0"
            >
              ✕
            </button>
          </div>
        </CustomOverlayMap>
      )}
    </>
  );
}

export default memo(SubwayStationMarker);
