// 광주 대중교통 추천 탄소중립 에코 코스 큐레이션 데이터

export interface EcoCourseSpot {
  name: string;
  searchKeyword: string;
  lat: number;
  lng: number;
  addr1: string;
  contentTypeId: 12 | 14 | 39 | 32 | 38;
}

export interface EcoCourse {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  transitLabel: string;
  durationLabel: string;
  co2SavedGrams: number;
  spots: EcoCourseSpot[];
}

export const GWANGJU_ECO_COURSES: EcoCourse[] = [
  {
    id: 'acc-yangnim-culture',
    title: '1호선 예술·근대역사 도보 코스',
    subtitle: '지하철 문화전당역에서 출발해 예술과 역사를 걸어서 만나는 대표 친환경 코스',
    badge: '반나절 추천',
    transitLabel: '🚇 도시철도 1호선 문화전당역',
    durationLabel: '약 3시간',
    co2SavedGrams: 1720,
    spots: [
      {
        name: '국립아시아문화전당',
        searchKeyword: '국립아시아문화전당',
        lat: 35.1467,
        lng: 126.9203,
        addr1: '광주광역시 동구 문화전당로 38',
        contentTypeId: 14,
      },
      {
        name: '5·18 민주광장',
        searchKeyword: '518민주광장',
        lat: 35.1463,
        lng: 126.9189,
        addr1: '광주광역시 동구 금남로1가',
        contentTypeId: 12,
      },
      {
        name: '양림동 펭귄마을',
        searchKeyword: '펭귄마을',
        lat: 35.1387,
        lng: 126.9154,
        addr1: '광주광역시 남구 천변좌로446번길 7',
        contentTypeId: 12,
      },
    ],
  },
  {
    id: 'songjeong-ktx-food',
    title: 'KTX 송정역 도보 미식·시장 코스',
    subtitle: '광주송정역 도착 즉시 자가용 없이 1913송정역시장과 송정공원을 즐기는 코스',
    badge: '당일치기',
    transitLabel: '🚇 도시철도 1호선 광주송정역',
    durationLabel: '약 2시간 30분',
    co2SavedGrams: 1380,
    spots: [
      {
        name: '1913송정역시장',
        searchKeyword: '송정역시장',
        lat: 35.1365,
        lng: 126.7924,
        addr1: '광주광역시 광산구 송정로8번길 13',
        contentTypeId: 38,
      },
      {
        name: '송정공원',
        searchKeyword: '송정공원',
        lat: 35.1436,
        lng: 126.7989,
        addr1: '광주광역시 광산구 송정동',
        contentTypeId: 12,
      },
    ],
  },
  {
    id: 'mudeungsan-eco-healing',
    title: '무등산 유네스코 지질공원 에코 힐링',
    subtitle: '시내버스로 증심사 지구까지 이동해 숲길과 미술관을 함께 누리는 탄소중립 코스',
    badge: '자연·힐링',
    transitLabel: '🚌 시내버스 증심사 방면',
    durationLabel: '약 4시간',
    co2SavedGrams: 2150,
    spots: [
      {
        name: '무등산 증심사',
        searchKeyword: '증심사',
        lat: 35.1337,
        lng: 126.9606,
        addr1: '광주광역시 동구 증심사길 177',
        contentTypeId: 12,
      },
      {
        name: '의재미술관',
        searchKeyword: '의재미술관',
        lat: 35.1328,
        lng: 126.9562,
        addr1: '광주광역시 동구 증심사길 155',
        contentTypeId: 14,
      },
    ],
  },
  {
    id: 'family-museum-park',
    title: '중외공원 박물관·미술관 가족 코스',
    subtitle: '유모차·휠체어 이동이 편한 평지 위주의 광주 대표 문화·박물관 대중교통 코스',
    badge: '무장애·가족',
    transitLabel: '🚌 시내버스 중외공원·박물관',
    durationLabel: '약 3시간',
    co2SavedGrams: 1640,
    spots: [
      {
        name: '국립광주박물관',
        searchKeyword: '국립광주박물관',
        lat: 35.1889,
        lng: 126.8831,
        addr1: '광주광역시 북구 하서로 110',
        contentTypeId: 14,
      },
      {
        name: '광주시립미술관',
        searchKeyword: '광주시립미술관',
        lat: 35.1835,
        lng: 126.8794,
        addr1: '광주광역시 북구 하서로 52',
        contentTypeId: 14,
      },
      {
        name: '광주역사민속박물관',
        searchKeyword: '광주역사민속박물관',
        lat: 35.1822,
        lng: 126.8772,
        addr1: '광주광역시 북구 서하로 48-25',
        contentTypeId: 14,
      },
    ],
  },
];
