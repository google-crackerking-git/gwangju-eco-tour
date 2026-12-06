'use client';

import { useSession, signIn } from 'next-auth/react';
import UserProfile from './UserProfile';

interface LoginButtonProps {
  dropdownDirection?: 'up' | 'down';
}

export default function LoginButton({ dropdownDirection = 'down' }: LoginButtonProps) {
  const { data: session, status } = useSession();

  if (status === 'loading') {
    return (
      <div className="h-8 w-20 md:h-9 md:w-28 animate-pulse rounded-full bg-white/20" />
    );
  }

  if (session) {
    return <UserProfile session={session} dropdownDirection={dropdownDirection} />;
  }

  return (
    <button
      onClick={() => signIn('kakao')}
      className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 md:px-3.5 md:py-1.5 text-[11px] md:text-xs font-extrabold text-slate-950 shadow-sm transition-opacity hover:opacity-90 active:opacity-80 shrink-0"
      style={{ backgroundColor: '#FEE500' }}
      type="button"
    >
      {/* Kakao chat-bubble SVG icon */}
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        width="15"
        height="15"
        aria-hidden="true"
        className="md:w-[17px] md:h-[17px] shrink-0"
      >
        <path
          d="M12 3C6.477 3 2 6.582 2 11c0 2.823 1.706 5.307 4.285 6.84L5.2 21.3a.5.5 0 0 0 .72.545l4.37-2.62A12.5 12.5 0 0 0 12 19c5.523 0 10-3.582 10-8s-4.477-8-10-8z"
          fill="currentColor"
        />
      </svg>
      <span className="sm:hidden">로그인</span>
      <span className="hidden sm:inline">카카오 로그인</span>
    </button>
  );
}
