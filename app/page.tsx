// 메인 지도 페이지
'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useEcoTourStore } from '@/store/ecoTourStore';
import TransportPanel from '@/components/sidebar/TransportPanel';
import TourismInfoCard from '@/components/sidebar/TourismInfoCard';
import BusArrivalPanel from '@/components/sidebar/BusArrivalPanel';
import BottomMenuBar from '@/components/navigation/BottomMenuBar';
import CharacterLoader from '@/components/character/CharacterLoader';
import CharacterEmptyState from '@/components/character/CharacterEmptyState';
import OnboardingModal from '@/components/guide/OnboardingModal';
import NoticeModal from '@/components/notice/NoticeModal';
import AboutModal from '@/components/about/AboutModal';
import TourismExploreModal from '@/components/tourism/TourismExploreModal';
import VisitorCounter from '@/components/analytics/VisitorCounter';
import { haversineMeters, isPlaceServedByStop } from '@/lib/transit-match';
import type { SelectedStop, TourismPlace } from '@/types';

// 카카오 지도는 SSR 불가 → 클라이언트에서만 로드
const EcoTourMap = dynamic(() => import('@/components/map/EcoTourMap'), {
  ssr: false,
  loading: () => <CharacterLoader />,
});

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

export default function HomePage() {
  // 모바일 하단 시트 자유 높이 조절 (상단 핸들 바 드래그 시 52px ~ 화면 88% 자유 조절)
  const [isMobileTransportCollapsed, setIsMobileTransportCollapsed] = useState(false);
  const [transportSheetHeightPx, setTransportSheetHeightPx] = useState<number | null>(null);
  const [detailSheetHeightPx, setDetailSheetHeightPx] = useState<number | null>(null);
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);

  const dragStateRef = useRef<{
    target: 'transport' | 'detail';
    startY: number;
    startHeight: number;
    maxHeight: number;
    didDrag: boolean;
  } | null>(null);

  const getMainAreaHeight = () => {
    const el = document.getElementById('main-map-area');
    return el?.clientHeight || Math.round(window.innerHeight * 0.84);
  };

  const getDefaultSheetPx = (ratio = 0.44) => Math.round(getMainAreaHeight() * ratio);

  const handleSheetPointerDown = (
    target: 'transport' | 'detail',
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    // 내부 버튼(크게/접기/닫기 등) 클릭 시 드래그 시작 방지
    if ((e.target as HTMLElement).closest('button')) return;

    const sheetEl = document.getElementById(
      target === 'transport' ? 'mobile-transport-sheet' : 'mobile-tourism-sheet'
    );
    const currentHeight = sheetEl?.getBoundingClientRect().height || getDefaultSheetPx(0.44);
    const maxHeight = Math.round(getMainAreaHeight() * 0.88);

    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      target,
      startY: e.clientY,
      startHeight: currentHeight,
      maxHeight,
      didDrag: false,
    };
    setIsDraggingSheet(true);
  };

  const handleSheetPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state) return;

    const deltaY = state.startY - e.clientY; // 위로 끌면 +값
    if (Math.abs(deltaY) >= 5) {
      state.didDrag = true;
    }
    if (!state.didDrag) return;

    const clamped = Math.max(52, Math.min(state.maxHeight, Math.round(state.startHeight + deltaY)));
    if (state.target === 'transport') {
      if (isMobileTransportCollapsed && clamped > 68) {
        setIsMobileTransportCollapsed(false);
      }
      setTransportSheetHeightPx(clamped);
    } else {
      if (!isMobileSheetOpen && clamped > 68) {
        setMobileSheetOpen(true);
      }
      setDetailSheetHeightPx(clamped);
    }
  };

  const handleSheetPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state) return;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const deltaY = state.startY - e.clientY;
    const finalHeight = Math.max(52, Math.min(state.maxHeight, Math.round(state.startHeight + deltaY)));

    if (!state.didDrag) {
      // 단순 탭: 접기/열기 토글
      if (state.target === 'transport') {
        if (isMobileTransportCollapsed) {
          setIsMobileTransportCollapsed(false);
          setTransportSheetHeightPx(getDefaultSheetPx(0.44));
        } else {
          setIsMobileTransportCollapsed(true);
        }
      } else {
        if (!isMobileSheetOpen) {
          setMobileSheetOpen(true);
          setDetailSheetHeightPx(getDefaultSheetPx(0.44));
        } else {
          setMobileSheetOpen(false);
        }
      }
    } else if (finalHeight <= 76) {
      // 바닥 가까이 끌어내리면 깔끔하게 접기
      if (state.target === 'transport') {
        setIsMobileTransportCollapsed(true);
      } else {
        setMobileSheetOpen(false);
      }
    } else {
      // 사용자가 놓은 높이를 그대로 유지
      if (state.target === 'transport') {
        setIsMobileTransportCollapsed(false);
        setTransportSheetHeightPx(finalHeight);
      } else {
        setMobileSheetOpen(true);
        setDetailSheetHeightPx(finalHeight);
      }
    }

    dragStateRef.current = null;
    setIsDraggingSheet(false);
  };
  const {
    selectedStop,
    selectedBusRoute,
    nearbyTourism,
    setSelectedTourism,
    setNearbyTourism,
    setSelectedStop,
    setIsTourismLoading,
    isTourismLoading,
    isSidebarOpen,
    setSidebarOpen,
    isMobileSheetOpen,
    setMobileSheetOpen,
    activeCategories,
    setAllTourism,
    allTourism,
  } = useEcoTourStore();

  // 초기 로딩 시 모든 관광지 데이터 미리 가져오기 (활성 공지 여부는 NoticeModal과 스토어 공유)
  useEffect(() => {
    fetch('/api/tourism/all')
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setAllTourism(data.data);
        }
      })
      .catch(err => console.error('Failed to fetch all tourism data:', err));
  }, [setAllTourism]);

  // 정류장/역 클릭 시 관광지 조회 (관광지 검색에서 진입한 경우 initialTourism 자동 선택)
  const handleStopSelect = useCallback(async (stop: SelectedStop, initialTourism?: TourismPlace) => {
    setSelectedStop(stop);
    setNearbyTourism([]);
    setSelectedTourism(initialTourism ?? null);
    setIsTourismLoading(true);
    setMobileSheetOpen(true);
    setDetailSheetHeightPx(null);

    try {
      const nearby = allTourism
        .map(p => {
          const dist = haversineMeters(stop.lat, stop.lng, p.mapy, p.mapx);
          return { ...p, dist };
        })
        .filter(p => isPlaceServedByStop(stop, p, p.dist))
        .sort((a, b) => a.dist - b.dist);

      if (initialTourism && !nearby.some(p => p.contentId === initialTourism.contentId)) {
        const dist = haversineMeters(stop.lat, stop.lng, initialTourism.mapy, initialTourism.mapx);
        nearby.unshift({ ...initialTourism, dist });
      }
        
      setNearbyTourism(nearby);
    } catch {
      console.error('관광지 조회 실패');
    } finally {
      setIsTourismLoading(false);
    }
  }, [setSelectedStop, setNearbyTourism, setSelectedTourism, setIsTourismLoading, setMobileSheetOpen, allTourism]);

  const filteredTourism = nearbyTourism.filter((p) =>
    activeCategories.includes(p.contentTypeId)
  );

  return (
    <div className="flex flex-col h-[100dvh] overflow-hidden">
      <OnboardingModal />
      <NoticeModal />
      <AboutModal />
      <TourismExploreModal onStopSelect={handleStopSelect} />
      {/* ─── 모바일 전용 슬림 상단 브랜드 바 (데스크톱에서는 좌측 사이드바에 통합) ── */}
      <header
        className="md:hidden flex items-center justify-between px-3.5 py-2 shadow-md border-b border-white/15 z-40 shrink-0"
        style={{
          background: 'linear-gradient(135deg, #162E6E 0%, #1E448A 58%, #216E4E 100%)',
        }}
      >
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="flex items-center gap-2.5 text-left min-w-0 focus:outline-none group"
          title="홈으로 새로고침"
        >
          <Image
            src="/characters/1.기본형(정면).png"
            alt="오매나"
            width={32}
            height={32}
            className="rounded-full bg-white/20 ring-2 ring-white/30 shadow-sm shrink-0 group-hover:scale-105 transition-transform"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-white font-black text-sm leading-tight tracking-tight truncate">
                광주에코투어
              </h1>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-400/25 text-emerald-100 border border-emerald-300/30 tracking-wider">
                ECO
              </span>
            </div>
            <p className="text-blue-100/85 text-[10px] truncate">
              탄소중립 대중교통 여행 가이드
            </p>
          </div>
        </button>
        <VisitorCounter variant="mobile" />
      </header>

      {/* ─── 상단 메인 영역 (사이드바 + 지도 맵 — 하단 메뉴바 위에서 표시) ──────── */}
      <div id="main-map-area" className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* 사이드바 (데스크탑/태블릿) */}
        <aside className={`hidden md:flex flex-col border-r border-gray-200 bg-white overflow-hidden shrink-0 transition-all duration-300 ease-in-out ${isSidebarOpen ? 'w-80 lg:w-96' : 'w-0 border-r-0 opacity-0'}`}>
          {/* 데스크탑 사이드바 상단 브랜드 헤더 */}
          <div
            className="px-4 py-3.5 shrink-0 border-b border-white/15 shadow-xs"
            style={{
              background: 'linear-gradient(135deg, #162E6E 0%, #1E448A 58%, #216E4E 100%)',
            }}
          >
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex items-center gap-3 text-left w-full min-w-0 focus:outline-none group"
              title="홈으로 새로고침"
            >
              <Image
                src="/characters/1.기본형(정면).png"
                alt="오매나"
                width={40}
                height={40}
                className="rounded-full bg-white/20 ring-2 ring-white/30 shadow-sm shrink-0 group-hover:scale-105 transition-transform"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h1 className="text-white font-black text-base leading-tight tracking-tight truncate">
                    광주에코투어
                  </h1>
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-400/25 text-emerald-100 border border-emerald-300/30 tracking-wider">
                    ECO
                  </span>
                </div>
                <p className="text-blue-100/85 text-xs truncate mt-0.5">
                  탄소중립 대중교통 여행 가이드
                </p>
              </div>
            </button>
            <VisitorCounter variant="desktop" />
          </div>

          {/* 교통 선택 패널 */}
          <div className="flex-1 min-h-[180px] overflow-y-auto">
            <TransportPanel onStopSelect={handleStopSelect} />
          </div>

          {/* 관광지 정보 패널 */}
          {selectedStop && (
            <div className="border-t-2 border-blue-100 overflow-y-auto max-h-[52dvh] bg-gray-50/40">
              <div className="p-3">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="text-[11px] text-gray-500 font-medium">선택된 정류장/역</p>
                    <p className="font-bold text-sm" style={{ color: '#1E3A8A' }}>
                      🚏 {selectedStop.name}
                      {selectedStop.arsId && (
                        <span className="ml-1.5 text-[11px] font-medium text-gray-500">
                          ({selectedStop.arsId})
                        </span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="선택된 정류장 닫기"
                    onClick={() => { setSelectedStop(null); setNearbyTourism([]); }}
                    className="w-7 h-7 rounded-full bg-gray-100 text-gray-500 hover:bg-gray-200 flex items-center justify-center text-xs transition-colors"
                  >
                    ✕
                  </button>
                </div>

                {selectedStop.type === 'bus' && (
                  <BusArrivalPanel
                    stopId={selectedStop.id}
                    arsId={selectedStop.arsId}
                    selectedRouteId={selectedBusRoute?.routeId}
                  />
                )}

                {isTourismLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <Image
                      src="/characters/5. 응용형(자전거).png"
                      alt="로딩중"
                      width={80}
                      height={80}
                      className="omona-bounce"
                    />
                  </div>
                ) : filteredTourism.length === 0 ? (
                  <CharacterEmptyState type="no-tourism" />
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-gray-500">
                      <span>반경 {selectedStop.type === 'subway' ? 500 : 300}m 내 {filteredTourism.length}개 장소</span>
                      <span className="text-[11px] text-blue-600 font-medium">터치하여 상세보기</span>
                    </div>
                    {filteredTourism.map((place) => (
                      <TourismInfoCard
                        key={place.contentId}
                        place={place}
                        nearestStopName={selectedStop.name}
                        onClose={() => setSelectedTourism(null)}
                        compact
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </aside>

        {/* 지도 영역 */}
        <main className="flex-1 relative min-w-0">
          <EcoTourMap onStopSelect={handleStopSelect} />
          {/* 데스크탑 사이드바 토글 버튼 */}
          <button
            type="button"
            aria-label={isSidebarOpen ? '사이드바 닫기' : '사이드바 열기'}
            onClick={() => setSidebarOpen(!isSidebarOpen)}
            className="hidden md:flex absolute top-1/2 -translate-y-1/2 left-0 z-40 w-5 h-12 bg-white border border-gray-200 border-l-0 rounded-r-md shadow-md items-center justify-center hover:bg-gray-50 text-gray-500 focus:outline-none transition-colors text-[10px]"
          >
            {isSidebarOpen ? '◀' : '▶'}
          </button>
        </main>

        {/* ─── 모바일 하단 시트 (상단 핸들 바 드래그로 자유 높이 조절 가능) ──────── */}
        <div className="md:hidden">
          {/* 모바일 하단 시트 (정류장/역 선택 후) */}
          {selectedStop && (
            <div
              id="mobile-tourism-sheet"
              className={`absolute inset-x-0 bottom-0 bg-white rounded-t-3xl shadow-2xl border-t border-gray-200 z-40 flex flex-col ${
                isDraggingSheet ? '' : 'transition-[height] duration-200 ease-out'
              }`}
              style={{
                height: !isMobileSheetOpen
                  ? '52px'
                  : detailSheetHeightPx !== null
                    ? `${detailSheetHeightPx}px`
                    : '40dvh',
              }}
            >
            {/* 드래그 핸들 바 */}
            <div
              onPointerDown={(e) => handleSheetPointerDown('detail', e)}
              onPointerMove={handleSheetPointerMove}
              onPointerUp={handleSheetPointerUp}
              onPointerCancel={handleSheetPointerUp}
              style={{ touchAction: 'none' }}
              className="flex flex-col items-center pt-2 pb-1.5 cursor-grab active:cursor-grabbing select-none shrink-0 border-b border-gray-100 rounded-t-3xl bg-white"
            >
              <div className="w-11 h-1.5 bg-gray-300 rounded-full mb-1.5" />
              <div className="flex items-center justify-between w-full px-3.5 gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <p className="font-bold text-sm truncate" style={{ color: '#1E3A8A' }}>
                    📍 {selectedStop.name}
                  </p>
                  <span className="shrink-0 text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-900">
                    {filteredTourism.length}곳
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {isMobileSheetOpen && (
                    <button
                      type="button"
                      onClick={() => {
                        const tallPx = getDefaultSheetPx(0.75);
                        const basePx = getDefaultSheetPx(0.44);
                        const isCurrentlyTall =
                          detailSheetHeightPx !== null && detailSheetHeightPx >= getDefaultSheetPx(0.62);
                        setDetailSheetHeightPx(isCurrentlyTall ? basePx : tallPx);
                      }}
                      className="text-blue-700 text-[11px] font-bold px-2 py-1 rounded-lg bg-blue-50 border border-blue-100 hover:bg-blue-100 transition-colors"
                    >
                      {detailSheetHeightPx !== null && detailSheetHeightPx >= 420 ? '기본 ▼' : '크게 ▲'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (isMobileSheetOpen) {
                        setMobileSheetOpen(false);
                      } else {
                        setMobileSheetOpen(true);
                        setDetailSheetHeightPx(getDefaultSheetPx(0.44));
                      }
                    }}
                    className="text-gray-600 text-[11px] font-medium px-2 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 transition-colors"
                  >
                    {isMobileSheetOpen ? '접기 ▼' : '펼치기 ▲'}
                  </button>
                  <button
                    type="button"
                    aria-label="선택된 정류장 닫기"
                    onClick={() => {
                      setSelectedStop(null);
                      setNearbyTourism([]);
                      setSelectedTourism(null);
                      setDetailSheetHeightPx(null);
                    }}
                    className="w-7 h-7 flex items-center justify-center rounded-full bg-gray-100 text-gray-500 hover:bg-gray-200 transition-colors"
                  >
                    ✕
                  </button>
                </div>
              </div>
            </div>

            {/* 버스 도착 정보 + 관광지 목록 */}
            <div
              className={`flex-1 min-h-0 overflow-y-auto px-3 pb-5 bg-gray-50/40 ${
                isMobileSheetOpen ? 'block' : 'hidden'
              }`}
            >
              {selectedStop.type === 'bus' && (
                <div className="pt-2">
                  <BusArrivalPanel
                    stopId={selectedStop.id}
                    arsId={selectedStop.arsId}
                    selectedRouteId={selectedBusRoute?.routeId}
                    compact
                  />
                </div>
              )}

              {isTourismLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Image
                    src="/characters/5. 응용형(자전거).png"
                    alt="로딩중"
                    width={80}
                    height={80}
                    className="omona-bounce"
                  />
                </div>
              ) : filteredTourism.length === 0 ? (
                <CharacterEmptyState type="no-tourism" />
              ) : (
                <div className="space-y-2.5 pt-2">
                  <p className="text-[11px] text-gray-500 px-1">
                    반경 {selectedStop.type === 'subway' ? 500 : 300}m 내 장소 (카드를 눌러 상세 보기)
                  </p>
                  {filteredTourism.map((place) => (
                    <TourismInfoCard
                      key={place.contentId}
                      place={place}
                      nearestStopName={selectedStop.name}
                      onClose={() => setSelectedTourism(null)}
                      compact
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

          {/* 모바일 하단 교통·관광 탐색 패널 (핸들 바 드래그로 자유 높이 조절) */}
          {!selectedStop && (
            <div
              id="mobile-transport-sheet"
              className={`absolute inset-x-0 bottom-0 bg-white rounded-t-3xl shadow-[0_-10px_35px_rgba(15,23,42,0.16)] border-t border-slate-200/80 z-40 flex flex-col ${
                isDraggingSheet ? '' : 'transition-[height] duration-200 ease-out'
              }`}
              style={{
                height: isMobileTransportCollapsed
                  ? '52px'
                  : transportSheetHeightPx !== null
                    ? `${transportSheetHeightPx}px`
                    : '40dvh',
              }}
            >
              <div
                onPointerDown={(e) => handleSheetPointerDown('transport', e)}
                onPointerMove={handleSheetPointerMove}
                onPointerUp={handleSheetPointerUp}
                onPointerCancel={handleSheetPointerUp}
                style={{ touchAction: 'none' }}
                className="w-full pt-2 pb-1.5 px-3.5 flex flex-col items-center border-b border-slate-100 shrink-0 bg-white rounded-t-3xl cursor-grab active:cursor-grabbing select-none"
              >
                <span className="w-11 h-1.5 rounded-full bg-slate-300 mb-1.5" />
                <div className="w-full flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5 truncate">
                    <span>🚌</span>
                    {selectedBusRoute
                      ? `${selectedBusRoute.routeNo}번 노선 선택됨`
                      : '버스 노선 · 지하철역 탐색'}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isMobileTransportCollapsed && (
                      <button
                        type="button"
                        onClick={() => {
                          const tallPx = getDefaultSheetPx(0.75);
                          const basePx = getDefaultSheetPx(0.44);
                          const isCurrentlyTall =
                            transportSheetHeightPx !== null && transportSheetHeightPx >= getDefaultSheetPx(0.62);
                          setTransportSheetHeightPx(isCurrentlyTall ? basePx : tallPx);
                        }}
                        className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full hover:bg-emerald-100 transition-colors"
                      >
                        {transportSheetHeightPx !== null && transportSheetHeightPx >= 420 ? '기본 ▼' : '크게 ▲'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (isMobileTransportCollapsed) {
                          setIsMobileTransportCollapsed(false);
                          setTransportSheetHeightPx(getDefaultSheetPx(0.44));
                        } else {
                          setIsMobileTransportCollapsed(true);
                        }
                      }}
                      className="text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-full hover:bg-blue-100 transition-colors"
                    >
                      {isMobileTransportCollapsed ? '열기 ▲' : '접기 ▼'}
                    </button>
                  </div>
                </div>
              </div>
              <div className={`flex-1 min-h-0 overflow-hidden ${isMobileTransportCollapsed ? 'hidden' : 'block'}`}>
                <TransportPanel
                  onStopSelect={handleStopSelect}
                  mobileCompact
                  onRequestExpand={() => {
                    setIsMobileTransportCollapsed(false);
                    setTransportSheetHeightPx(getDefaultSheetPx(0.74));
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ─── 하단 확장형 메인 메뉴바 (데스크톱·모바일 공통) ──────── */}
      <BottomMenuBar />
    </div>
  );
}
