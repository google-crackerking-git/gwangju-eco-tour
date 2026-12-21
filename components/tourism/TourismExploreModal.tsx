'use client';

import { useEffect, useState } from 'react';
import TourismSearchList from '@/components/sidebar/TourismSearchList';
import type { SelectedStop, TourismPlace } from '@/types';

interface TourismExploreModalProps {
  onStopSelect: (stop: SelectedStop, initialTourism?: TourismPlace) => void;
}

export default function TourismExploreModal({ onStopSelect }: TourismExploreModalProps) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const handleOpen = () => setIsOpen(true);
    window.addEventListener('openTourismExplore', handleOpen);
    return () => window.removeEventListener('openTourismExplore', handleOpen);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSelectAndClose = (stop: SelectedStop, initialTourism?: TourismPlace) => {
    setIsOpen(false);
    onStopSelect(stop, initialTourism);
  };

  return (
    <div
      className="fixed inset-0 z-[108] flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-xs"
      onClick={() => setIsOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="광주 관광지 · 에코 코스 · 축제 탐색"
        className="w-full max-w-lg h-[82dvh] max-h-[680px] rounded-3xl bg-white shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 모달 헤더 */}
        <div
          className="px-5 py-3.5 text-white flex items-center justify-between shrink-0 shadow-sm"
          style={{
            background: 'linear-gradient(135deg, #162E6E 0%, #1E448A 58%, #216E4E 100%)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xl shrink-0">🌿</span>
            <div className="min-w-0">
              <h2 className="font-black text-base sm:text-lg leading-tight truncate">
                광주 관광지 · 에코 코스 탐색
              </h2>
              <p className="text-blue-100/90 text-[11px] truncate">
                장소를 선택하면 최단 정류장과 도보 경로로 바로 안내합니다
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="닫기"
            className="text-white/80 hover:text-white text-2xl leading-none font-light p-1 shrink-0"
          >
            &times;
          </button>
        </div>

        {/* 본문: 장소 검색 / 에코 코스 / 축제·행사 */}
        <div className="flex-1 min-h-0 overflow-hidden bg-slate-50/40">
          <TourismSearchList onStopSelect={handleSelectAndClose} />
        </div>
      </div>
    </div>
  );
}
