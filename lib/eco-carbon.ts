// 탄소중립 CO2 절감량 계산 유틸리티
// 기준: 환경부·한국교통안전공단 평균 온실가스 배출계수
// - 승용차(내연기관 평균): 142 g CO2/km
// - 시내버스(1인당 평균): 48 g CO2/km (승용차 대비 94 g/km 절감)
// - 도시철도(1인당 평균): 15 g CO2/km (승용차 대비 127 g/km 절감)
// - 도보: 0 g CO2/km (승용차 대비 142 g/km 절감)
// - 30년생 소나무 1그루 흡수량: 연간 약 6.6 kg (약 18 g/일)

export const CAR_CO2_G_PER_KM = 142;
export const BUS_CO2_G_PER_KM = 48;
export const SUBWAY_CO2_G_PER_KM = 15;
export const PINE_TREE_G_PER_DAY = 18;
export const PINE_TREE_G_PER_YEAR = 6600;
export const AVG_TRANSIT_TRIP_KM = 5.0; // 광주 시내 1회 대중교통 평균 이동거리(왕복 기준 일부 보수적 추정 5km)

export interface WalkEcoStats {
  walkCo2SavedGrams: number;
  tripCo2SavedGrams: number; // 대중교통(5km) + 도보 1회 이용 기준 자가용 대비 총 절감량
  caloriesKcal: number;
  pineTreeDays: number;
}

export function calculateWalkEcoStats(
  walkDistanceMeters: number,
  transitType: 'bus' | 'subway' = 'bus'
): WalkEcoStats {
  const safeMeters = Math.max(0, Number.isFinite(walkDistanceMeters) ? walkDistanceMeters : 0);
  const walkKm = safeMeters / 1000;
  const walkCo2SavedGrams = Math.max(1, Math.round(walkKm * CAR_CO2_G_PER_KM));

  const transitSavedPerKm =
    transitType === 'subway'
      ? CAR_CO2_G_PER_KM - SUBWAY_CO2_G_PER_KM
      : CAR_CO2_G_PER_KM - BUS_CO2_G_PER_KM;
  const transitCo2SavedGrams = Math.round(AVG_TRANSIT_TRIP_KM * transitSavedPerKm);
  const tripCo2SavedGrams = transitCo2SavedGrams + walkCo2SavedGrams;

  // 평균 보행 칼로리: 약 0.055 kcal / m
  const caloriesKcal = Math.max(1, Math.round(safeMeters * 0.055));
  const pineTreeDays = Math.max(1, Math.round(tripCo2SavedGrams / PINE_TREE_G_PER_DAY));

  return {
    walkCo2SavedGrams,
    tripCo2SavedGrams,
    caloriesKcal,
    pineTreeDays,
  };
}

export interface CumulativeEcoReport {
  visitCount: number;
  totalCo2SavedGrams: number;
  totalCo2SavedKg: string;
  pineTreeDays: number;
  pineTreesYear: string;
  gradeLabel: string;
  gradeEmoji: string;
  nextGradeLabel: string | null;
  nextGradeRemaining: number;
  progressPercent: number;
}

export function calculateCumulativeEcoReport(visitCount: number): CumulativeEcoReport {
  const safeVisits = Math.max(0, Math.floor(visitCount));
  // 방문 1건당 평균 대중교통 5km(버스/지하철 혼합 평균 절감 ~105g/km = 525g) + 도보 350m(~50g) = 575g CO2 절감
  const perVisitSavedGrams = 575;
  const totalCo2SavedGrams = safeVisits * perVisitSavedGrams;
  const totalCo2SavedKg = (totalCo2SavedGrams / 1000).toFixed(2);
  const pineTreeDays = Math.round(totalCo2SavedGrams / PINE_TREE_G_PER_DAY);
  const pineTreesYear = (totalCo2SavedGrams / PINE_TREE_G_PER_YEAR).toFixed(2);

  let gradeLabel = '새싹 에코 여행자';
  let gradeEmoji = '🌱';
  let nextGradeLabel: string | null = '숲지기 에코 여행자';
  let nextThreshold = 3;
  let prevThreshold = 0;

  if (safeVisits >= 15) {
    gradeLabel = '광주 에코 마스터';
    gradeEmoji = '🏆';
    nextGradeLabel = null;
    nextThreshold = 15;
    prevThreshold = 15;
  } else if (safeVisits >= 8) {
    gradeLabel = '초록 수호자';
    gradeEmoji = '🌳';
    nextGradeLabel = '광주 에코 마스터';
    nextThreshold = 15;
    prevThreshold = 8;
  } else if (safeVisits >= 3) {
    gradeLabel = '숲지기 에코 여행자';
    gradeEmoji = '🌿';
    nextGradeLabel = '초록 수호자';
    nextThreshold = 8;
    prevThreshold = 3;
  }

  const progressPercent =
    nextGradeLabel === null
      ? 100
      : Math.min(100, Math.round(((safeVisits - prevThreshold) / (nextThreshold - prevThreshold)) * 100));

  return {
    visitCount: safeVisits,
    totalCo2SavedGrams,
    totalCo2SavedKg,
    pineTreeDays,
    pineTreesYear,
    gradeLabel,
    gradeEmoji,
    nextGradeLabel,
    nextGradeRemaining: nextGradeLabel ? Math.max(0, nextThreshold - safeVisits) : 0,
    progressPercent,
  };
}

export function formatCo2Grams(grams: number): string {
  if (grams >= 1000) {
    return `${(grams / 1000).toFixed(2)}kg`;
  }
  return `${Math.round(grams)}g`;
}
