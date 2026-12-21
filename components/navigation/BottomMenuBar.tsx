'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { signIn, signOut, useSession } from 'next-auth/react';
import { useEcoTourStore } from '@/store/ecoTourStore';

interface MenuItem {
  id: string;
  label: string;
  mobileLabel: string;
  icon: React.ReactNode;
  href?: string;
  onClick?: () => void;
  badge?: boolean;
}

export default function BottomMenuBar() {
  const { hasActiveNotice } = useEcoTourStore();
  const { data: session, status } = useSession();

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [ecoPoints, setEcoPoints] = useState(0);
  const profileRef = useRef<HTMLDivElement>(null);

  // 로그인 상태일 때 에코포인트 조회
  useEffect(() => {
    if (!session) return;
    const loadPoints = async () => {
      try {
        const res = await fetch('/api/game/score');
        if (res.ok) {
          const data = await res.json();
          if (data.success) {
            setEcoPoints(data.totalScore);
          }
        }
      } catch {
        // 포인트 조회 실패 시 무시
      }
    };
    loadPoints();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadPoints();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [session]);

  // 프로필 팝오버 바깥 클릭 / ESC 닫기
  useEffect(() => {
    if (!isProfileOpen) return;
    function handleClickOutside(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setIsProfileOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setIsProfileOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isProfileOpen]);

  // 향후 메뉴 추가 시 동일 규격 타일로 자동 균등 분할됨
  const menuItems: MenuItem[] = [
    {
      id: 'home',
      label: '홈',
      mobileLabel: '홈',
      onClick: () => window.location.reload(),
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5.5v-6h-5v6H4a1 1 0 01-1-1v-9.5z" />
        </svg>
      ),
    },
    {
      id: 'tourism',
      label: '관광지',
      mobileLabel: '관광지',
      onClick: () => window.dispatchEvent(new Event('openTourismExplore')),
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a2 2 0 01-2.828 0l-4.243-4.243a8 8 0 1111.314 0z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      ),
    },
    {
      id: 'tutorial',
      label: '사용법',
      mobileLabel: '사용법',
      onClick: () => window.dispatchEvent(new Event('openTutorial')),
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
        </svg>
      ),
    },
    {
      id: 'notice',
      label: '공지사항',
      mobileLabel: '공지',
      onClick: () => window.dispatchEvent(new Event('openNotice')),
      badge: hasActiveNotice,
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
        </svg>
      ),
    },
    {
      id: 'about',
      label: '서비스 소개',
      mobileLabel: '소개',
      onClick: () => window.dispatchEvent(new Event('openAbout')),
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      id: 'minigame',
      label: '미니게임',
      mobileLabel: '게임',
      href: '/minigame.html',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
  ];

  // 상단 흰색 사이드바/바텀시트/지도와 뚜렷하게 구분되는 고대비 다크 네이비 타일 스타일 (전 메뉴 100% 동일 크기)
  const itemClassName =
    'group relative flex h-12 sm:h-11 w-full flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 rounded-xl border border-white/20 bg-white/10 hover:bg-white/22 active:bg-white/28 hover:border-emerald-300/60 text-white px-1 sm:px-3 shadow-xs transition-all select-none';

  const nickname = session?.user?.name ?? '사용자';
  const avatarSrc = session?.user?.image ?? null;

  return (
    <nav
      id="bottom-menu-bar"
      aria-label="하단 메인 메뉴"
      className="shrink-0 z-50 border-t-2 border-emerald-400/35 shadow-[0_-6px_24px_rgba(15,23,42,0.28)]"
      style={{
        background: 'linear-gradient(90deg, #0D1E42 0%, #152E66 58%, #164434 100%)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      {/* grid-flow-col auto-cols-fr 로 모든 메뉴 버튼의 가로·세로 크기를 완전히 동일하게 맞춤 */}
      <div className="mx-auto grid w-full max-w-6xl grid-flow-col auto-cols-fr items-center gap-1 sm:gap-2 px-1.5 sm:px-4 py-1.5 sm:py-2">
        {menuItems.map((item) => {
          const inner = (
            <>
              <span className="relative flex h-5 w-5 items-center justify-center shrink-0 text-emerald-200 group-hover:text-white transition-colors">
                {item.icon}
                {item.badge && (
                  <span className="w-2 h-2 rounded-full bg-amber-400 ring-2 ring-[#152E66] absolute -top-0.5 -right-1 animate-pulse" />
                )}
              </span>
              <span className="text-[10px] sm:hidden font-bold leading-tight truncate max-w-full text-white">
                {item.mobileLabel}
              </span>
              <span className="hidden sm:inline text-xs font-bold leading-none truncate text-white">
                {item.label}
              </span>
            </>
          );

          if (item.href) {
            return (
              <a
                key={item.id}
                href={item.href}
                title={item.label}
                aria-label={item.label}
                className={itemClassName}
              >
                {inner}
              </a>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              title={item.label}
              aria-label={item.label}
              className={itemClassName}
            >
              {inner}
            </button>
          );
        })}

        {/* 6번째 슬롯: 로그인 / 내 정보 (다른 모든 메뉴와 100% 동일한 박스 크기) */}
        <div ref={profileRef} className="relative w-full">
          {status === 'loading' ? (
            <div className={`${itemClassName} animate-pulse pointer-events-none`}>
              <span className="h-4 w-4 rounded-full bg-white/25" />
              <span className="h-2.5 w-10 rounded bg-white/25" />
            </div>
          ) : session ? (
            <>
              <button
                type="button"
                onClick={() => setIsProfileOpen((prev) => !prev)}
                aria-expanded={isProfileOpen}
                aria-haspopup="true"
                title={`${nickname} 메뉴`}
                className={itemClassName}
              >
                {avatarSrc ? (
                  <Image
                    src={avatarSrc}
                    alt={`${nickname} 프로필`}
                    width={20}
                    height={20}
                    className="h-5 w-5 rounded-full object-cover shrink-0 ring-2 ring-emerald-300/70"
                  />
                ) : (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 text-[10px] font-extrabold text-slate-950 shrink-0">
                    {nickname.charAt(0)}
                  </span>
                )}
                <span className="text-[10px] sm:hidden font-bold leading-tight truncate max-w-full text-white">
                  내 정보
                </span>
                <span className="hidden sm:inline text-xs font-bold leading-none truncate text-white">
                  {nickname}
                </span>
              </button>

              {isProfileOpen && (
                <div className="absolute right-0 bottom-full mb-2.5 w-48 rounded-2xl bg-white p-2 shadow-xl ring-1 ring-slate-900/10 z-[70]">
                  <div className="px-3 py-2 border-b border-slate-100 mb-1">
                    <p className="text-sm font-bold text-slate-900 truncate">{nickname}</p>
                    <p className="text-xs text-emerald-600 font-bold mt-0.5">🌱 {ecoPoints} 에코포인트</p>
                  </div>
                  <Link
                    href="/my"
                    onClick={() => setIsProfileOpen(false)}
                    className="flex items-center gap-2 w-full rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700 transition-colors"
                  >
                    <span>👤</span>
                    <span>마이페이지</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => signOut()}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                  >
                    <span>🚪</span>
                    <span>로그아웃</span>
                  </button>
                </div>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => signIn('kakao')}
              title="로그인"
              aria-label="로그인"
              className={itemClassName}
            >
              <span className="flex h-5 w-5 items-center justify-center shrink-0 text-emerald-200 group-hover:text-white transition-colors">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </span>
              <span className="text-[10px] sm:hidden font-bold leading-tight truncate max-w-full text-white">
                로그인
              </span>
              <span className="hidden sm:inline text-xs font-bold leading-none truncate text-white">
                로그인
              </span>
            </button>
          )}
        </div>
      </div>
    </nav>
  );
}
