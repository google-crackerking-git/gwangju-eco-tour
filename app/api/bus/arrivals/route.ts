// 버스 정류장 실시간 도착 정보 조회 API Route
// 광주광역시 BIS API(arriveInfo)를 서버에서 호출하여 프록시합니다.

import { NextRequest, NextResponse } from 'next/server';
import type { BusArrivalInfo } from '@/types';

const BIS_BASE_URL = 'http://apis.data.go.kr/6290000/gj_bis';

export async function GET(request: NextRequest) {
  const rawKey = process.env.BUS_API_SERVICE_KEY || '';
  const serviceKey = rawKey.includes('%') ? rawKey : encodeURIComponent(rawKey);

  if (!serviceKey) {
    return NextResponse.json(
      { success: false, error: 'BUS_API_SERVICE_KEY 환경변수가 설정되지 않았습니다.' },
      { status: 500 }
    );
  }

  const stopId = request.nextUrl.searchParams.get('stopId')?.trim() ?? '';
  if (!stopId || !/^[a-zA-Z0-9_-]{1,32}$/.test(stopId)) {
    return NextResponse.json(
      { success: false, error: '유효한 stopId 파라미터가 필요합니다.' },
      { status: 400 }
    );
  }

  try {
    const url = new URL(`${BIS_BASE_URL}/arriveInfo`);
    url.searchParams.set('serviceKey', serviceKey);
    url.searchParams.set('BUSSTOP_ID', stopId);
    url.searchParams.set('resultType', 'json');

    const response = await fetch(url.toString(), {
      cache: 'no-store',
    });

    if (!response.ok) {
      throw new Error(`BIS API 응답 오류: ${response.status}`);
    }

    const data = await response.json();
    const resultCode = data?.RESPONSE?.RESULT?.RESULT_CODE ?? data?.RESULT?.RESULT_CODE;

    // 운행 종료 등으로 도착 정보가 없을 때 BIS가 ERROR("해당 정보가 존재하지 않습니다.")를 반환할 수 있음
    let rawItems =
      data?.RESPONSE?.ARRIVE_LIST?.ITEM ??
      data?.ARRIVE_LIST?.ITEM ??
      data?.BUSSTOP_LIST ??
      [];

    if (!Array.isArray(rawItems)) {
      rawItems = rawItems ? [rawItems] : [];
    }

    if (resultCode === 'ERROR' && rawItems.length === 0) {
      return NextResponse.json(
        { success: true, data: [], updatedAt: new Date().toISOString() },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const arrivalList: BusArrivalInfo[] = rawItems.map((item: Record<string, unknown>) => {
      const remainMinRaw = Number(item.REMAIN_MIN ?? 0);
      const remainStopRaw = Number(item.REMAIN_STOP ?? 0);
      const arriveFlag = Number(item.ARRIVE_FLAG ?? 0) === 1;

      return {
        lineId: String(item.LINE_ID ?? ''),
        lineName: String(item.LINE_NAME ?? item.SHORT_LINE_NAME ?? ''),
        lineKind: String(item.LINE_KIND ?? ''),
        remainMin: Number.isFinite(remainMinRaw) ? remainMinRaw : 0,
        remainStop: Number.isFinite(remainStopRaw) ? remainStopRaw : 0,
        currStopName: String(item.BUSSTOP_NAME ?? ''),
        dirStart: String(item.DIR_START ?? ''),
        dirEnd: String(item.DIR_END ?? ''),
        lowBus: String(item.LOW_BUS ?? '0') === '1',
        arriveSoon: arriveFlag || remainMinRaw <= 1,
        metroFlag: String(item.METRO_FLAG ?? '0'),
      };
    });

    arrivalList.sort((a, b) => {
      if (a.arriveSoon !== b.arriveSoon) return a.arriveSoon ? -1 : 1;
      return a.remainMin - b.remainMin;
    });

    return NextResponse.json(
      {
        success: true,
        data: arrivalList,
        updatedAt: new Date().toISOString(),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('[Bus Arrivals API Error]', error);
    return NextResponse.json(
      { success: false, error: '버스 도착 정보를 불러오는데 실패했습니다.' },
      { status: 500 }
    );
  }
}
