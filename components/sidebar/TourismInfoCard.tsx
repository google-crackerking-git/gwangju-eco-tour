import Image from 'next/image';
import { useState, useEffect, useRef } from 'react';
import type { TourismPlace, FavoritePlace, VisitRecord } from '@/types';
import { CONTENT_TYPE_LABELS, CONTENT_TYPE_ICONS, CONTENT_TYPE_COLORS } from '@/types';
import FavoriteButton from '@/components/my/FavoriteButton';
import VisitButton from '@/components/my/VisitButton';
import { useEcoTourStore } from '@/store/ecoTourStore';
import { getPetPolicy } from '@/lib/petPolicy';
import { calculateWalkEcoStats, formatCo2Grams } from '@/lib/eco-carbon';

interface TourismInfoCardProps {
  place: TourismPlace;
  nearestStopName: string;
  onClose: () => void;
  compact?: boolean;
}

// 거리 계산 함수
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

export default function TourismInfoCard({
  place,
  nearestStopName,
  onClose,
  compact = true,
}: TourismInfoCardProps) {
  const [imageError, setImageError] = useState(false);
  const [detailInfo, setDetailInfo] = useState<any>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [isManuallyExpanded, setIsManuallyExpanded] = useState(!compact);
  const cardRef = useRef<HTMLDivElement>(null);
  const { allTourism, selectedTourism, setSelectedTourism, updateTourismCoord, selectedStop, walkRoute } = useEcoTourStore();

  const isSelectedOnMap = selectedTourism?.contentId === place.contentId;
  const isExpanded = !compact || isManuallyExpanded || isSelectedOnMap;

  useEffect(() => {
    if (isSelectedOnMap && cardRef.current) {
      cardRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [isSelectedOnMap]);

  useEffect(() => {
    if (!place || !isExpanded || detailInfo) return;
    const controller = new AbortController();
    setIsDetailLoading(true);
    fetch(
      `/api/tourism/detail?contentId=${encodeURIComponent(place.contentId)}&contentTypeId=${place.contentTypeId}&title=${encodeURIComponent(place.title)}&addr1=${encodeURIComponent(place.addr1 || '')}&mapy=${place.mapy}&mapx=${place.mapx}`,
      { signal: controller.signal }
    )
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setDetailInfo(data.data);
          const vc = data.data?.verifiedCoord;
          if (vc && Number.isFinite(vc.lat) && Number.isFinite(vc.lng)) {
            updateTourismCoord(place.contentId, vc.lat, vc.lng);
          }
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        console.error(err);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsDetailLoading(false);
        }
      });
    return () => controller.abort();
  }, [place, isExpanded, detailInfo]);

  const categoryColor = CONTENT_TYPE_COLORS[place.contentTypeId];
  const categoryIcon = CONTENT_TYPE_ICONS[place.contentTypeId];
  const categoryLabel = CONTENT_TYPE_LABELS[place.contentTypeId];
  const petPolicy = getPetPolicy(place, detailInfo?.petInfo);

  // 주변 관광지 (500m 이내)
  const relatedPlaces = allTourism.filter(p =>
    p.contentId !== place.contentId &&
    getDistance(place.mapy, place.mapx, p.mapy, p.mapx) <= 500
  ).slice(0, 3);

  const favoriteData: Omit<FavoritePlace, 'savedAt'> = {
    placeId: place.contentId,
    title: place.title,
    contentTypeId: place.contentTypeId,
    mapX: place.mapx,
    mapY: place.mapy,
    firstimage: place.firstimage,
    nearestStop: nearestStopName,
  };

  const visitData: Omit<VisitRecord, 'visitId' | 'visitedAt'> = {
    placeId: place.contentId,
    title: place.title,
    contentTypeId: place.contentTypeId,
    mapX: place.mapx,
    mapY: place.mapy,
    firstimage: place.firstimage,
    nearestStop: nearestStopName,
  };

  const handleDirections = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const safePlaceTitle = encodeURIComponent(place.title.replace(/,/g, ''));
    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

    if (isMobile) {
      // 모바일: 정류장을 출발지로 설정하여 카카오맵 앱 도보 경로 즉시 실행
      const schemeUrl = selectedStop
        ? `kakaomap://route?sp=${selectedStop.lat},${selectedStop.lng}&ep=${place.mapy},${place.mapx}&by=FOOT`
        : `kakaomap://route?ep=${place.mapy},${place.mapx}&by=FOOT`;

      window.location.href = schemeUrl;
    } else if (selectedStop) {
      // PC: 카카오웹맵은 WCONGNAMUL 좌표계만 출발지 지원하므로 API 통해 변환 후 오픈
      const newWindow = window.open('', '_blank');
      if (newWindow) {
        newWindow.document.write('<div style="display:flex;justify-content:center;align-items:center;height:100vh;font-family:sans-serif;font-size:18px;color:#333;">카카오맵 길찾기를 준비 중입니다...</div>');

        try {
          const safeStopName = encodeURIComponent(selectedStop.name.replace(/,/g, ''));
          const res = await fetch(`/api/kakao/route-url?sLat=${selectedStop.lat}&sLng=${selectedStop.lng}&sName=${safeStopName}&eLat=${place.mapy}&eLng=${place.mapx}&eName=${safePlaceTitle}`);
          const data = await res.json();

          if (data.url) {
            newWindow.location.href = data.url;
          } else {
            newWindow.close();
            alert('경로를 생성하지 못했습니다.');
          }
        } catch {
          newWindow.close();
          alert('경로 생성 중 오류가 발생했습니다.');
        }
      }
    } else {
      window.open(`https://map.kakao.com/link/to/${safePlaceTitle},${place.mapy},${place.mapx}`, '_blank');
    }
  };

  const handleToggleExpand = () => {
    if (!compact) return;
    if (isExpanded) {
      setIsManuallyExpanded(false);
      if (isSelectedOnMap) onClose();
    } else {
      setIsManuallyExpanded(true);
      setSelectedTourism(place);
    }
  };

  // 컴팩트 요약 카드 뷰
  if (!isExpanded) {
    return (
      <div
        onClick={handleToggleExpand}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleToggleExpand();
          }
        }}
        className="bg-white rounded-2xl border border-gray-200/90 hover:border-blue-300 shadow-xs hover:shadow-md transition-all p-2.5 flex items-center gap-3 cursor-pointer"
      >
        <div className="relative w-16 h-16 rounded-xl overflow-hidden bg-gray-100 shrink-0">
          {place.firstimage && !imageError ? (
            <Image
              src={place.firstimage}
              alt={place.title}
              fill
              className="object-cover"
              sizes="64px"
              onError={() => setImageError(true)}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-2xl text-gray-300">
              {categoryIcon}
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1 flex-wrap">
            <span
              className="px-1.5 py-0.5 rounded-full text-white text-[10px] font-bold shrink-0"
              style={{ backgroundColor: categoryColor }}
            >
              {categoryIcon} {categoryLabel}
            </span>
            <span className="text-[11px] font-bold text-blue-800 bg-blue-50 px-1.5 py-0.5 rounded-full">
              {Math.round(place.dist)}m
            </span>
            {petPolicy && (
              <span className={`${petPolicy.badgeClass} text-[10px] px-1.5 py-0.5 rounded font-bold border ${petPolicy.badgeBorder}`}>
                🐾 동반가능
              </span>
            )}
          </div>
          <h3 className="font-bold text-sm text-gray-900 truncate">{place.title}</h3>
          {place.addr1 && <p className="text-[11px] text-gray-500 truncate">{place.addr1}</p>}
        </div>

        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleDirections}
            className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold shadow-xs transition-colors"
            title="길찾기"
          >
            🧭 길찾기
          </button>
          <span className="text-[10px] text-gray-400 font-medium">상세 ▾</span>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={cardRef}
      className={`scroll-mt-3 bg-white rounded-2xl shadow-lg overflow-hidden animate-fade-in-up border flex flex-col ${
        isSelectedOnMap ? 'border-blue-400 ring-2 ring-blue-100' : 'border-gray-100'
      }`}
    >
      {/* 이미지 영역 */}
      {detailInfo?.gallery?.length > 0 ? (
        <div className="relative w-full h-44 sm:h-52 bg-gray-100 shrink-0 flex overflow-x-auto snap-x">
          {detailInfo.gallery.map((img: string, i: number) => (
            <a key={i} href={img} target="_blank" rel="noopener noreferrer" className="relative w-full h-full shrink-0 snap-center block">
              <Image src={img} alt={`${place.title} 사진 ${i + 1}`} fill className="object-cover" sizes="(max-width: 768px) 100vw, 380px" />
            </a>
          ))}
          <div className="absolute bottom-2 right-2 bg-black/50 text-white px-2 py-0.5 rounded text-xs z-10 pointer-events-none">
            {detailInfo.gallery.length}장
          </div>
          {/* 카테고리 배지 */}
          <div className="absolute top-2 left-2 px-2 py-1 rounded-full text-white text-xs font-bold z-10 pointer-events-none" style={{ backgroundColor: categoryColor }}>
            {categoryIcon} {categoryLabel}
          </div>
          <button
            type="button"
            onClick={handleToggleExpand}
            aria-label="카드 접기"
            className="absolute top-2 right-2 px-2.5 h-7 rounded-full bg-black/50 text-white text-xs font-bold flex items-center justify-center hover:bg-black/70 transition-colors z-10"
          >
            {compact ? '접기 ▲' : '✕'}
          </button>
        </div>
      ) : (
        <div
          className={`relative w-full bg-gray-100 shrink-0 ${
            place.firstimage && !imageError ? 'h-36 sm:h-44' : 'h-20 sm:h-28'
          }`}
        >
          {place.firstimage && !imageError ? (
            <Image
              src={place.firstimage}
              alt={place.title}
              fill
              className="object-cover"
              sizes="(max-width: 768px) 100vw, 380px"
              onError={() => setImageError(true)}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-400 gap-2">
              <span className="text-2xl">📸</span>
              <span className="text-xs font-medium">이미지 없음</span>
            </div>
          )}

          {/* 카테고리 배지 */}
          <div className="absolute top-2 left-2 px-2 py-1 rounded-full text-white text-xs font-bold z-10 pointer-events-none" style={{ backgroundColor: categoryColor }}>
            {categoryIcon} {categoryLabel}
          </div>
          <button
            type="button"
            onClick={handleToggleExpand}
            aria-label="카드 접기"
            className="absolute top-2 right-2 px-2.5 h-7 rounded-full bg-black/50 text-white text-xs font-bold flex items-center justify-center hover:bg-black/70 transition-colors z-10"
          >
            {compact ? '접기 ▲' : '✕'}
          </button>
        </div>
      )}

      {/* 정보 영역 (부모 스크롤 사용) */}
      <div className="p-4 space-y-3">
        <div>
          <div className="flex justify-between items-start gap-2">
            <h3 className="font-bold text-base sm:text-lg text-gray-900 leading-tight">{place.title}</h3>
            <div className="flex flex-col gap-1 items-end shrink-0">
              {place.isHeritage && (
                <span className="bg-amber-100 text-amber-800 text-[10px] px-2 py-0.5 rounded font-bold border border-amber-300 whitespace-nowrap shadow-sm">
                  국가유산 지정구역
                </span>
              )}
              {place.isPath && (
                <span className="bg-emerald-100 text-emerald-800 text-[10px] px-2 py-0.5 rounded font-bold border border-emerald-300 whitespace-nowrap shadow-sm">
                  🥾 둘레길
                </span>
              )}
              {place.isOfficial && (
                <span className="bg-purple-100 text-purple-700 text-[10px] px-2 py-0.5 rounded font-bold border border-purple-200 whitespace-nowrap">
                  🏅 광주 관광명소
                </span>
              )}
              {petPolicy && (
                <span className={`${petPolicy.badgeClass} text-[10px] px-2 py-0.5 rounded font-bold border ${petPolicy.badgeBorder} whitespace-nowrap shadow-sm`}>
                  {petPolicy.badgeText}
                </span>
              )}
            </div>
          </div>
          {place.addr1 && <p className="text-xs sm:text-sm text-gray-500 mt-1">📍 {place.addr1}</p>}
        </div>

        {/* 정류장 및 도보 이동 정보 */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded-full bg-blue-50 text-blue-900 border border-blue-100">
            🚏 {nearestStopName}에서 {Math.round(place.dist)}m
          </div>
          {isSelectedOnMap && walkRoute && (
            <div className="flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
              🚶 도보 약 {Math.max(1, Math.round(walkRoute.duration / 60))}분 · {walkRoute.distance}m
              {walkRoute.isFallback && <span className="text-[10px] font-normal text-emerald-600">(직선)</span>}
            </div>
          )}
        </div>

        {/* 탄소중립 에코 이동 효과 */}
        {(() => {
          const walkMeters = isSelectedOnMap && walkRoute ? walkRoute.distance : Math.round(place.dist || 0);
          const eco = calculateWalkEcoStats(walkMeters, selectedStop?.type ?? 'bus');
          return (
            <div className="rounded-xl bg-gradient-to-r from-emerald-50 to-teal-50/70 border border-emerald-200/80 p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-extrabold text-emerald-900 flex items-center gap-1">
                  <span>🌱</span> 대중교통 + 도보 에코 절감 효과
                </p>
                <p className="text-[11px] text-emerald-800/90 mt-0.5 leading-snug">
                  자가용 대비 <strong>CO₂ {formatCo2Grams(eco.tripCo2SavedGrams)} 절감</strong> · 도보 약 <strong>{eco.caloriesKcal}kcal</strong> 소모
                </p>
              </div>
              <span className="shrink-0 rounded-lg bg-white/90 border border-emerald-200 px-2 py-1 text-[10px] font-bold text-emerald-800 whitespace-nowrap">
                🌲 소나무 {eco.pineTreeDays}일치
              </span>
            </div>
          );
        })()}

        {/* 연락처/홈페이지 */}
        {(place.tel || detailInfo?.intro?.infoCenter || detailInfo?.homepage) && (
          <div className="space-y-1">
            {(place.tel || detailInfo?.intro?.infoCenter) && (
              <a
                href={`tel:${(place.tel || detailInfo?.intro?.infoCenter).replace(/[^0-9-]/g, '')}`}
                className="flex items-center gap-2 text-xs sm:text-sm text-gray-600 hover:text-blue-600"
              >
                <span>📞</span>
                <span className="truncate">{place.tel || detailInfo?.intro?.infoCenter}</span>
              </a>
            )}
            {detailInfo?.homepage && (
              <a
                href={detailInfo.homepage}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-xs sm:text-sm text-blue-700 hover:underline"
              >
                <span>🌐</span>
                <span className="truncate">공식 홈페이지 바로가기</span>
              </a>
            )}
          </div>
        )}

        {/* TourAPI 이용 안내 (운영시간·휴무일·요금·주차·대표메뉴 등) */}
        {detailInfo?.intro && (
          <div className="mt-2 rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-1.5 text-xs text-slate-700">
            <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5 mb-1">
              <span>🕒</span> 이용 안내
            </h4>
            {detailInfo.intro.useTime && (
              <p className="flex items-start gap-2">
                <span className="font-semibold text-slate-500 shrink-0 w-14">이용시간</span>
                <span className="whitespace-pre-line leading-snug">{detailInfo.intro.useTime}</span>
              </p>
            )}
            {detailInfo.intro.restDate && (
              <p className="flex items-start gap-2">
                <span className="font-semibold text-slate-500 shrink-0 w-14">휴무일</span>
                <span className="whitespace-pre-line leading-snug">{detailInfo.intro.restDate}</span>
              </p>
            )}
            {detailInfo.intro.useFee && (
              <p className="flex items-start gap-2">
                <span className="font-semibold text-slate-500 shrink-0 w-14">이용요금</span>
                <span className="whitespace-pre-line leading-snug">{detailInfo.intro.useFee}</span>
              </p>
            )}
            {detailInfo.intro.extraLabel && detailInfo.intro.extraValue && (
              <p className="flex items-start gap-2">
                <span className="font-semibold text-slate-500 shrink-0 w-14">{detailInfo.intro.extraLabel}</span>
                <span className="whitespace-pre-line leading-snug">{detailInfo.intro.extraValue}</span>
              </p>
            )}
            {detailInfo.intro.parking && (
              <p className="flex items-start gap-2">
                <span className="font-semibold text-slate-500 shrink-0 w-14">주차</span>
                <span className="whitespace-pre-line leading-snug">{detailInfo.intro.parking}</span>
              </p>
            )}
          </div>
        )}

        {/* 상세 설명 */}
        <div className="mt-3 pt-3 border-t border-gray-100">
          <h4 className="font-bold text-sm text-gray-800 mb-1.5">상세 정보</h4>
          <p className="text-xs sm:text-sm text-gray-600 leading-relaxed whitespace-pre-wrap">
            {place.overview ||
              detailInfo?.overview ||
              (isDetailLoading ? '상세 정보를 불러오는 중입니다...' : '등록된 상세 설명이 없습니다.')}
          </p>
        </div>

        {/* 무장애 여행 편의정보 (TourAPI KorWithService2 데이터가 있는 경우 표시) */}
        {Array.isArray(detailInfo?.barrierFree) && detailInfo.barrierFree.length > 0 && (
          <div className="mt-2 rounded-xl bg-indigo-50/70 border border-indigo-200/80 p-3 space-y-1.5 text-xs text-indigo-950">
            <h4 className="font-bold text-indigo-900 text-xs flex items-center gap-1.5 mb-1">
              <span>♿</span> 무장애 여행 편의정보
            </h4>
            {detailInfo.barrierFree.map((item: { label: string; value: string }, idx: number) => (
              <p key={idx} className="flex items-start gap-2">
                <span className="font-semibold text-indigo-700 shrink-0 w-20">{item.label}</span>
                <span className="leading-snug text-slate-700">{item.value}</span>
              </p>
            ))}
          </div>
        )}

        {/* 반려동물 동반 상세 정보 (API 데이터가 있는 경우에만 표시) */}
        {petPolicy && (
          <div className={`mt-3 pt-3 rounded-xl p-3.5 border ${petPolicy.badgeBg}`}>
            <div className="flex items-center justify-between mb-2">
              <h4 className="font-bold text-xs text-gray-800 flex items-center gap-1.5">
                <span>🐾</span> {petPolicy.statusTitle}
              </h4>
              <span className="text-[10px] bg-emerald-600 text-white font-bold px-1.5 py-0.5 rounded shadow-xs">
                반려동물 동반가능
              </span>
            </div>
            <div className="text-xs text-gray-700 space-y-1.5">
              {petPolicy.rules.map((rule, idx) => (
                <p key={idx} className="flex items-start gap-1.5">
                  <span className="text-emerald-600 font-bold mt-0.5">•</span>
                  <span className="leading-snug">{rule}</span>
                </p>
              ))}
            </div>
            {petPolicy.transitTip && (
              <div className="mt-2.5 pt-2 border-t border-gray-200/60 flex items-center gap-1.5 text-[11px] text-gray-600">
                <span>🚌</span>
                <span className="font-medium text-blue-900">{petPolicy.transitTip}</span>
              </div>
            )}
          </div>
        )}

        {/* 연관 관광지 (500m 이내) */}
        {relatedPlaces.length > 0 && (
          <div className="mt-3 pt-3 border-t border-gray-100">
            <h4 className="font-bold text-sm text-gray-800 mb-2">🚶 주변 도보 500m 연관 관광지</h4>
            <div className="space-y-2">
              {relatedPlaces.map(rp => (
                <button
                  type="button"
                  key={rp.contentId}
                  onClick={() => setSelectedTourism(rp)}
                  className="w-full text-left text-xs sm:text-sm p-2.5 rounded-lg bg-gray-50 hover:bg-blue-50 text-gray-700 transition-colors flex items-center justify-between border border-gray-100 hover:border-blue-200"
                >
                  <span className="truncate flex-1 font-medium">{CONTENT_TYPE_ICONS[rp.contentTypeId]} {rp.title}</span>
                  <span className="text-blue-600 font-bold ml-2 text-xs">{Math.round(getDistance(place.mapy, place.mapx, rp.mapy, rp.mapx))}m</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 액션 버튼들 */}
      <div className="flex gap-2 p-4 pt-3 border-t border-gray-100 bg-white">
        <button
          type="button"
          onClick={handleDirections}
          className="flex-1 text-center py-2.5 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-colors flex items-center justify-center gap-1 shadow-sm text-sm"
        >
          <span>🧭</span> 길찾기
        </button>
        <FavoriteButton placeId={place.contentId} placeData={favoriteData} />
        <VisitButton placeData={visitData} />
      </div>
    </div>
  );
}
