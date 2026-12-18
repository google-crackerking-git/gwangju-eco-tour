'use client';

import { useState } from 'react';
import { useEcoTourStore } from '@/store/ecoTourStore';
import RouteList from './RouteList';
import SubwayStationList from './SubwayStationList';
import TourismSearchList from './TourismSearchList';
import type { TourismContentType, TourismPlace, SelectedStop } from '@/types';
import { CONTENT_TYPE_COLORS, CONTENT_TYPE_ICONS, CONTENT_TYPE_LABELS } from '@/types';

type TabType = 'bus' | 'subway' | 'tourism';

// Category filter config — order mirrors the store DEFAULT_CATEGORIES
const CATEGORY_IDS: TourismContentType[] = [12, 14, 39, 32, 38];

const CATEGORY_ACTIVE_BG: Record<TourismContentType, string> = {
  12: '#DBEAFE',
  14: '#EDE9FE',
  39: '#FFEDD5',
  32: '#D1FAE5',
  38: '#FCE7F3',
};

interface TransportPanelProps {
  onStopSelect: (stop: SelectedStop, initialTourism?: TourismPlace) => void;
  mobileCompact?: boolean;
  onRequestExpand?: () => void;
}

export default function TransportPanel({
  onStopSelect,
  mobileCompact = false,
  onRequestExpand,
}: TransportPanelProps) {
  const [activeTab, setActiveTab] = useState<TabType>('bus');
  const { activeCategories, toggleCategory, setTransportMode } = useEcoTourStore();

  function handleTabChange(tab: TabType) {
    setActiveTab(tab);
    if (tab === 'bus' || tab === 'subway') {
      setTransportMode(tab);
    }
  }

  return (
    <div className="flex h-full flex-col bg-slate-50/40">
      {/* ── Segmented Pill Tab Switcher ── */}
      <div className={`bg-white border-b border-slate-100 shrink-0 ${mobileCompact ? 'px-2.5 pt-1.5 pb-1' : 'px-3 pt-3 pb-2'}`}>
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => handleTabChange('bus')}
            className={`flex items-center justify-center gap-1 rounded-xl font-bold transition-all ${
              mobileCompact ? 'py-1.5 text-[11px]' : 'py-2 text-xs sm:text-sm'
            } ${
              activeTab === 'bus'
                ? 'bg-white text-blue-900 shadow-sm ring-1 ring-slate-200/70'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>🚌</span>
            <span>시내버스</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('subway')}
            className={`flex items-center justify-center gap-1 rounded-xl font-bold transition-all ${
              mobileCompact ? 'py-1.5 text-[11px]' : 'py-2 text-xs sm:text-sm'
            } ${
              activeTab === 'subway'
                ? 'bg-white text-purple-700 shadow-sm ring-1 ring-slate-200/70'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>🚇</span>
            <span>도시철도</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('tourism')}
            className={`flex items-center justify-center gap-1 rounded-xl font-bold transition-all ${
              mobileCompact ? 'py-1.5 text-[11px]' : 'py-2 text-xs sm:text-sm'
            } ${
              activeTab === 'tourism'
                ? 'bg-white text-emerald-700 shadow-sm ring-1 ring-slate-200/70'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>🔍</span>
            <span>관광지</span>
          </button>
        </div>
      </div>

      {/* ── Category filter (관광지, 문화시설, 음식점, 숙박, 쇼핑) ── */}
      <div
        className={`grid grid-cols-5 gap-1 border-b border-slate-100 bg-white shrink-0 ${
          mobileCompact ? 'px-2.5 py-1' : 'px-3 py-2'
        }`}
      >
        {CATEGORY_IDS.map((id) => {
          const isActive = activeCategories.includes(id);
          return (
            <button
              key={id}
              type="button"
              onClick={() => toggleCategory(id)}
              aria-pressed={isActive}
              className={`flex items-center justify-center gap-0.5 rounded-full px-1 py-1.5 text-[11px] font-bold transition-all whitespace-nowrap border ${
                isActive ? 'shadow-2xs' : 'border-slate-200/70'
              }`}
              style={
                isActive
                  ? {
                      backgroundColor: CATEGORY_ACTIVE_BG[id],
                      color: CONTENT_TYPE_COLORS[id],
                      borderColor: `${CONTENT_TYPE_COLORS[id]}33`,
                    }
                  : {
                      backgroundColor: '#F8FAFC',
                      color: '#94A3B8',
                    }
              }
            >
              <span className="text-[11px]">{CONTENT_TYPE_ICONS[id]}</span>
              <span className="truncate">{CONTENT_TYPE_LABELS[id]}</span>
            </button>
          );
        })}
      </div>

      {/* ── Tab content ── */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {activeTab === 'bus' ? (
          <RouteList
            onStopSelect={onStopSelect}
            mobileCompact={mobileCompact}
            onRequestExpand={onRequestExpand}
          />
        ) : activeTab === 'subway' ? (
          <SubwayStationList onStopSelect={onStopSelect} />
        ) : (
          <TourismSearchList
            onStopSelect={onStopSelect}
            mobileCompact={mobileCompact}
            onRequestExpand={onRequestExpand}
          />
        )}
      </div>

      {/* ── 하단 팀 정보 및 출처 안내 (모바일에서는 하단 메뉴바에 '서비스소개'가 있으므로 공간 절약을 위해 데스크톱에서만 표시) ── */}
      {!mobileCompact && (
        <div className="border-t border-slate-100 bg-white px-3 py-2 flex items-center justify-between text-[11px] text-slate-500 shrink-0">
          <span>© 방송대 코드아이</span>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('openAbout'))}
            className="text-blue-700 hover:text-blue-900 hover:underline font-semibold flex items-center gap-1 transition-colors"
          >
            <span>ℹ️</span> 서비스 소개 및 출처
          </button>
        </div>
      )}
    </div>
  );
}
