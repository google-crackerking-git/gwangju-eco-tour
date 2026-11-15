'use client';

import { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import type { PopupItem } from '@/types/popup';
import { sanitizePopupUrl } from '@/lib/popup-utils';
import { useEcoTourStore } from '@/store/ecoTourStore';

export default function NoticeModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const [activePopup, setActivePopup] = useState<PopupItem | null>(null);
  const [isZoomed, setIsZoomed] = useState(false);
  const [hasChecked, setHasChecked] = useState(false);
  const [imageError, setImageError] = useState(false);
  const setHasActiveNotice = useEcoTourStore((s) => s.setHasActiveNotice);

  // 1. 활성 팝업 조회 및 자동 노출 검사
  useEffect(() => {
    fetch('/api/popups')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => {
        const popup: PopupItem | null = data?.data || null;
        setActivePopup(popup);
        setImageError(false);
        setHasActiveNotice(Boolean(popup));
        setHasChecked(true);

        if (popup) {
          const storageKey = `ecotour_hide_popup_${popup.id}`;
          try {
            const isDismissed = localStorage.getItem(storageKey);
            if (!isDismissed) {
              setIsOpen(true);
            } else {
              window.dispatchEvent(new Event('checkOnboarding'));
            }
          } catch {
            setIsOpen(true);
          }
        } else {
          // 활성화된 팝업이 없으면 온보딩 튜토리얼 검사 트리거
          window.dispatchEvent(new Event('checkOnboarding'));
        }
      })
      .catch((err) => {
        console.error('Failed to fetch active popup:', err);
        setHasActiveNotice(false);
        setHasChecked(true);
        window.dispatchEvent(new Event('checkOnboarding'));
      });

    // 헤더 '공지사항' 버튼 클릭 시 수동 열기
    const handleOpenNotice = () => {
      setDontShowAgain(false);
      setIsOpen(true);
    };

    window.addEventListener('openNotice', handleOpenNotice);
    return () => window.removeEventListener('openNotice', handleOpenNotice);
  }, [setHasActiveNotice]);

  const handleClose = useCallback(() => {
    if (dontShowAgain && activePopup) {
      try {
        const storageKey = `ecotour_hide_popup_${activePopup.id}`;
        localStorage.setItem(storageKey, 'true');
      } catch {
        // ignore
      }
    }
    setIsOpen(false);
    // 공지 팝업이 닫히면 온보딩 팝업 검사
    window.dispatchEvent(new Event('checkOnboarding'));
  }, [dontShowAgain, activePopup]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isZoomed) setIsZoomed(false);
        else handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isZoomed, handleClose]);

  if (!isOpen || !hasChecked) return null;

  const safeImageUrl = activePopup?.imageUrl ? sanitizePopupUrl(activePopup.imageUrl) : '';
  const safeLinkUrl = activePopup?.linkUrl ? sanitizePopupUrl(activePopup.linkUrl) : '';

  return (
    <>
      <div
        className="fixed inset-0 z-[105] flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-xs transition-opacity"
        onClick={handleClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="광주에코투어 공지사항"
          className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150"
          onClick={(e) => e.stopPropagation()}
        >
          {/* 모달 헤더 */}
          <div
            className="text-white px-5 py-4 flex justify-between items-center shrink-0 shadow-sm"
            style={{ backgroundColor: '#1E3A8A' }}
          >
            <div className="flex items-center gap-2">
              <span className="text-2xl">📢</span>
              <div>
                <h2 className="font-black text-lg leading-tight">광주에코투어 공지사항</h2>
                <p className="text-blue-200 text-xs">최신 안내 및 서비스 소식을 전해드립니다</p>
              </div>
            </div>
            <button
              onClick={handleClose}
              className="text-white/80 hover:text-white text-3xl leading-none font-light p-1"
              aria-label="닫기"
            >
              &times;
            </button>
          </div>

          {/* 본문 영역 */}
          <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5 bg-gray-50/50">
            {activePopup ? (
              <>
                {/* 공지 헤더 정보 */}
                <div className="border-b border-gray-200 pb-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        activePopup.badgeColor || 'bg-blue-600 text-white'
                      }`}
                    >
                      {activePopup.badge}
                    </span>
                    <span className="text-xs text-gray-500 font-medium">
                      {activePopup.createdAt ? activePopup.createdAt.slice(0, 10) : ''}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-black text-gray-900 leading-snug">
                    {activePopup.title}
                  </h3>
                </div>

                {/* 포스터 이미지 */}
                {safeImageUrl && !imageError && (
                  <div className="space-y-1.5">
                    <div
                      onClick={() => setIsZoomed(true)}
                      className="relative group cursor-pointer overflow-hidden rounded-2xl border border-gray-200 bg-black/5 hover:border-blue-400 transition-all shadow-xs"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={safeImageUrl}
                        alt={activePopup.imageAlt || '공지사항 포스터'}
                        onError={() => setImageError(true)}
                        className="w-full h-auto object-contain max-h-[360px] group-hover:scale-[1.01] transition-transform duration-200"
                      />
                      <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5 text-white text-xs font-bold">
                        <span>🔍</span> 클릭하여 원본 크게 보기
                      </div>
                    </div>
                    <p className="text-[11px] text-gray-500 text-center">
                      💡 이미지를 터치하시면 원본 크기로 크게 보실 수 있습니다.
                    </p>
                  </div>
                )}

                {/* 상세 공지 본문 내용 */}
                {activePopup.content && activePopup.content.length > 0 && (
                  <div className="bg-white rounded-2xl p-4 sm:p-5 border border-gray-200/80 shadow-xs space-y-2 text-xs sm:text-sm text-gray-700 leading-relaxed whitespace-pre-line">
                    {activePopup.content.map((paragraph, idx) => (
                      <p
                        key={idx}
                        className={
                          paragraph.startsWith('■')
                            ? 'font-bold text-gray-900 pt-2 border-t border-gray-100 first:border-t-0'
                            : paragraph.startsWith('  -') || paragraph.startsWith(' -')
                            ? 'pl-3 text-gray-600'
                            : ''
                        }
                      >
                        {paragraph}
                      </p>
                    ))}
                  </div>
                )}

                {/* 바로가기 링크 버튼 */}
                {safeLinkUrl && (
                  <a
                    href={safeLinkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-center rounded-xl shadow-xs text-sm transition-colors"
                  >
                    🔗 {activePopup.linkLabel || '자세히 보기'}
                  </a>
                )}
              </>
            ) : (
              /* 현재 등록된 활성 공지가 없을 때 */
              <div className="py-10 text-center space-y-4">
                <Image
                  src="/characters/1.기본형(정면).png"
                  alt="오매나"
                  width={64}
                  height={64}
                  className="mx-auto"
                />
                <div className="space-y-1">
                  <h3 className="font-bold text-base text-gray-800">
                    현재 등록된 새로운 공지사항이 없습니다.
                  </h3>
                  <p className="text-xs text-gray-500 leading-relaxed">
                    새로운 소식이나 서비스 안내사항이 있을 때<br />
                    신속하게 공지해 드리겠습니다. 감사합니다!
                  </p>
                </div>
              </div>
            )}

            {/* 하단 캐릭터 메시지 */}
            <div className="flex items-center gap-3 bg-blue-50/80 border border-blue-100 rounded-2xl p-3.5">
              <Image
                src="/characters/1.기본형(정면).png"
                alt="오매나"
                width={36}
                height={36}
                className="shrink-0"
              />
              <p className="text-xs text-blue-900 leading-snug">
                광주에코투어는 전남광주통합특별시의 친환경 대중교통 여행을 위해 언제나 최선을 다하겠습니다!
              </p>
            </div>
          </div>

          {/* 모달 푸터: 다시 보지 않기 체크박스 및 닫기 버튼 */}
          <div className="p-4 sm:p-5 bg-white border-t border-gray-100 shrink-0 flex flex-col gap-3">
            {activePopup && (
              <div className="flex items-center justify-between px-1">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-gray-600 hover:text-gray-900 select-none">
                  <input
                    type="checkbox"
                    checked={dontShowAgain}
                    onChange={(e) => setDontShowAgain(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-900 border-gray-300 focus:ring-blue-900 accent-blue-900 cursor-pointer"
                  />
                  <span>다시 보지 않기</span>
                </label>
                <span className="text-[11px] text-gray-400">
                  상단 📢 공지사항에서 다시 확인 가능
                </span>
              </div>
            )}
            <button
              onClick={handleClose}
              className="w-full text-white font-bold text-base py-3 rounded-2xl hover:opacity-95 active:scale-[0.99] transition-all shadow-md"
              style={{ backgroundColor: '#1E3A8A' }}
            >
              닫기
            </button>
          </div>
        </div>
      </div>

      {/* 포스터 확대 보기 모달 */}
      {isZoomed && safeImageUrl && !imageError && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/90 p-2 sm:p-4 backdrop-blur-md"
          onClick={() => setIsZoomed(false)}
        >
          <div
            className="relative max-w-3xl max-h-[95vh] w-full flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setIsZoomed(false)}
              className="absolute -top-10 right-0 text-white/90 hover:text-white text-3xl font-light p-1"
              aria-label="닫기"
            >
              &times;
            </button>
            <div className="overflow-auto max-h-[88vh] rounded-xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={safeImageUrl}
                alt={activePopup?.imageAlt || '공지사항 포스터 확대'}
                className="w-auto h-auto max-w-full rounded-xl object-contain"
              />
            </div>
            <button
              onClick={() => setIsZoomed(false)}
              className="mt-3 px-6 py-2 bg-white/20 hover:bg-white/30 text-white text-xs font-bold rounded-full transition-colors"
            >
              닫기
            </button>
          </div>
        </div>
      )}
    </>
  );
}
