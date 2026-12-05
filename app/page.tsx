// 메인 지도 페이지
'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import { useCallback, useEffect, useState } from 'react';
import { useEcoTourStore } from '@/store/ecoTourStore';
import TransportPanel from '@/components/sidebar/TransportPanel';
import TourismInfoCard from '@/components/sidebar/TourismInfoCard';
import BusArrivalPanel from '@/components/sidebar/BusArrivalPanel';
import LoginButton from '@/components/auth/LoginButton';
import CharacterLoader from '@/components/character/CharacterLoader';
import CharacterEmptyState from '@/components/character/CharacterEmptyState';
import OnboardingModal from '@/components/guide/OnboardingModal';
import NoticeModal from '@/components/notice/NoticeModal';
import AboutModal from '@/components/about/AboutModal';
import type { SelectedStop } from '@/types';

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
  const [isMobileTransportCollapsed, setIsMobileTransportCollapsed] = useState(false);
  const [isMobileDetailTall, setIsMobileDetailTall] = useState(false);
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
    hasActiveNotice,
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

  // 정류장/역 클릭 시 관광지 조회 (클라이언트 사이드에서 즉시 필터링)
  const handleStopSelect = useCallback(async (stop: SelectedStop) => {
    setSelectedStop(stop);
    setNearbyTourism([]);
    setSelectedTourism(null);
    setIsTourismLoading(true);
    setMobileSheetOpen(true);
    setIsMobileDetailTall(false);

    try {
      const radius = stop.type === 'subway' ? 500 : 300;
      
      const nearby = allTourism
        .map(p => {
          const dist = getDistance(stop.lat, stop.lng, p.mapy, p.mapx);
          return { ...p, dist };
        })
        .filter(p => p.dist <= radius)
        .sort((a, b) => a.dist - b.dist);
        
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
      {/* ─── 헤더 ──────────────────────────────────────────────── */}
      <header
        className="flex items-center justify-between gap-2 px-3 sm:px-5 py-2.5 shadow-lg border-b border-white/15 z-50 shrink-0"
        style={{
          background: 'linear-gradient(135deg, #162E6E 0%, #1E448A 58%, #216E4E 100%)',
        }}
      >
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="flex items-center gap-2.5 text-left min-w-0 shrink-0 focus:outline-none group"
          title="홈으로 새로고침"
        >
          <Image
            src="/characters/1.기본형(정면).png"
            alt="오매나"
            width={36}
            height={36}
            className="rounded-full bg-white/20 ring-2 ring-white/30 shadow-sm shrink-0 group-hover:scale-105 transition-transform"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-white font-black text-sm sm:text-base leading-tight tracking-tight truncate">
                광주에코투어
              </h1>
              <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-400/25 text-emerald-100 border border-emerald-300/30 tracking-wider">
                ECO
              </span>
            </div>
            <p className="text-blue-100/85 text-[10px] sm:text-xs truncate">
              탄소중립 대중교통 여행 가이드
            </p>
          </div>
        </button>
        <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="hidden md:flex text-white bg-white/15 hover:bg-white/25 backdrop-blur-xs border border-white/15 px-3 py-1.5 rounded-full text-xs font-bold transition-all items-center gap-1"
          >
            <span>🏠</span> <span>홈</span>
          </button>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('openTutorial'))}
            className="text-white bg-white/15 hover:bg-white/25 backdrop-blur-xs border border-white/15 px-2.5 py-1.5 sm:px-3 rounded-full text-[11px] sm:text-xs font-bold transition-all flex items-center gap-1"
            aria-label="사용법"
            title="사용법"
          >
            <span>💡</span> <span className="hidden sm:inline">사용법</span>
          </button>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('openNotice'))}
            className="relative text-white bg-white/15 hover:bg-white/25 backdrop-blur-xs border border-white/15 px-2.5 py-1.5 sm:px-3 rounded-full text-[11px] sm:text-xs font-bold transition-all flex items-center gap-1"
            aria-label="공지사항"
            title="공지사항"
          >
            <span>📢</span> <span className="hidden sm:inline">공지사항</span>
            {hasActiveNotice && (
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-blue-900 absolute -top-0.5 -right-0.5 animate-pulse" />
            )}
          </button>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('openAbout'))}
            className="hidden md:flex text-white bg-white/15 hover:bg-white/25 backdrop-blur-xs border border-white/15 px-3 py-1.5 rounded-full text-xs font-bold transition-all items-center gap-1"
            title="서비스 소개"
          >
            <span>ℹ️</span> <span>소개</span>
          </button>
          <a
            href="/minigame.html"
            className="text-slate-950 bg-gradient-to-r from-amber-300 to-amber-400 hover:from-amber-200 hover:to-amber-300 px-2.5 py-1.5 sm:px-3 rounded-full text-[11px] sm:text-xs font-extrabold transition-all flex items-center gap-1 shadow-md border border-amber-200/80"
            aria-label="미니게임"
            title="미니게임"
          >
            <span>🎮</span> <span className="hidden sm:inline">미니게임</span>
          </a>
          <LoginButton />
        </div>
      </header>

      {/* ─── 메인 컨텐츠 ────────────────────────────────────────── */}
      <div className="flex flex-1 overflow-hidden">
        {/* 사이드바 (데스크탑/태블릿) */}
        <aside className={`hidden md:flex flex-col border-r border-gray-200 bg-white overflow-hidden shrink-0 transition-all duration-300 ease-in-out ${isSidebarOpen ? 'w-80 lg:w-96' : 'w-0 border-r-0 opacity-0'}`}>
          {/* 교통 선택 패널 */}
          <div className="flex-1 min-h-[220px] overflow-y-auto">
            <TransportPanel onStopSelect={handleStopSelect} />
          </div>

          {/* 관광지 정보 패널 */}
          {selectedStop && (
            <div className="border-t-2 border-blue-100 overflow-y-auto max-h-[58dvh] bg-gray-50/40">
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
        <main className="flex-1 relative">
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
      </div>

      {/* ─── 모바일 하단 시트 ──────────────────────────────────── */}
      <div className="md:hidden">
        {/* 모바일 하단 시트 (정류장/역 선택 후 — 기본 40dvh로 지도 약 60% 확보) */}
        {selectedStop && (
          <div
            id="mobile-tourism-sheet"
            className={`fixed inset-x-0 bottom-0 bg-white rounded-t-3xl shadow-2xl border-t border-gray-200 z-40 transition-all duration-300 ${
              isMobileSheetOpen ? 'translate-y-0' : 'translate-y-[calc(100%-56px)]'
            }`}
            style={{
              maxHeight: isMobileDetailTall ? '62dvh' : '40dvh',
              paddingBottom: 'env(safe-area-inset-bottom)',
            }}
          >
            {/* 핸들 바 */}
            <div
              className="flex flex-col items-center pt-2 pb-1.5 cursor-pointer select-none"
              onClick={() => setMobileSheetOpen(!isMobileSheetOpen)}
            >
              <div className="w-9 h-1 bg-gray-300 rounded-full mb-1.5" />
              <div className="flex items-center justify-between w-full px-4 gap-2">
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
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsMobileDetailTall((prev) => !prev);
                      }}
                      className="text-blue-700 text-[11px] font-bold px-2 py-1 rounded-lg bg-blue-50 border border-blue-100 hover:bg-blue-100 transition-colors"
                    >
                      {isMobileDetailTall ? '기본 ▼' : '크게 ▲'}
                    </button>
                  )}
                  <span className="text-gray-500 text-[11px] font-medium px-2 py-1 rounded-lg bg-gray-100">
                    {isMobileSheetOpen ? '접기 ▼' : '펼치기 ▲'}
                  </span>
                  <button
                    type="button"
                    aria-label="선택된 정류장 닫기"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedStop(null);
                      setNearbyTourism([]);
                      setSelectedTourism(null);
                      setIsMobileDetailTall(false);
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
              className="overflow-y-auto px-3 pb-6 bg-gray-50/40"
              style={{
                maxHeight: `calc(${isMobileDetailTall ? '62dvh' : '40dvh'} - 56px - env(safe-area-inset-bottom))`,
              }}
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

        {/* 모바일 하단 교통 패널 (접기/펼치기 가능 — 40dvh로 지도 영역 약 60% 확보) */}
        {!selectedStop && (
          <div
            id="mobile-transport-sheet"
            className="fixed inset-x-0 bottom-0 bg-white rounded-t-3xl shadow-[0_-10px_35px_rgba(15,23,42,0.16)] border-t border-slate-200/80 z-40 flex flex-col transition-all duration-300"
            style={{
              height: isMobileTransportCollapsed ? 'calc(48px + env(safe-area-inset-bottom))' : '40dvh',
              paddingBottom: 'env(safe-area-inset-bottom)',
            }}
          >
            <button
              type="button"
              onClick={() => setIsMobileTransportCollapsed(!isMobileTransportCollapsed)}
              className="w-full pt-2 pb-2 px-4 flex flex-col items-center border-b border-slate-100 shrink-0 bg-white rounded-t-3xl"
            >
              <span className="w-9 h-1 rounded-full bg-slate-300 mb-1.5" />
              <div className="w-full flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5 truncate">
                  <span>🚌</span>
                  {selectedBusRoute
                    ? `${selectedBusRoute.routeNo}번 노선 선택됨`
                    : '버스 노선 · 지하철역 선택'}
                </span>
                <span className="text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-100 px-2.5 py-0.5 rounded-full shrink-0">
                  {isMobileTransportCollapsed ? '열기 ▲' : '지도 크게 ▼'}
                </span>
              </div>
            </button>
            <div className={`flex-1 overflow-hidden ${isMobileTransportCollapsed ? 'hidden' : 'block'}`}>
              <TransportPanel onStopSelect={handleStopSelect} mobileCompact />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
