'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface VisitStats {
  todayVisits: number;
  totalVisits: number;
}

// 데스크톱/모바일 두 곳에 마운트되어도 페이지 로드당 POST 1회만 호출하도록 공유 Promise 사용
let sharedVisitPromise: Promise<VisitStats | null> | null = null;

function fetchVisitStatsOnce(): Promise<VisitStats | null> {
  if (!sharedVisitPromise) {
    sharedVisitPromise = fetch('/api/analytics/visit', {
      method: 'POST',
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.success && json.data) {
          return {
            todayVisits: Number(json.data.todayVisits ?? 0),
            totalVisits: Number(json.data.totalVisits ?? 0),
          };
        }
        return null;
      })
      .catch(() => null);
  }
  return sharedVisitPromise;
}

interface VisitorCounterProps {
  variant?: 'mobile' | 'desktop';
}

export default function VisitorCounter({ variant = 'desktop' }: VisitorCounterProps) {
  const [stats, setStats] = useState<VisitStats | null>(null);

  useEffect(() => {
    let mounted = true;
    fetchVisitStatsOnce().then((data) => {
      if (mounted && data) {
        setStats(data);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  if (variant === 'mobile') {
    return (
      <div className="flex items-center gap-1.5 shrink-0">
        {stats && (
          <div
            className="flex items-center gap-1 rounded-full bg-white/15 border border-white/20 px-2 py-0.5 text-[10px] font-bold text-white whitespace-nowrap"
            title={`오늘 방문자 ${stats.todayVisits.toLocaleString()}명 · 총 방문자 ${stats.totalVisits.toLocaleString()}명`}
          >
            <span className="text-emerald-200">오늘</span>
            <span>{stats.todayVisits.toLocaleString()}</span>
            <span className="text-white/40">|</span>
            <span className="text-blue-200">총</span>
            <span>{stats.totalVisits.toLocaleString()}</span>
          </div>
        )}
        <Link
          href="/privacy"
          title="개인정보 처리방침"
          aria-label="개인정보 처리방침"
          className="rounded-full bg-white/15 hover:bg-white/25 border border-white/20 px-2 py-0.5 text-[10px] font-bold text-blue-100 hover:text-white transition-colors whitespace-nowrap"
        >
          개인정보
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-2.5 pt-2 border-t border-white/15 flex items-center justify-between gap-2 text-[11px] text-blue-100/90">
      <div className="flex items-center gap-1.5 min-w-0">
        {stats ? (
          <>
            <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-1.5 py-0.5 font-semibold text-white">
              <span className="text-emerald-300">오늘</span>
              <span>{stats.todayVisits.toLocaleString()}</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-1.5 py-0.5 font-semibold text-white">
              <span className="text-blue-200">전체</span>
              <span>{stats.totalVisits.toLocaleString()}</span>
            </span>
          </>
        ) : (
          <span className="text-[10px] text-blue-200/70">방문자 집계 중...</span>
        )}
      </div>
      <Link
        href="/privacy"
        className="text-[10px] font-semibold text-blue-100/90 hover:text-white hover:underline shrink-0"
      >
        개인정보 처리방침
      </Link>
    </div>
  );
}
