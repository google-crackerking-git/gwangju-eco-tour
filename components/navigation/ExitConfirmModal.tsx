'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useEcoTourStore } from '@/store/ecoTourStore';

export default function ExitConfirmModal() {
  const [isOpen, setIsOpen] = useState(false);
  const isExitingRef = useRef(false);
  const hasGuardRef = useRef(false);

  const {
    selectedTourism,
    setSelectedTourism,
    selectedStop,
    setSelectedStop,
    setNearbyTourism,
  } = useEcoTourStore();

  const stateRef = useRef({ selectedTourism, selectedStop, isOpen });
  useEffect(() => {
    stateRef.current = { selectedTourism, selectedStop, isOpen };
  }, [selectedTourism, selectedStop, isOpen]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const isMobileOrPwa =
      window.innerWidth < 768 ||
      window.matchMedia('(pointer: coarse)').matches ||
      window.matchMedia('(display-mode: standalone)').matches;

    if (!isMobileOrPwa) return;

    const pushGuardState = () => {
      if (isExitingRef.current) return;
      try {
        window.history.pushState({ ecoTourExitGuard: true }, '', window.location.href);
        hasGuardRef.current = true;
      } catch {
        // 일부 제한된 WebView 환경 무시
      }
    };

    // 최초 진입 시 뒤로가기 가드 히스토리 1건 등록
    if (!window.history.state?.ecoTourExitGuard) {
      pushGuardState();
    } else {
      hasGuardRef.current = true;
    }

    const handlePopState = () => {
      if (isExitingRef.current) return;

      const { selectedTourism: curTourism, selectedStop: curStop, isOpen: modalOpen } = stateRef.current;

      // 1단계: 종료 모달이 이미 열려 있으면 닫고 계속 머무름
      if (modalOpen) {
        setIsOpen(false);
        pushGuardState();
        return;
      }

      // 2단계: 관광지 상세가 선택되어 있으면 먼저 관광지 선택 해제
      if (curTourism) {
        setSelectedTourism(null);
        pushGuardState();
        return;
      }

      // 3단계: 정류장 시트가 열려 있으면 먼저 정류장 닫기
      if (curStop) {
        setSelectedStop(null);
        setNearbyTourism([]);
        pushGuardState();
        return;
      }

      // 4단계: 메인 기본 화면에서 뒤로가기 시 종료 확인 모달 표시
      setIsOpen(true);
      pushGuardState();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [setSelectedTourism, setSelectedStop, setNearbyTourism]);

  const handleStay = () => {
    setIsOpen(false);
  };

  const handleConfirmExit = () => {
    isExitingRef.current = true;
    setIsOpen(false);

    // 가드 히스토리 2단계(현재 가드 + 진입 전 페이지) 뒤로 이동하여 실제 종료/이탈 수행
    try {
      if (hasGuardRef.current) {
        window.history.go(-2);
      } else {
        window.history.back();
      }
    } catch {
      // fallback
    }

    // PWA 단독 창 등 이전 히스토리가 없는 경우 창 닫기 시도
    setTimeout(() => {
      try {
        window.close();
      } catch {
        // 브라우저 정책상 닫기 불가 시 무시
      }
    }, 150);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={handleStay}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="광주에코투어 종료 확인"
        className="w-full max-w-xs rounded-3xl bg-white p-5 shadow-2xl border border-slate-100 text-center space-y-4 animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-col items-center gap-2">
          <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center">
            <Image
              src="/characters/21. 응용형(안녕).png"
              alt="오매나"
              width={56}
              height={56}
              className="object-contain"
            />
          </div>
          <h2 className="text-base font-black text-slate-900">
            광주에코투어를 종료할까요?
          </h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            종료하기를 누르면 서비스에서 나갑니다.
            <br />
            계속 광주 친환경 여행을 둘러보실 수 있어요.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={handleStay}
            className="w-full rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-[0.98] py-2.5 text-sm font-bold text-slate-700 transition-all"
          >
            계속 둘러보기
          </button>
          <button
            type="button"
            onClick={handleConfirmExit}
            className="w-full rounded-xl bg-[#1E3A8A] hover:bg-blue-900 active:scale-[0.98] py-2.5 text-sm font-bold text-white shadow-sm transition-all"
          >
            종료하기
          </button>
        </div>
      </div>
    </div>
  );
}
