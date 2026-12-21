'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import EcoBusGameCanvas, {
  type GameClearSummary,
  type GameHudState,
} from '@/components/minigame/EcoBusGameCanvas';
import {
  buildDynamicStage,
  type GameCollectible,
  type GeneratedStage,
} from '@/lib/minigame-stage';
import { BUS_LINE_KIND_STYLE, DEFAULT_BUS_LINE_STYLE } from '@/lib/bus-styles';
import { formatCo2Grams } from '@/lib/eco-carbon';
import type { BusRoute, BusStop, TourismPlace } from '@/types';

type ScreenState = 'SELECT' | 'BUILDING' | 'PLAYING' | 'CLEAR';

const ROUTE_TYPE_FILTERS = ['전체', '급행', '간선', '지선', '순환', '마을'] as const;

export default function MiniGamePage() {
  const [screen, setScreen] = useState<ScreenState>('SELECT');
  const [routes, setRoutes] = useState<BusRoute[]>([]);
  const [allTourism, setAllTourism] = useState<TourismPlace[]>([]);
  const [isLoadingMeta, setIsLoadingMeta] = useState(true);
  const [metaError, setMetaError] = useState<string | null>(null);

  const [routeSearch, setRouteSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<(typeof ROUTE_TYPE_FILTERS)[number]>('전체');
  const [selectedRoute, setSelectedRoute] = useState<BusRoute | null>(null);
  const [buildingMessage, setBuildingMessage] = useState('');
  const [stageError, setStageError] = useState<string | null>(null);

  const [stage, setStage] = useState<GeneratedStage | null>(null);
  const [stageRunKey, setStageRunKey] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  const [hud, setHud] = useState<GameHudState>({
    score: 0,
    combo: 0,
    collectedTourism: 0,
    totalTourism: 0,
    collectedLeaves: 0,
    progressPercent: 0,
  });

  const [toastItem, setToastItem] = useState<GameCollectible | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [clearSummary, setClearSummary] = useState<GameClearSummary | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [serverTotalScore, setServerTotalScore] = useState(0);
  const [saveResultText, setSaveResultText] = useState<string | null>(null);

  // 초기 데이터 로드: 전체 광주 시내버스 노선 API + 전체 TourAPI 관광지 + 로그인 에코포인트
  useEffect(() => {
    let active = true;
    setIsLoadingMeta(true);
    setMetaError(null);

    Promise.all([
      fetch('/api/bus/routes').then((r) => r.json()),
      fetch('/api/tourism/all').then((r) => r.json()),
      fetch('/api/game/score')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([routesJson, tourJson, scoreJson]) => {
        if (!active) return;
        const routeList: BusRoute[] = Array.isArray(routesJson?.data) ? routesJson.data : [];
        const tourList: TourismPlace[] = Array.isArray(tourJson?.data) ? tourJson.data : [];

        setRoutes(routeList);
        setAllTourism(tourList);
        if (routeList.length > 0) {
          setSelectedRoute(routeList[0]);
        }
        if (scoreJson?.success) {
          setIsLoggedIn(true);
          setServerTotalScore(Number(scoreJson.totalScore ?? 0));
        }
      })
      .catch(() => {
        if (active) setMetaError('광주 시내버스 노선 및 관광지 데이터를 불러오지 못했습니다.');
      })
      .finally(() => {
        if (active) setIsLoadingMeta(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const filteredRoutes = useMemo(() => {
    const q = routeSearch.trim().toLowerCase();
    return routes.filter((r) => {
      if (typeFilter !== '전체' && !r.routeType.includes(typeFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        r.routeNo.toLowerCase().includes(q) ||
        r.startNodeName.toLowerCase().includes(q) ||
        r.endNodeName.toLowerCase().includes(q)
      );
    });
  }, [routes, routeSearch, typeFilter]);

  const handleLaunchRoute = async (route: BusRoute) => {
    setSelectedRoute(route);
    setStageError(null);
    setScreen('BUILDING');
    setBuildingMessage(`${route.routeNo}번 노선의 실제 정류장 정보를 불러오는 중...`);

    try {
      const res = await fetch(`/api/bus/stops?routeId=${encodeURIComponent(route.routeId)}`);
      const json = await res.json();
      if (!res.ok || !json?.success || !Array.isArray(json.data) || json.data.length === 0) {
        throw new Error(json?.error || '정류장 정보를 불러오지 못했습니다.');
      }

      const stops = json.data as BusStop[];
      setBuildingMessage(
        `${stops.length}개 정류장과 한국관광공사 TourAPI 관광지를 매칭해 스테이지를 생성 중...`
      );

      const generated = buildDynamicStage(route, stops, allTourism);
      setStage(generated);
      setStageRunKey((k) => k + 1);
      setClearSummary(null);
      setSaveResultText(null);
      setToastItem(null);
      setScreen('PLAYING');
    } catch (err) {
      setStageError(err instanceof Error ? err.message : '스테이지 생성 중 오류가 발생했습니다.');
      setScreen('SELECT');
    }
  };

  const handleCollectItem = useCallback((item: GameCollectible) => {
    if (item.kind !== 'tourism') return;
    setToastItem(item);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastItem(null);
    }, 2400);
  }, []);

  const handleStageClear = useCallback(
    (summary: GameClearSummary) => {
      setClearSummary(summary);
      setScreen('CLEAR');

      if (!isLoggedIn) {
        setSaveResultText('카카오 로그인 후 플레이하시면 에코포인트가 계정에 누적됩니다.');
        return;
      }

      const spotNames = summary.collectedTourism.map((s) => s.name);
      if (spotNames.length === 0) {
        setSaveResultText(`현재 누적 에코포인트: ${serverTotalScore.toLocaleString()} PT`);
        return;
      }

      setSaveResultText('에코포인트 저장 중...');
      fetch('/api/game/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          routeId: stage?.route.routeId,
          spots: spotNames,
        }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (data?.success) {
            const total = Number(data.totalScore ?? serverTotalScore);
            const added = Number(data.addedScore ?? 0);
            setServerTotalScore(total);
            setSaveResultText(
              added > 0
                ? `신규 관광지 +${added} PT 적립 완료! (총 누적 ${total.toLocaleString()} PT)`
                : `이미 수집한 관광지입니다. (총 누적 ${total.toLocaleString()} PT)`
            );
          } else {
            setSaveResultText('점수 저장에 실패했습니다. 다시 로그인해 주세요.');
          }
        })
        .catch(() => {
          setSaveResultText('네트워크 오류로 점수를 저장하지 못했습니다.');
        });
    },
    [isLoggedIn, serverTotalScore, stage?.route.routeId]
  );

  return (
    <div className="h-[100dvh] w-full bg-[#090d16] text-slate-100 flex flex-col overflow-hidden">
      {/* ─── 화면 1: 전체 노선 선택 로비 ─── */}
      {screen === 'SELECT' && (
        <div className="flex-1 flex flex-col min-h-0 max-w-5xl w-full mx-auto px-3 sm:px-6 py-4">
          {/* 상단 바 */}
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10 shrink-0">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-3 py-1.5 text-xs sm:text-sm font-bold text-white transition-colors"
            >
              <span>◀</span>
              <span>지도로</span>
            </Link>
            <div className="flex items-center gap-2">
              {isLoggedIn ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-1 text-xs font-extrabold text-emerald-200">
                  🌱 누적 {serverTotalScore.toLocaleString()} PT
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/30 px-3 py-1 text-[11px] font-semibold text-amber-200">
                  비로그인 체험 모드
                </span>
              )}
            </div>
          </div>

          {/* 타이틀 */}
          <div className="text-center py-3 sm:py-4 shrink-0">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/15 border border-blue-400/30 px-3 py-0.5 text-[11px] font-bold text-sky-300 mb-1.5">
              <span>🚌 광주 전체 {routes.length || 127}개 시내버스 · TourAPI 실시간 연동</span>
            </div>
            <h1 className="text-xl sm:text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-yellow-200 to-emerald-300">
              오매나의 광주 버스 에코 어드벤처
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              원하는 광주 시내버스 노선을 고르면 실제 정류장과 주변 관광지·친환경 장애물이 실시간으로 생성됩니다!
            </p>
          </div>

          {/* 검색 & 노선 유형 필터 */}
          <div className="space-y-2 pb-3 shrink-0">
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm">
                🔍
              </span>
              <input
                type="text"
                value={routeSearch}
                onChange={(e) => setRouteSearch(e.target.value)}
                placeholder="노선 번호 또는 기점·종점 검색 (예: 518, 첨단09, 순환01, 증심사)"
                className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/80 pl-10 pr-9 py-2.5 text-xs sm:text-sm text-white placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
              {routeSearch && (
                <button
                  type="button"
                  onClick={() => setRouteSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-700 text-slate-200 text-[10px] flex items-center justify-center"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {ROUTE_TYPE_FILTERS.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setTypeFilter(cat)}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition-all border ${
                    typeFilter === cat
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-sm'
                      : 'bg-slate-900/80 text-slate-300 border-slate-700/70 hover:bg-slate-800'
                  }`}
                >
                  {cat}
                </button>
              ))}
              <span className="ml-auto text-[11px] text-slate-400 shrink-0 pl-2">
                {filteredRoutes.length}개 노선
              </span>
            </div>

            {stageError && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 px-3 py-2 text-xs text-rose-200">
                ⚠️ {stageError}
              </div>
            )}
          </div>

          {/* 전체 노선 카드 그리드 */}
          <div className="flex-1 min-h-0 overflow-y-auto pr-1">
            {isLoadingMeta ? (
              <div className="h-full flex flex-col items-center justify-center gap-3 py-12">
                <Image
                  src="/characters/5. 응용형(자전거).png"
                  alt="오매나 로딩"
                  width={80}
                  height={80}
                  className="animate-bounce"
                />
                <p className="text-xs sm:text-sm text-slate-300 font-semibold">
                  광주 시내버스 전체 노선과 TourAPI 관광지 데이터를 불러오는 중...
                </p>
              </div>
            ) : metaError ? (
              <div className="py-12 text-center text-sm text-rose-300">{metaError}</div>
            ) : filteredRoutes.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                검색 조건에 맞는 버스 노선이 없습니다.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pb-4">
                {filteredRoutes.map((route) => {
                  const style = BUS_LINE_KIND_STYLE[route.routeType] ?? DEFAULT_BUS_LINE_STYLE;
                  const isSelected = selectedRoute?.routeId === route.routeId;
                  return (
                    <button
                      key={route.routeId}
                      type="button"
                      onClick={() => setSelectedRoute(route)}
                      onDoubleClick={() => handleLaunchRoute(route)}
                      className={`text-left rounded-2xl p-3.5 border transition-all flex flex-col justify-between gap-2 ${
                        isSelected
                          ? 'bg-blue-950/90 border-amber-400 ring-2 ring-amber-400/30 shadow-lg'
                          : 'bg-slate-900/75 border-slate-800 hover:border-sky-400/50 hover:bg-slate-800/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="px-2 py-0.5 rounded-lg text-[10px] font-black text-white shrink-0"
                            style={{ backgroundColor: style.bg }}
                          >
                            {style.label}
                          </span>
                          <span className="font-black text-base text-white truncate">
                            {route.routeNo}
                          </span>
                        </div>
                        {isSelected && (
                          <span className="text-[10px] font-extrabold text-amber-300 shrink-0">
                            ✓ 선택됨
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-300 truncate">
                        {route.startNodeName} ↔ {route.endNodeName}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 하단 출발 버튼 */}
          <div className="pt-3 border-t border-white/10 shrink-0 flex items-center justify-center">
            <button
              type="button"
              disabled={!selectedRoute || isLoadingMeta}
              onClick={() => selectedRoute && handleLaunchRoute(selectedRoute)}
              className="w-full max-w-md py-3.5 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-emerald-500 hover:brightness-110 active:scale-[0.98] disabled:opacity-40 text-white font-black text-sm sm:text-base shadow-xl transition flex items-center justify-center gap-2"
            >
              <span>
                {selectedRoute
                  ? `🚌 ${selectedRoute.routeNo}번 노선으로 에코투어 출발!`
                  : '노선을 선택해 주세요'}
              </span>
              <span>🚀</span>
            </button>
          </div>
        </div>
      )}

      {/* ─── 화면 2: 실시간 API 스테이지 생성 로딩 ─── */}
      {screen === 'BUILDING' && (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-4">
          <Image
            src="/characters/5. 응용형(자전거).png"
            alt="스테이지 생성 중"
            width={96}
            height={96}
            className="animate-bounce"
          />
          <h2 className="text-lg sm:text-xl font-black text-amber-300">
            실시간 버스·관광지 스테이지 생성 중
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-md">{buildingMessage}</p>
        </div>
      )}

      {/* ─── 화면 3: 인게임 플레이 ─── */}
      {(screen === 'PLAYING' || screen === 'CLEAR') && stage && (
        <div className="relative flex-1 w-full h-full overflow-hidden">
          {/* 상단 고정 HUD (토스트·종료버튼과 겹치지 않도록 정렬) */}
          <div className="absolute top-2.5 inset-x-2.5 sm:inset-x-4 z-30 flex items-center justify-between gap-2 rounded-2xl bg-slate-950/80 border border-white/15 backdrop-blur-md px-3 py-2 shadow-xl">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-black text-white shrink-0"
                style={{
                  backgroundColor:
                    (BUS_LINE_KIND_STYLE[stage.route.routeType] ?? DEFAULT_BUS_LINE_STYLE).bg,
                }}
              >
                {stage.route.routeNo}
              </span>
              <div className="hidden sm:flex flex-col w-36 md:w-44">
                <div className="flex justify-between text-[10px] text-slate-300 mb-0.5">
                  <span>노선 진행도</span>
                  <span className="text-amber-300 font-bold">{hud.progressPercent}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-150"
                    style={{ width: `${hud.progressPercent}%` }}
                  />
                </div>
              </div>
              <span className="sm:hidden text-[11px] font-bold text-amber-300">
                {hud.progressPercent}%
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {hud.combo >= 2 && (
                <span className="rounded-full bg-amber-400/20 border border-amber-400/50 px-2 py-0.5 text-[10px] font-black text-amber-300">
                  🔥 {hud.combo}x
                </span>
              )}
              <div className="rounded-xl bg-slate-900/90 border border-slate-700 px-2.5 py-1 text-xs font-black text-amber-300">
                🌱 {hud.score} <span className="text-[10px] font-medium text-slate-400">PT</span>
              </div>
              <div className="rounded-xl bg-slate-900/90 border border-slate-700 px-2.5 py-1 text-xs font-bold text-sky-300">
                📍 {hud.collectedTourism}/{hud.totalTourism}
              </div>
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                aria-label={isMuted ? '소리 켜기' : '소리 끄기'}
                className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-center text-sm"
              >
                {isMuted ? '🔇' : '🔊'}
              </button>
              <button
                type="button"
                onClick={() => setScreen('SELECT')}
                aria-label="노선 선택으로 나가기"
                className="w-8 h-8 rounded-xl bg-rose-600/80 hover:bg-rose-500 text-white font-bold flex items-center justify-center text-xs"
              >
                ✕
              </button>
            </div>
          </div>

          {/* TourAPI 관광지 수집 토스트 (HUD 아래 top-16에 배치해 절대 겹치지 않음) */}
          {toastItem && screen === 'PLAYING' && (
            <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 rounded-2xl bg-slate-950/90 border border-amber-400/50 backdrop-blur-md px-3.5 py-2 shadow-2xl max-w-[92vw]">
              {toastItem.firstimage ? (
                <div className="relative w-10 h-10 rounded-xl overflow-hidden shrink-0 border border-white/20">
                  <Image
                    src={toastItem.firstimage}
                    alt={toastItem.name}
                    fill
                    className="object-cover"
                    sizes="40px"
                  />
                </div>
              ) : (
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0"
                  style={{ backgroundColor: toastItem.categoryColor }}
                >
                  {toastItem.categoryIcon}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-black text-amber-300 truncate">
                  {toastItem.name}
                </p>
                <p className="text-[11px] text-slate-200 truncate">
                  🚏 {toastItem.stopName} 인근 ({toastItem.distMeters}m)
                </p>
              </div>
            </div>
          )}

          {/* PC 조작 힌트 */}
          {screen === 'PLAYING' && (
            <div className="hidden md:flex pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-20 rounded-full bg-slate-950/70 border border-white/10 px-3.5 py-1 text-[11px] text-slate-300">
              ← → 이동 · Space / ↑ 2단 점프 · 매연·차량을 피해 TourAPI 관광지를 수집하세요!
            </div>
          )}

          {/* 캔버스 엔진 */}
          <EcoBusGameCanvas
            key={stageRunKey}
            stage={stage}
            isMuted={isMuted}
            onHudUpdate={setHud}
            onCollectItem={handleCollectItem}
            onStageClear={handleStageClear}
          />

          {/* ─── 화면 4: 완주 리포트 모달 ─── */}
          {screen === 'CLEAR' && clearSummary && (
            <div className="absolute inset-0 z-40 bg-slate-950/92 backdrop-blur-md overflow-y-auto flex items-center justify-center p-4">
              <div className="w-full max-w-lg rounded-3xl bg-slate-900 border border-white/15 p-5 sm:p-6 shadow-2xl space-y-4 text-center my-auto">
                <div className="flex flex-col items-center gap-1.5">
                  <div className="w-16 h-16 rounded-2xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-3xl">
                    🏆
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-amber-300">
                    🚌 {stage.route.routeNo}번 노선 완주!
                  </h2>
                  <p className="text-xs text-slate-400">
                    {stage.route.startNodeName} → {stage.route.endNodeName} ({stage.stopCount}개 주요 정류장)
                  </p>
                </div>

                {/* 성과 요약 */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl bg-slate-800/90 border border-slate-700 p-2.5">
                    <p className="text-[10px] text-slate-400">획득 점수</p>
                    <p className="text-base font-black text-amber-300">+{clearSummary.score} PT</p>
                  </div>
                  <div className="rounded-xl bg-emerald-950/80 border border-emerald-500/30 p-2.5">
                    <p className="text-[10px] text-emerald-300">CO₂ 절감 체험</p>
                    <p className="text-base font-black text-emerald-300">
                      -{formatCo2Grams(clearSummary.co2SavedGrams)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-800/90 border border-slate-700 p-2.5">
                    <p className="text-[10px] text-slate-400">최대 콤보</p>
                    <p className="text-base font-black text-sky-300">🔥 {clearSummary.maxCombo}x</p>
                  </div>
                </div>

                {saveResultText && (
                  <p className="text-xs font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-xl py-2 px-3">
                    {saveResultText}
                  </p>
                )}

                {/* 수집한 실제 TourAPI 관광지 도감 */}
                <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-3.5 text-left">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-300 mb-2">
                    <span>📍 수집한 광주 TourAPI 관광지</span>
                    <span className="text-emerald-400">
                      {clearSummary.collectedTourism.length} / {clearSummary.totalTourismCount}
                    </span>
                  </div>
                  {clearSummary.collectedTourism.length === 0 ? (
                    <p className="text-xs text-slate-500 py-3 text-center">
                      이번 완주에서 수집한 관광지가 없습니다. 2단 점프로 발판 위 관광지를 모아보세요!
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                      {clearSummary.collectedTourism.map((spot) => (
                        <div
                          key={spot.id}
                          className="flex items-center gap-2 rounded-xl bg-slate-800/90 border border-slate-700/80 p-2"
                        >
                          <div
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-sm shrink-0"
                            style={{ backgroundColor: spot.categoryColor }}
                          >
                            {spot.categoryIcon}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-amber-200 truncate">{spot.name}</p>
                            <p className="text-[10px] text-slate-400 truncate">
                              🚏 {spot.stopName} ({spot.distMeters}m)
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setClearSummary(null);
                      setStageRunKey((k) => k + 1);
                      setScreen('PLAYING');
                    }}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 text-xs sm:text-sm transition"
                  >
                    다시 달리기
                  </button>
                  <button
                    type="button"
                    onClick={() => setScreen('SELECT')}
                    className="rounded-xl bg-white hover:bg-slate-200 text-slate-900 font-bold py-3 text-xs sm:text-sm transition"
                  >
                    다른 노선 선택
                  </button>
                  <Link
                    href="/"
                    className="rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 text-xs sm:text-sm transition flex items-center justify-center"
                  >
                    지도로 돌아가기
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
