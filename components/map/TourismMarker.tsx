'use client';

import { memo, useState } from 'react';
import { MapMarker, CustomOverlayMap } from 'react-kakao-maps-sdk';
import type { TourismContentType, TourismPlace } from '@/types';
import { CONTENT_TYPE_COLORS, CONTENT_TYPE_ICONS } from '@/types';
import { useEcoTourStore } from '@/store/ecoTourStore';
import { getMarkerZoomScale } from '@/lib/map-scale';

interface TourismMarkerProps {
  place: TourismPlace;
  isSelected?: boolean;
  mapLevel?: number;
  onSelect: () => void;
}

// Figma 디자인 키트(Marker / Tourism) 기반 5종 카테고리 물방울 핀 벡터 글리프
const CATEGORY_GLYPHS: Record<TourismContentType, string> = {
  // 12: 관광지 (고전 건축물/박물관)
  12: `<path d="M18 9.2 L10.5 13.5 H25.5 Z" fill="#FFFFFF"/>
    <rect x="12" y="14.6" width="2.2" height="6.2" rx="0.6" fill="#FFFFFF"/>
    <rect x="16.9" y="14.6" width="2.2" height="6.2" rx="0.6" fill="#FFFFFF"/>
    <rect x="21.8" y="14.6" width="2.2" height="6.2" rx="0.6" fill="#FFFFFF"/>
    <rect x="10.5" y="21.4" width="15" height="2.1" rx="0.8" fill="#FFFFFF"/>`,
  // 14: 문화시설 (전시 액자)
  14: `<rect x="10.5" y="10.5" width="15" height="12" rx="2.2" fill="none" stroke="#FFFFFF" stroke-width="2"/>
    <circle cx="14.5" cy="14.2" r="1.4" fill="#FFFFFF"/>
    <path d="M12.2 20.6 L16.2 16.5 L19.2 19.2 L21.4 17.2 L23.8 20.6 Z" fill="#FFFFFF"/>`,
  // 39: 음식점 (포크 & 나이프)
  39: `<path d="M13 10.2 V14.8 C13 16 14 16.8 15 16.8 V23.2 M11.6 10.2 V14.2 M14.4 10.2 V14.2 M15 10.2 V14.2" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M21.5 10.2 C23.2 10.2 23.6 12.2 23.6 14.5 C23.6 16.2 22.8 17 21.5 17.2 V23.2" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  // 32: 숙박 (침대)
  32: `<path d="M10.5 11.5 V22.5 M10.5 18.5 H25.5 V22.5 M25.5 18.5 V15.5 C25.5 14.2 24.4 13.5 23 13.5 H16.5 V18.5" stroke="#FFFFFF" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <circle cx="13.8" cy="15.3" r="1.6" fill="#FFFFFF"/>`,
  // 38: 쇼핑 (쇼핑백)
  38: `<path d="M12 13.5 H24 L23 22.8 C22.9 23.3 22.4 23.6 21.8 23.6 H14.2 C13.6 23.6 13.1 23.3 13 22.8 Z" fill="none" stroke="#FFFFFF" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="M15 13.5 V12 C15 10.3 16.3 9.2 18 9.2 C19.7 9.2 21 10.3 21 12 V13.5" fill="none" stroke="#FFFFFF" stroke-width="1.9" stroke-linecap="round"/>`,
};

const FALLBACK_GLYPH = `<circle cx="18" cy="16.5" r="4.5" fill="#FFFFFF"/>`;

function makeTourismPinSvg(fill: string, glyph: string, stroke: string, strokeWidth: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 44">
    <ellipse cx="18" cy="41.5" rx="5.5" ry="1.8" fill="#0F172A" opacity="0.28"/>
    <path d="M18 2 C9.7 2 3 8.7 3 17 C3 27.2 18 40 18 40 C18 40 33 27.2 33 17 C33 8.7 26.3 2 18 2 Z" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="round"/>
    ${glyph}
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const CONTENT_TYPES: TourismContentType[] = [12, 14, 39, 32, 38];

const TOURISM_PIN_DEFAULT = Object.fromEntries(
  CONTENT_TYPES.map((type) => [
    type,
    makeTourismPinSvg(CONTENT_TYPE_COLORS[type], CATEGORY_GLYPHS[type], '#FFFFFF', 2.2),
  ])
) as Record<TourismContentType, string>;

const TOURISM_PIN_SELECTED = Object.fromEntries(
  CONTENT_TYPES.map((type) => [
    type,
    makeTourismPinSvg(CONTENT_TYPE_COLORS[type], CATEGORY_GLYPHS[type], '#FBBF24', 3.2),
  ])
) as Record<TourismContentType, string>;

const FALLBACK_DEFAULT_SRC = makeTourismPinSvg('#475569', FALLBACK_GLYPH, '#FFFFFF', 2.2);
const FALLBACK_SELECTED_SRC = makeTourismPinSvg('#475569', FALLBACK_GLYPH, '#FBBF24', 3.2);

function TourismMarker({ place, isSelected, mapLevel = 5, onSelect }: TourismMarkerProps) {
  const [hovered, setHovered] = useState(false);
  const { setSidebarOpen, setMobileSheetOpen } = useEcoTourStore();
  const scale = getMarkerZoomScale(mapLevel, Boolean(isSelected));
  const width = Math.max(14, Math.round((isSelected ? 36 : 28) * scale));
  const height = Math.max(17, Math.round((width * 44) / 36));

  const color = CONTENT_TYPE_COLORS[place.contentTypeId] ?? '#475569';
  const icon = CONTENT_TYPE_ICONS[place.contentTypeId] ?? '📍';
  const src = isSelected
    ? (TOURISM_PIN_SELECTED[place.contentTypeId] ?? FALLBACK_SELECTED_SRC)
    : (TOURISM_PIN_DEFAULT[place.contentTypeId] ?? FALLBACK_DEFAULT_SRC);

  return (
    <>
      <MapMarker
        position={{ lat: place.mapy, lng: place.mapx }}
        title={place.title}
        zIndex={isSelected ? 18 : 8}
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
          src,
          size: { width, height },
          options: {
            offset: { x: Math.round(width / 2), y: height },
          },
        }}
      />
      {hovered && !isSelected && (
        <CustomOverlayMap position={{ lat: place.mapy, lng: place.mapx }} yAnchor={2.1} zIndex={20}>
          <div className="px-2 py-1 rounded-lg text-white text-xs font-semibold shadow-lg whitespace-nowrap pointer-events-none" style={{ backgroundColor: color }}>
            {icon} {place.title}
          </div>
        </CustomOverlayMap>
      )}
    </>
  );
}

export default memo(TourismMarker);
