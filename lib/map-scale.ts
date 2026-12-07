// 카카오 지도 줌 레벨(level 1=최대 확대 ~ 14=최대 축소)에 따른 마커 크기 스케일 계산

export function getMarkerZoomScale(level: number, isSelected = false): number {
  let scale: number;
  if (level <= 2) scale = 1.22;
  else if (level === 3) scale = 1.1;
  else if (level === 4) scale = 1.0;
  else if (level === 5) scale = 0.88;
  else if (level === 6) scale = 0.74;
  else if (level === 7) scale = 0.62;
  else scale = 0.5;

  // 선택된 마커는 축소 시에도 쉽게 찾을 수 있도록 최소 크기 보장
  return isSelected ? Math.max(scale, 0.85) : scale;
}
