import { useState } from 'react';
import { MapMarker, CustomOverlayMap } from 'react-kakao-maps-sdk';
import type { TourismPlace } from '@/types';
import { CONTENT_TYPE_COLORS, CONTENT_TYPE_ICONS } from '@/types';
import { useEcoTourStore } from '@/store/ecoTourStore';
import { getMarkerZoomScale } from '@/lib/map-scale';

interface TourismMarkerProps {
  place: TourismPlace;
  isSelected?: boolean;
  mapLevel?: number;
  onSelect: () => void;
}

export default function TourismMarker({ place, isSelected, mapLevel = 5, onSelect }: TourismMarkerProps) {
  const [hovered, setHovered] = useState(false);
  const { setSidebarOpen, setMobileSheetOpen } = useEcoTourStore();
  const scale = getMarkerZoomScale(mapLevel, Boolean(isSelected));
  const iconSize = Math.max(14, Math.round((isSelected ? 36 : 28) * scale));

  const color = CONTENT_TYPE_COLORS[place.contentTypeId] ?? '#666666';
  const icon = CONTENT_TYPE_ICONS[place.contentTypeId] ?? '📍';

  const markerSvg = encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">
      <circle cx="14" cy="14" r="14" fill="${color}" stroke="white" stroke-width="2" opacity="0.95"/>
      <text x="14" y="18.5" fill="white" font-size="12" text-anchor="middle">${icon}</text>
    </svg>
  `);
  const selectedMarkerSvg = encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36">
      <circle cx="18" cy="18" r="16" fill="${color}" stroke="#FBBF24" stroke-width="4"/>
      <text x="18" y="23.5" fill="white" font-size="16" text-anchor="middle">${icon}</text>
    </svg>
  `);

  return (
    <>
      <MapMarker
        position={{ lat: place.mapy, lng: place.mapx }}
        title={place.title}
        onClick={() => {
          onSelect();
          // 지도 위 폴리라인을 가리는 플로팅 팝업 대신 사이드바/바텀시트 상세 카드를 엽니다.
          if (typeof window !== 'undefined') {
            if (window.innerWidth >= 768) {
              setSidebarOpen(true);
            } else {
              setMobileSheetOpen(true);
            }
          }
        }}
        onMouseOver={() => setHovered(true)}
        onMouseOut={() => setHovered(false)}
        image={{
          src: `data:image/svg+xml;utf8,${isSelected ? selectedMarkerSvg : markerSvg}`,
          size: { width: iconSize, height: iconSize },
        }}
      />
      {hovered && !isSelected && (
        <CustomOverlayMap position={{ lat: place.mapy, lng: place.mapx }} yAnchor={2.2} zIndex={20}>
          <div className="px-2 py-1 rounded-lg text-white text-xs font-semibold shadow-lg whitespace-nowrap pointer-events-none" style={{ backgroundColor: color }}>
            {icon} {place.title}
          </div>
        </CustomOverlayMap>
      )}
    </>
  );
}
