// 광주광역시 시내버스 BIS LINE_KIND 유형별 색상/라벨 공통 정의

export interface BusLineKindStyle {
  label: string;
  bg: string;
  text: string;
  border: string;
}

export const BUS_LINE_KIND_STYLE: Record<string, BusLineKindStyle> = {
  '1': { label: '급행', bg: '#FEE2E2', text: '#DC2626', border: '#FCA5A5' },
  '2': { label: '간선', bg: '#DBEAFE', text: '#1D4ED8', border: '#93C5FD' },
  '3': { label: '지선', bg: '#DCFCE7', text: '#15803D', border: '#86EFAC' },
  '4': { label: '마을', bg: '#FEF3C7', text: '#B45309', border: '#FCD34D' },
  '5': { label: '공항', bg: '#EDE9FE', text: '#6D28D9', border: '#C4B5FD' },
};

export const DEFAULT_BUS_LINE_STYLE: BusLineKindStyle = {
  label: '버스',
  bg: '#E2E8F0',
  text: '#334155',
  border: '#CBD5E1',
};

export function getBusLineKindStyle(lineKind?: string): BusLineKindStyle {
  if (!lineKind) return DEFAULT_BUS_LINE_STYLE;
  return BUS_LINE_KIND_STYLE[lineKind] ?? DEFAULT_BUS_LINE_STYLE;
}
