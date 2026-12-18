import { NextRequest, NextResponse } from 'next/server';
import { parseStringPromise } from 'xml2js';
import { haversineMeters } from '@/lib/transit-match';

const rawKey = process.env.TOUR_API_SERVICE_KEY || '';
const API_KEY = rawKey.includes('%') ? rawKey : encodeURIComponent(rawKey);
const MOBILE_APP = 'GwangjuEcoTour';

interface VerifiedCoord {
  lat: number;
  lng: number;
}

const geocodeCache = new Map<string, { coord: VerifiedCoord | null; expiresAt: number }>();
const GEOCODE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

async function verifyAddressCoord(
  addr1: string,
  currentLat: number,
  currentLng: number
): Promise<VerifiedCoord | null> {
  const kakaoKey = (process.env.KAKAO_CLIENT_ID || '').trim();
  const cleanAddr = addr1.trim();
  if (!kakaoKey || !cleanAddr || !Number.isFinite(currentLat) || !Number.isFinite(currentLng)) {
    return null;
  }

  // 도로명/지번 번호가 없는 광역 주소만 있는 경우(예: "광주광역시 동구")는 오보정 방지를 위해 제외
  if (!/\d/.test(cleanAddr)) return null;

  const queryAddr = cleanAddr.replace(/^전남광주통합특별시/, '광주광역시');
  const cached = geocodeCache.get(queryAddr);
  let geocoded: VerifiedCoord | null = null;

  if (cached && cached.expiresAt > Date.now()) {
    geocoded = cached.coord;
  } else {
    try {
      const res = await fetch(
        `https://dapi.kakao.com/v2/local/search/address.json?query=${encodeURIComponent(queryAddr)}`,
        {
          headers: { Authorization: `KakaoAK ${kakaoKey}` },
          signal: AbortSignal.timeout(3500),
        }
      );
      if (res.ok) {
        const json = await res.json();
        const doc = json?.documents?.[0];
        const lat = parseFloat(String(doc?.y ?? ''));
        const lng = parseFloat(String(doc?.x ?? ''));
        if (Number.isFinite(lat) && Number.isFinite(lng) && lat > 34 && lat < 36 && lng > 126 && lng < 128) {
          geocoded = { lat, lng };
        }
      }
    } catch {
      geocoded = null;
    }
    if (geocodeCache.size >= 500) {
      const oldest = geocodeCache.keys().next().value;
      if (oldest) geocodeCache.delete(oldest);
    }
    geocodeCache.set(queryAddr, { coord: geocoded, expiresAt: Date.now() + GEOCODE_CACHE_TTL_MS });
  }

  if (!geocoded) return null;
  const driftMeters = haversineMeters(currentLat, currentLng, geocoded.lat, geocoded.lng);
  // TourAPI 원본 좌표가 실제 도로명 주소와 60m~5km 어긋난 경우 자동 보정 좌표 반환
  if (driftMeters >= 60 && driftMeters <= 5000) {
    return geocoded;
  }
  return null;
}

