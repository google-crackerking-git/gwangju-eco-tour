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
        <CustomOverlayMap position={{ lat: station.lat, lng: station.lng }} yAnchor={1.35} zIndex={30} clickable={true}>
          <div 
            className="bg-white rounded-xl shadow-xl overflow-hidden flex flex-col border border-purple-200" 
            style={{ width: '250px' }}
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
          >
            <div className="bg-purple-600 px-3 py-2 text-white font-bold flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span>🚇 {station.stationName}역</span>
                <span className="text-xs opacity-80">1호선</span>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedStop(null);
                  setNearbyTourism([]);
                }}
                className="w-6 h-6 flex items-center justify-center rounded-full bg-black/20 text-white hover:bg-black/40 transition-colors"
              >
                ✕
              </button>
            </div>
            <div className="p-3 text-sm text-gray-700 text-center">
              <p className="font-medium text-gray-800 mb-1">지하철역 주변 관광지</p>
              <p className="text-xs text-gray-500">목록에서 관광지를 선택해주세요</p>
            </div>
          </div>
        </CustomOverlayMap>
      )}
    </>
  );
}

export default memo(SubwayStationMarker);
