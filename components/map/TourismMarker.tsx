import { useState, useEffect } from 'react';
import { MapMarker, CustomOverlayMap } from 'react-kakao-maps-sdk';
import type { TourismPlace } from '@/types';
import { CONTENT_TYPE_COLORS, CONTENT_TYPE_ICONS } from '@/types';
import { useEcoTourStore } from '@/store/ecoTourStore';
import Image from 'next/image';
import { getPetPolicy } from '@/lib/petPolicy';

interface TourismMarkerProps {
  place: TourismPlace;
  isSelected?: boolean;
  onSelect: () => void;
}

// 거리 계산 함수 (Haversine)
function getDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3;
  const p1 = lat1 * Math.PI / 180;
  const p2 = lat2 * Math.PI / 180;
  const dp = (lat2 - lat1) * Math.PI / 180;
  const dl = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export default function TourismMarker({ place, isSelected, onSelect }: TourismMarkerProps) {
  const [hovered, setHovered] = useState(false);
  const [detailInfo, setDetailInfo] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const { allTourism, setSelectedTourism, selectedStop, isMapDetailOpen, setMapDetailOpen } = useEcoTourStore();

  useEffect(() => {
    if (isSelected && !detailInfo && !loading) {
      setLoading(true);
      fetch(`/api/tourism/detail?contentId=${place.contentId}&title=${encodeURIComponent(place.title)}&addr1=${encodeURIComponent(place.addr1 || '')}`)
        .then(res => res.json())
        .then(data => {
          if (data.success) setDetailInfo(data.data);
          setLoading(false);
        })
        .catch(() => setLoading(false));
    }
  }, [isSelected, detailInfo, loading, place.contentId, place.title, place.addr1]);

  const color = CONTENT_TYPE_COLORS[place.contentTypeId] ?? '#666666';
  const icon = CONTENT_TYPE_ICONS[place.contentTypeId] ?? '📍';
  const petPolicy = getPetPolicy(place, detailInfo?.petInfo);

  // 로컬 연관 관광지 계산 (반경 500m 이내)
  const relatedPlaces = allTourism.filter(p => 
    p.contentId !== place.contentId && 
    getDistance(place.mapy, place.mapx, p.mapy, p.mapx) <= 500
  ).slice(0, 3); // 최대 3개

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
        onClick={onSelect}
        onMouseOver={() => setHovered(true)}
        onMouseOut={() => setHovered(false)}
        image={{
          src: `data:image/svg+xml;utf8,${isSelected ? selectedMarkerSvg : markerSvg}`,
          size: isSelected ? { width: 36, height: 36 } : { width: 28, height: 28 },
        }}
      />
      {hovered && !isSelected && (
        <CustomOverlayMap position={{ lat: place.mapy, lng: place.mapx }} yAnchor={2.2} zIndex={20}>
          <div className="px-2 py-1 rounded-lg text-white text-xs font-semibold shadow-lg whitespace-nowrap" style={{ backgroundColor: color }}>
            {icon} {place.title}
          </div>
        </CustomOverlayMap>
      )}
      {/* 도보 폴리라인이 표시 중(selectedStop 존재)일 때는 선을 가리지 않도록 마커 위 라벨 팝업을 숨깁니다. */}
      {isSelected && !isMapDetailOpen && !selectedStop && (
        <CustomOverlayMap position={{ lat: place.mapy, lng: place.mapx }} yAnchor={1.85} zIndex={25} clickable={true}>
          <div
            className="flex items-center gap-1.5 rounded-full border-2 bg-white pl-2.5 pr-1.5 py-1 shadow-lg whitespace-nowrap"
            style={{ borderColor: color }}
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-xs font-extrabold text-slate-900 max-w-[160px] truncate">
              {icon} {place.title}
            </span>
            <button
              type="button"
              onClick={() => setMapDetailOpen(true)}
              className="rounded-full bg-slate-100 hover:bg-blue-100 text-slate-700 hover:text-blue-800 px-2 py-0.5 text-[10px] font-bold transition-colors"
            >
              상세 ▾
            </button>
            <button
              type="button"
              aria-label="닫기"
              onClick={() => {
                setMapDetailOpen(false);
                setSelectedTourism(null);
              }}
              className="w-5 h-5 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center text-[10px] font-bold"
            >
              ✕
            </button>
          </div>
        </CustomOverlayMap>
      )}
      {isSelected && isMapDetailOpen && (
        <CustomOverlayMap position={{ lat: place.mapy, lng: place.mapx }} yAnchor={1.15} zIndex={30} clickable={true}>
          <div 
            className="bg-white rounded-xl shadow-xl overflow-hidden flex flex-col relative" 
            style={{ width: 'min(320px, calc(100vw - 2rem))', maxHeight: 'min(420px, 50dvh)' }}
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
          >
            {/* 접기 / 닫기 버튼 */}
            <div className="absolute top-2 right-2 flex items-center gap-1.5 z-20">
              <button
                type="button"
                aria-label="간략히 보기"
                onClick={(e) => {
                  e.stopPropagation();
                  setMapDetailOpen(false);
                }}
                className="px-2 h-7 rounded-full bg-black/55 text-white text-[11px] font-bold flex items-center justify-center hover:bg-black/75 transition-colors shadow-sm"
              >
                경로 보기 ▲
              </button>
              <button
                type="button"
                aria-label="닫기"
                onClick={(e) => {
                  e.stopPropagation();
                  setMapDetailOpen(false);
                  setSelectedTourism(null);
                }}
                className="w-7 h-7 rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/75 transition-colors shadow-sm"
              >
                ✕
              </button>
            </div>

            {/* Header Image or Gallery */}
            {detailInfo?.gallery?.length > 0 ? (
              <div className="relative w-full h-36 bg-gray-100 shrink-0 flex overflow-x-auto snap-x">
                {detailInfo.gallery.map((img: string, i: number) => (
                  <a key={i} href={img} target="_blank" rel="noreferrer" className="relative w-full h-full shrink-0 snap-center block">
                    <Image src={img} alt={`${place.title} 사진 ${i+1}`} fill className="object-cover" />
                  </a>
                ))}
                <div className="absolute bottom-2 right-2 bg-black/50 text-white px-2 py-0.5 rounded text-xs pointer-events-none">
                  {detailInfo.gallery.length}장
                </div>
              </div>
            ) : place.firstimage ? (
              <a href={place.firstimage} target="_blank" rel="noreferrer" className="relative w-full h-36 bg-gray-100 shrink-0 block">
                <Image src={place.firstimage} alt={place.title} fill className="object-cover" />
              </a>
            ) : (
              <div className="w-full h-24 bg-gray-100 flex items-center justify-center text-3xl shrink-0">
                {icon}
              </div>
            )}
            
            <div className="p-4 overflow-y-auto">
              <div className="flex justify-between items-start mb-1">
                <h3 className="font-bold text-base text-gray-900 leading-tight">{place.title}</h3>
                <div className="flex flex-col items-end gap-1">
                  {petPolicy && (
                    <span className={`shrink-0 ${petPolicy.badgeClass} text-[10px] px-1.5 py-0.5 rounded font-bold border ${petPolicy.badgeBorder}`}>
                      {petPolicy.badgeText}
                    </span>
                  )}
                  <a 
                    href={(() => {
                      const safePlaceTitle = encodeURIComponent(place.title.replace(/,/g, ''));
                      return `https://map.kakao.com/link/to/${safePlaceTitle},${place.mapy},${place.mapx}`;
                    })()}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 bg-blue-600 text-white text-[10px] px-2 py-1 rounded font-bold hover:bg-blue-700 transition-colors"
                  >
                    🚶 길찾기
                  </a>
                </div>
              </div>
              <p className="text-xs text-gray-500 mb-2 leading-snug">{place.addr1}</p>
              {place.tel && <p className="text-sm text-blue-600 mb-3">📞 {place.tel}</p>}
              
              {/* 추가 상세 정보 (overview) */}
              <div className="mt-3 pt-3 border-t border-gray-100">
                <p className="text-xs text-gray-600 leading-relaxed whitespace-pre-wrap">
                  {place.overview || detailInfo?.overview || '상세 정보를 불러오는 중입니다...'}
                </p>
              </div>

              {/* 반려동물 정보 (API 데이터가 있는 경우에만 표시) */}
              {petPolicy && (
                <div className={`mt-3 pt-2.5 p-2.5 rounded-lg border text-xs ${petPolicy.badgeBg}`}>
                  <div className="flex items-center justify-between mb-1">
                    <p className="font-bold flex items-center gap-1 text-[11px] text-gray-800">
                      <span>🐾</span> {petPolicy.statusTitle}
                    </p>
                    <span className="text-[9px] bg-emerald-600 text-white font-bold px-1.5 py-0.5 rounded">
                      반려동물 동반가능
                    </span>
                  </div>
                  <div className="text-[11px] text-gray-700 space-y-0.5">
                    {petPolicy.rules.slice(0, 2).map((rule, idx) => (
                      <p key={idx} className="leading-snug">
                        • {rule}
                      </p>
                    ))}
                  </div>
                  {petPolicy.transitTip && (
                    <p className="text-[10px] text-blue-900 mt-1.5 pt-1 border-t border-gray-200/50">
                      🚌 {petPolicy.transitTip}
                    </p>
                  )}
                </div>
              )}

              {/* 연관 관광지 (500m 이내) */}
              {relatedPlaces.length > 0 && (
                <div className="mt-4 pt-3 border-t border-gray-100">
                  <h4 className="text-xs font-bold text-gray-800 mb-2">🚶 주변 도보 500m 연관 관광지</h4>
                  <div className="space-y-1.5">
                    {relatedPlaces.map(rp => (
                      <button
                        key={rp.contentId}
                        onClick={() => setSelectedTourism(rp)}
                        className="w-full text-left text-xs p-2 rounded bg-gray-50 hover:bg-blue-50 text-gray-700 transition-colors flex items-center justify-between"
                      >
                        <span className="truncate flex-1">{CONTENT_TYPE_ICONS[rp.contentTypeId]} {rp.title}</span>
                        <span className="text-blue-500 font-medium ml-2">{Math.round(getDistance(place.mapy, place.mapx, rp.mapy, rp.mapx))}m</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </CustomOverlayMap>
      )}
    </>
  );
}