function cleanHtmlText(value: unknown): string {
  if (!value) return '';
  return String(value)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>?/gm, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractHomepageUrl(raw: unknown): string {
  if (!raw) return '';
  const str = String(raw);
  const hrefMatch = str.match(/href=["'](https?:\/\/[^"']+)["']/i);
  if (hrefMatch?.[1]) return hrefMatch[1].trim();
  const plainMatch = str.match(/https?:\/\/[^\s<>"']+/i);
  if (plainMatch?.[0]) return plainMatch[0].trim();
  return '';
}

interface NormalizedIntro {
  useTime?: string;
  restDate?: string;
  useFee?: string;
  parking?: string;
  infoCenter?: string;
  extraLabel?: string;
  extraValue?: string;
}

function normalizeIntro(raw: Record<string, unknown> | null, contentTypeId: string): NormalizedIntro | null {
  if (!raw) return null;

  const pick = (...keys: string[]) => {
    for (const k of keys) {
      const cleaned = cleanHtmlText(raw[k]);
      if (cleaned) return cleaned;
    }
    return '';
  };

  let useTime = pick('usetime', 'usetimeculture', 'opentimefood', 'opentime');
  if (contentTypeId === '32') {
    const checkIn = pick('checkintime');
    const checkOut = pick('checkouttime');
    if (checkIn || checkOut) {
      useTime = [checkIn ? `체크인 ${checkIn}` : '', checkOut ? `체크아웃 ${checkOut}` : '']
        .filter(Boolean)
        .join(' · ');
    }
  }

  const restDate = pick('restdate', 'restdateculture', 'restdatefood', 'restdateshopping');
  const useFee = pick('usefee');
  const parking = pick('parking', 'parkingculture', 'parkingfood', 'parkinglodging', 'parkingshopping');
  const infoCenter = pick(
    'infocenter',
    'infocenterculture',
    'infocenterfood',
    'infocenterlodging',
    'infocentershopping'
  );

  let extraLabel = '';
  let extraValue = '';
  if (contentTypeId === '39') {
    const menu = pick('firstmenu', 'treatmenu');
    if (menu) {
      extraLabel = '대표 메뉴';
      extraValue = menu;
    }
  } else if (contentTypeId === '38') {
    const saleItem = pick('saleitem');
    if (saleItem) {
      extraLabel = '판매 품목';
      extraValue = saleItem;
    }
  } else if (contentTypeId === '12') {
    const exp = pick('expguide');
    if (exp) {
      extraLabel = '체험 안내';
      extraValue = exp;
    }
  }

  if (!useTime && !restDate && !useFee && !parking && !infoCenter && !extraValue) {
    return null;
  }

  return {
    ...(useTime ? { useTime } : {}),
    ...(restDate ? { restDate } : {}),
    ...(useFee ? { useFee } : {}),
    ...(parking ? { parking } : {}),
    ...(infoCenter ? { infoCenter } : {}),
    ...(extraLabel && extraValue ? { extraLabel, extraValue } : {}),
  };
}

async function fetchCommon(contentId: string) {
  const url = `https://apis.data.go.kr/B551011/KorService2/detailCommon2?serviceKey=${API_KEY}&MobileOS=ETC&MobileApp=${MOBILE_APP}&_type=json&contentId=${contentId}`;
  try {
    const res = await fetch(url, { next: { revalidate: 86400 } });
    if (!res.ok) return null;
    const data = await res.json();
    const items = data?.response?.body?.items?.item;
    return Array.isArray(items) ? items[0] || null : items || null;
  } catch {
    return null;
  }
}

async function fetchIntro(contentId: string, contentTypeId: string) {
  if (!contentTypeId) return null;
  const url = `https://apis.data.go.kr/B551011/KorService2/detailIntro2?serviceKey=${API_KEY}&MobileOS=ETC&MobileApp=${MOBILE_APP}&_type=json&contentId=${contentId}&contentTypeId=${contentTypeId}`;
  try {
    const res = await fetch(url, { next: { revalidate: 86400 } });
    if (!res.ok) return null;
    const data = await res.json();
    const items = data?.response?.body?.items?.item;
    return Array.isArray(items) ? items[0] || null : items || null;
  } catch {
    return null;
  }
}

async function fetchPetInfo(contentId: string) {
  const url = `https://apis.data.go.kr/B551011/KorPetTourService2/detailPetTour2?serviceKey=${API_KEY}&MobileOS=ETC&MobileApp=${MOBILE_APP}&_type=json&contentId=${contentId}&pageNo=1&numOfRows=10`;
  try {
    const res = await fetch(url, { next: { revalidate: 86400 } });
    if (!res.ok) return null;
    const data = await res.json();
    const items = data?.response?.body?.items?.item;
    return Array.isArray(items) ? items[0] || null : items || null;
  } catch {
    return null;
  }
}

interface BarrierFreeItem {
  label: string;
  value: string;
}

const BARRIER_FREE_FIELDS: Array<{ key: string; label: string }> = [
  { key: 'wheelchair', label: '휠체어' },
  { key: 'exit', label: '출입통로' },
  { key: 'elevator', label: '엘리베이터' },
  { key: 'restroom', label: '장애인 화장실' },
  { key: 'parking', label: '장애인 주차' },
  { key: 'stroller', label: '유모차 대여' },
  { key: 'lactationroom', label: '수유실' },
  { key: 'braileblock', label: '점자블록' },
  { key: 'audioguide', label: '오디오가이드' },
];

async function fetchBarrierFreeInfo(contentId: string): Promise<BarrierFreeItem[]> {
  const url = `https://apis.data.go.kr/B551011/KorWithService2/detailWithTour2?serviceKey=${API_KEY}&MobileOS=ETC&MobileApp=${MOBILE_APP}&_type=json&contentId=${contentId}`;
  try {
    const res = await fetch(url, { next: { revalidate: 86400 } });
    if (!res.ok) return [];
    const data = await res.json();
    const items = data?.response?.body?.items?.item;
    const raw = (Array.isArray(items) ? items[0] : items) as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') return [];

    const result: BarrierFreeItem[] = [];
    for (const { key, label } of BARRIER_FREE_FIELDS) {
      const cleaned = cleanHtmlText(raw[key]);
      if (cleaned) {
        result.push({ label, value: cleaned });
      }
    }
    return result;
  } catch {
    return [];
  }
}

async function fetchGalleryAndImages(contentId: string, title: string, addr1: string) {
  const keyword = encodeURIComponent(title);
  const galleryUrl = `https://apis.data.go.kr/B551011/PhotoGalleryService1/gallerySearchList1?serviceKey=${API_KEY}&MobileOS=ETC&MobileApp=${MOBILE_APP}&_type=json&keyword=${keyword}&pageNo=1&numOfRows=10`;
  const detailImageUrl = `https://apis.data.go.kr/B551011/KorService2/detailImage2?serviceKey=${API_KEY}&MobileOS=ETC&MobileApp=${MOBILE_APP}&_type=json&contentId=${contentId}&imageYN=Y&pageNo=1&numOfRows=10`;

  const images: string[] = [];
  try {
    const [galleryRes, detailRes] = await Promise.all([
      fetch(galleryUrl, { next: { revalidate: 86400 } }).catch(() => null),
      fetch(detailImageUrl, { next: { revalidate: 86400 } }).catch(() => null),
    ]);

    if (galleryRes && galleryRes.ok) {
      const gData = await galleryRes.json();
      let items = gData?.response?.body?.items?.item;
      if (items) {
        if (!Array.isArray(items)) items = [items];
        const city = addr1 ? addr1.split(' ')[0].substring(0, 2) : '';
        const validItems = items.filter((img: { galPhotographyLocation?: string }) => {
          if (!city) return true;
          const loc = img.galPhotographyLocation || '';
          return loc.includes(city) || loc === '';
        });
        images.push(...validItems.map((img: { galWebImageUrl?: string }) => img.galWebImageUrl).filter(Boolean));
      }
    }

    if (detailRes && detailRes.ok) {
      const dData = await detailRes.json();
      let items = dData?.response?.body?.items?.item;
      if (items) {
        if (!Array.isArray(items)) items = [items];
        images.push(...items.map((img: { originimgurl?: string }) => img.originimgurl).filter(Boolean));
      }
    }
  } catch (e) {
    console.error('Image fetch error:', e);
  }

  return Array.from(new Set(images));
}

// 국가유산청(KHS) 상세 정보 및 이미지 조회
async function fetchHeritageDetail(contentId: string) {
  // contentId: "heritage_{ccbaKdcd}_{ccbaAsno}_{ccbaCtcd}"
  const parts = contentId.split('_');
  if (parts.length !== 4) return { overview: '', gallery: [] };

  const ccbaKdcd = parts[1];
  const ccbaAsno = parts[2];
  const ccbaCtcd = parts[3];

  const dtUrl = `http://www.khs.go.kr/cha/SearchKindOpenapiDt.do?ccbaKdcd=${ccbaKdcd}&ccbaAsno=${ccbaAsno}&ccbaCtcd=${ccbaCtcd}`;
  const imgUrl = `http://www.khs.go.kr/cha/SearchImageOpenapi.do?ccbaKdcd=${ccbaKdcd}&ccbaAsno=${ccbaAsno}&ccbaCtcd=${ccbaCtcd}`;

  let overview = '';
  let images: string[] = [];

  try {
    const [dtRes, imgRes] = await Promise.all([
      fetch(dtUrl, { next: { revalidate: 86400 } }),
      fetch(imgUrl, { next: { revalidate: 86400 } }),
    ]);

    if (dtRes.ok) {
      const dtText = await dtRes.text();
      const dtXml = await parseStringPromise(dtText, { explicitArray: false });
      if (dtXml?.result?.item?.content) {
        overview = cleanHtmlText(dtXml.result.item.content);
      }
      if (dtXml?.result?.item?.imageUrl) {
        const urls = Array.isArray(dtXml.result.item.imageUrl) ? dtXml.result.item.imageUrl : [dtXml.result.item.imageUrl];
        images.push(...urls);
      }
    }

    if (imgRes.ok) {
      const imgText = await imgRes.text();
      const imgXml = await parseStringPromise(imgText, { explicitArray: false });
      let items = imgXml?.result?.item;
      if (items) {
        if (!Array.isArray(items)) items = [items];
        items.forEach((imgItem: { imageUrl?: string | string[] }) => {
          if (imgItem.imageUrl) {
            const urls = Array.isArray(imgItem.imageUrl) ? imgItem.imageUrl : [imgItem.imageUrl];
            images.push(...urls);
          }
        });
      }
    }
  } catch (e) {
    console.error('Heritage detail fetch error:', e);
  }

  images = Array.from(new Set(images));
  return { overview, gallery: images };
}

export async function GET(request: NextRequest) {
  if (!API_KEY) {
    return NextResponse.json({ success: false, error: 'API KEY missing' }, { status: 500 });
  }

  const { searchParams } = request.nextUrl;
  const contentId = searchParams.get('contentId');
  const contentTypeId = searchParams.get('contentTypeId') || '';
  const title = searchParams.get('title');
  const addr1 = searchParams.get('addr1') || '';
  const mapy = parseFloat(searchParams.get('mapy') || '');
  const mapx = parseFloat(searchParams.get('mapx') || '');

  if (!contentId || !title) {
    return NextResponse.json({ success: false, error: 'contentId and title required' }, { status: 400 });
  }

  if (contentId.startsWith('heritage_')) {
    const heritageData = await fetchHeritageDetail(contentId);
    return NextResponse.json({
      success: true,
      data: {
        overview: heritageData.overview,
        homepage: '',
        intro: null,
        barrierFree: [],
        petInfo: null,
        gallery: heritageData.gallery,
        verifiedCoord: null,
      },
    });
  }

  const isCustomId = !/^\d+$/.test(contentId);

  const [common, introRaw, barrierFree, pet, gallery, verifiedCoord] = isCustomId
    ? [null, null, [] as BarrierFreeItem[], null, [] as string[], await verifyAddressCoord(addr1, mapy, mapx)]
    : await Promise.all([
        fetchCommon(contentId),
        fetchIntro(contentId, contentTypeId),
        fetchBarrierFreeInfo(contentId),
        fetchPetInfo(contentId),
        fetchGalleryAndImages(contentId, title, addr1),
        verifyAddressCoord(addr1, mapy, mapx),
      ]);

  return NextResponse.json({
    success: true,
    data: {
      overview: common?.overview ? cleanHtmlText(common.overview) : '',
      homepage: extractHomepageUrl(common?.homepage),
      intro: normalizeIntro(introRaw, contentTypeId),
      barrierFree,
      petInfo: pet
        ? {
            acmpyPsblCpam: pet.acmpyPsblCpam,
            relaRntlPrdlst: pet.relaRntlPrdlst,
            acmpyNeedMtr: pet.acmpyNeedMtr,
            etcAcmpyInfo: pet.etcAcmpyInfo,
          }
        : null,
      gallery,
      verifiedCoord,
    },
  });
}
