// 한국관광공사 TourAPI 원본 좌표가 실제 도로명 주소와 크게 어긋난 것이 확인된 장소 보정 테이블
// (추가로 상세 조회 시 카카오 주소 검색 API로 실시간 자동 검증·보정도 함께 수행됩니다.)

export interface CoordOverride {
  mapy: number; // 위도 (lat)
  mapx: number; // 경도 (lng)
}

export const TOURISM_COORD_OVERRIDES: Record<string, CoordOverride> = {
  // 마천루 (서구 월드컵4강로 236): TourAPI 원본(35.16036, 126.86740)이 실제 위치보다 북서쪽 386m 어긋남
  '816554': {
    mapy: 35.1573244650366,
    mapx: 126.869441863832,
  },
};

export function applyCoordOverrides<T extends { contentId: string; mapx: number; mapy: number }>(
  places: T[]
): T[] {
  return places.map((place) => {
    const override = TOURISM_COORD_OVERRIDES[place.contentId];
    if (!override) return place;
    return {
      ...place,
      mapy: override.mapy,
      mapx: override.mapx,
    };
  });
}
