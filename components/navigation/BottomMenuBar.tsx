'use client';

import LoginButton from '@/components/auth/LoginButton';
import { useEcoTourStore } from '@/store/ecoTourStore';

interface MenuItem {
  id: string;
  icon: string;
  label: string;
  mobileLabel: string;
  href?: string;
  onClick?: () => void;
  highlight?: boolean;
  showNoticeBadge?: boolean;
}

export default function BottomMenuBar() {
  const { hasActiveNotice } = useEcoTourStore();

  // 향후 메뉴 추가·변경이 용이하도록 배열 기반으로 정의
  const menuItems: MenuItem[] = [
    {
      id: 'home',
      icon: '🏠',
      label: '홈',
      mobileLabel: '홈',
      onClick: () => window.location.reload(),
    },
    {
      id: 'tutorial',
      icon: '💡',
      label: '사용법',
      mobileLabel: '사용법',
      onClick: () => window.dispatchEvent(new Event('openTutorial')),
    },
    {
      id: 'notice',
      icon: '📢',
      label: '공지사항',
      mobileLabel: '공지',
      onClick: () => window.dispatchEvent(new Event('openNotice')),
      showNoticeBadge: hasActiveNotice,
    },
    {
      id: 'about',
      icon: 'ℹ️',
      label: '서비스 소개',
      mobileLabel: '소개',
      onClick: () => window.dispatchEvent(new Event('openAbout')),
    },
    {
      id: 'minigame',
      icon: '🎮',
      label: '미니게임',
      mobileLabel: '게임',
      href: '/minigame.html',
      highlight: true,
    },
  ];

  return (
    <nav
      id="bottom-menu-bar"
      aria-label="하단 메인 메뉴"
      className="shrink-0 z-50 border-t border-white/15 shadow-[0_-4px_20px_rgba(15,23,42,0.18)]"
      style={{
        background: 'linear-gradient(90deg, #102352 0%, #173573 58%, #1C5A41 100%)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      <div className="flex items-center justify-between gap-2 px-2.5 sm:px-5 h-14">
        {/* 좌측/중앙 확장형 메뉴 목록 */}
        <div className="flex items-center gap-1 sm:gap-2 overflow-x-auto py-1.5 min-w-0 flex-1">
          {menuItems.map((item) => {
            const commonClass = item.highlight
              ? 'relative shrink-0 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-xl sm:rounded-full text-slate-950 bg-gradient-to-r from-amber-300 to-amber-400 hover:from-amber-200 hover:to-amber-300 font-extrabold shadow-sm border border-amber-200/80 transition-all'
              : 'relative shrink-0 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-xl sm:rounded-full text-white/90 hover:text-white hover:bg-white/15 sm:bg-white/10 sm:border sm:border-white/15 font-bold transition-all';

            const content = (
              <>
                <span className="text-sm sm:text-xs leading-none">{item.icon}</span>
                <span className="text-[10px] sm:hidden leading-tight">{item.mobileLabel}</span>
                <span className="hidden sm:inline text-xs leading-none">{item.label}</span>
                {item.showNoticeBadge && (
                  <span className="w-2 h-2 rounded-full bg-amber-400 ring-2 ring-[#173573] absolute top-1 right-1 sm:-top-0.5 sm:-right-0.5 animate-pulse" />
                )}
              </>
            );

            if (item.href) {
              return (
                <a
                  key={item.id}
                  href={item.href}
                  title={item.label}
                  aria-label={item.label}
                  className={commonClass}
                >
                  {content}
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
                className={commonClass}
              >
                {content}
              </button>
            );
          })}
        </div>

        {/* 우측 계정/로그인 영역 */}
        <div className="flex items-center gap-2 pl-2 border-l border-white/15 shrink-0">
          <LoginButton dropdownDirection="up" />
        </div>
      </div>
    </nav>
  );
}
