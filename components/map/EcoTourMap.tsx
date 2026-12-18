'use client';

import { useCallback, useMemo, useEffect, useRef, useState } from 'react';
import { useKakaoLoader, Map, CustomOverlayMap, Polyline } from 'react-kakao-maps-sdk';
import { useEcoTourStore } from '@/store/ecoTourStore';
import { GWANGJU_CENTER } from '@/data/subway-stations';
import BusStopMarker from './BusStopMarker';
import SubwayStationMarker from './SubwayStationMarker';
import TourismMarker from './TourismMarker';
import CharacterLoader from '@/components/character/CharacterLoader';
import { calculateWalkEcoStats, formatCo2Grams } from '@/lib/eco-carbon';
import type { BusStationSummary, SelectedStop, WalkRouteData } from '@/types';

// 거리 계산 함수 (Haversine)
function getDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3;
  const p1 = lat1 * Math.PI / 180;
  const p2 = lat2 * Math.PI / 180;
  const dp = (lat2 - lat1) * Math.PI / 180;
  const dl = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

const MAX_GPS_ACCURACY_METERS = 1000;

function isReliableGpsPosition(pos: GeolocationPosition): boolean {
  const { latitude, longitude, accuracy } = pos.coords;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  // 데스크톱 등 GPS가 없는 기기의 부정확한 IP 기반 위치(> 1km)는 제외
  if (typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy > MAX_GPS_ACCURACY_METERS) {
    return false;
  }
  return true;
}

interface EcoTourMapProps {
  onStopSelect: (stop: SelectedStop) => void;
}

export default function EcoTourMap({ onStopSelect }: EcoTourMapProps) {
  const [loading, error] = useKakaoLoader({
    appkey: process.env.NEXT_PUBLIC_KAKAO_MAP_KEY!,
    libraries: ['clusterer'],
  });

  const {
    transportMode,
    busStops,
    allBusStations,
    setAllBusStations,
    selectedBusRoute,
    selectedRouteDir,
    subwayStations,
    nearbyTourism,
    selectedStop,
    selectedTourism,
    walkRoute,
    setWalkRoute,
    setSelectedTourism,
    setSidebarOpen,
    isMobileSheetOpen,
    setMobileSheetOpen,
    setSelectedStop,
    setNearbyTourism,
    activeCategories,
    allTourism,
  } = useEcoTourStore();

  const [map, setMap] = useState<kakao.maps.Map | null>(null);
  const [mapViewport, setMapViewport] = useState<{
    swLat: number;
    swLng: number;
    neLat: number;
    neLng: number;
    level: number;
  } | null>(null);
  // 사용자 위치는 지도 화면 표시용 일회성 메모리 상태만 사용하며 저장소·서버로 절대 저장/전송하지 않습니다.
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [isFollowingUser, setIsFollowingUser] = useState(true);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [isWalkLoading, setIsWalkLoading] = useState(false);
  const walkCacheRef = useRef<Record<string, WalkRouteData>>({});
  const isFollowingUserRef = useRef(true);
  const hasCenteredInitialUserRef = useRef(false);
  const lastCenteredCoordsRef = useRef<{ lat: number; lng: number } | null>(null);
  const selectionRef = useRef({
    selectedStop,
    selectedTourism,
    selectedBusRoute,
    isMobileSheetOpen,
  });

  useEffect(() => {
    selectionRef.current = {
      selectedStop,
      selectedTourism,
      selectedBusRoute,
      isMobileSheetOpen,
    };
    if (selectedStop || selectedTourism || selectedBusRoute) {
      isFollowingUserRef.current = false;
      setIsFollowingUser(false);
    }
  }, [selectedStop, selectedTourism, selectedBusRoute, isMobileSheetOpen]);

  const syncMapViewport = useCallback((targetMap: kakao.maps.Map) => {
    const bounds = targetMap.getBounds();
    if (!bounds) return;
    const sw = bounds.getSouthWest();
    const ne = bounds.getNorthEast();
    const next = {
      swLat: sw.getLat(),
      swLng: sw.getLng(),
      neLat: ne.getLat(),
      neLng: ne.getLng(),
      level: targetMap.getLevel(),
    };
    setMapViewport((prev) => {
      if (
        prev &&
        prev.level === next.level &&
        Math.abs(prev.swLat - next.swLat) < 1e-5 &&
        Math.abs(prev.swLng - next.swLng) < 1e-5 &&
        Math.abs(prev.neLat - next.neLat) < 1e-5 &&
        Math.abs(prev.neLng - next.neLng) < 1e-5
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  // 상단 HUD와 모바일 하단 시트에 가려지지 않는 열린 지도 영역의 정중앙에 특정 좌표를 단 한 번의 setCenter로 배치
  // (setCenter + panBy 연속 호출로 인한 화면 튐과 모바일 마커 깜빡임/사라짐 현상 방지)
  const centerInOpenArea = useCallback(
    (targetMap: kakao.maps.Map, lat: number, lng: number, zoomLevel?: number) => {
      if (typeof window === 'undefined' || !window.kakao?.maps) return;
      if (typeof zoomLevel === 'number' && targetMap.getLevel() !== zoomLevel) {
        targetMap.setLevel(zoomLevel);
      }

      const targetPos = new window.kakao.maps.LatLng(lat, lng);
      const container = document.getElementById('map-wrapper');
      const containerHeight = container?.clientHeight || window.innerHeight;
      const isMobile = window.innerWidth < 768;
      const openTop = isMobile ? 44 : 60;

      let dy = 0;
      if (isMobile) {
        const { selectedStop: curStop, isMobileSheetOpen: sheetOpen } = selectionRef.current;
        let bottomSheetReserve = Math.round(window.innerHeight * 0.40);
        if (curStop) {
          const tourismSheet = document.getElementById('mobile-tourism-sheet');
          const measured = tourismSheet?.getBoundingClientRect().height ?? 0;
          bottomSheetReserve = sheetOpen
            ? (measured > 0 ? Math.round(measured) : Math.round(window.innerHeight * 0.40))
            : 56;
        } else {
          const transportSheet = document.getElementById('mobile-transport-sheet');
          const measured = transportSheet?.getBoundingClientRect().height ?? 0;
          if (measured > 0) {
            bottomSheetReserve = Math.round(measured);
          }
        }
        const openBottom = Math.max(openTop + 100, containerHeight - bottomSheetReserve);
        const targetY = (openTop + openBottom) / 2;
        dy = Math.round(containerHeight / 2 - targetY);
      } else {
        const targetY = (openTop + containerHeight) / 2;
        dy = Math.round(containerHeight / 2 - targetY);
      }

      const projection = targetMap.getProjection();
      if (projection && dy !== 0) {
        const targetPt = projection.pointFromCoords(targetPos);
        // 지도 중심을 남쪽(+dy)으로 이동하면 대상 좌표가 화면 위쪽(열린 영역 정중앙)에 위치합니다.
        const shiftedPos = projection.coordsFromPoint(
          new window.kakao.maps.Point(targetPt.x, targetPt.y + dy)
        );
        targetMap.setCenter(shiftedPos);
      } else {
        targetMap.setCenter(targetPos);
      }

      lastCenteredCoordsRef.current = { lat, lng };
      syncMapViewport(targetMap);
    },
    [syncMapViewport]
  );

  // GPS가 있는 기기(스마트폰 등)에서 실시간 위치 추적 (저장/서버 전송 없음, 언마운트 시 즉시 해제)
  useEffect(() => {
    if (!map) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setUserLocation(null);
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (!isReliableGpsPosition(pos)) {
          return;
        }
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserLocation(coords);
        setLocationError(null);

        const { selectedStop: curStop, selectedTourism: curTourism, selectedBusRoute: curRoute } =
          selectionRef.current;
        if (isFollowingUserRef.current && !curStop && !curTourism && !curRoute) {
          const isInitial = !hasCenteredInitialUserRef.current;
          const prevCentered = lastCenteredCoordsRef.current;
          const movedMeters = prevCentered
            ? getDistance(prevCentered.lat, prevCentered.lng, coords.lat, coords.lng)
            : Infinity;

          // 최초 1회 또는 실제 이동(8m 이상) 시에만 카메라 재중앙 정렬 (정지 중 GPS 미세 흔들림으로 인한 지도 튐 방지)
          if (isInitial || movedMeters >= 8) {
            hasCenteredInitialUserRef.current = true;
            centerInOpenArea(map, coords.lat, coords.lng, isInitial ? 4 : undefined);
          }
        }
      },
      () => {
        // GPS가 없거나 권한이 거부된 기기에서는 위치 마커를 표시하지 않음
        setUserLocation(null);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
      setUserLocation(null);
    };
  }, [map, centerInOpenArea]);

  const handleLocateMe = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('GPS 위치 정보를 지원하지 않는 기기입니다.');
      return;
    }

    setLocationError(null);
    isFollowingUserRef.current = true;
    setIsFollowingUser(true);

    if (userLocation && map) {
      hasCenteredInitialUserRef.current = true;
      centerInOpenArea(map, userLocation.lat, userLocation.lng, 4);
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        if (!isReliableGpsPosition(pos)) {
          setUserLocation(null);
          isFollowingUserRef.current = false;
          setIsFollowingUser(false);
          setLocationError('GPS가 없는 기기에서는 내 위치를 표시할 수 없습니다.');
          return;
        }
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserLocation(coords);
        if (map) {
          hasCenteredInitialUserRef.current = true;
          centerInOpenArea(map, coords.lat, coords.lng, 4);
        }
      },
      (err) => {
        setIsLocating(false);
        isFollowingUserRef.current = false;
        setIsFollowingUser(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError('위치 권한이 거부되었습니다. 브라우저 설정에서 허용해주세요.');
        } else if (err.code === err.TIMEOUT) {
          setLocationError('GPS 신호를 확인하지 못했습니다. 다시 시도해주세요.');
        } else {
          setLocationError('GPS가 없는 기기이거나 현재 위치를 확인할 수 없습니다.');
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  };

  const handleMapCreate = useCallback(
    (targetMap: kakao.maps.Map) => {
      setMap(targetMap);
      syncMapViewport(targetMap);
    },
    [syncMapViewport]
  );

  const handleMapDragStart = useCallback(() => {
    isFollowingUserRef.current = false;
    setIsFollowingUser(false);
  }, []);

  // 전체 버스 정류소 목록 초기 로딩 (서버 24시간 캐시 사용)
  useEffect(() => {
    if (allBusStations.length > 0) return;
    const controller = new AbortController();
    fetch('/api/bus/stations', { signal: controller.signal })
      .then((res) => res.json())
      .then((json) => {
        if (json?.success && Array.isArray(json.data)) {
          setAllBusStations(json.data as BusStationSummary[]);
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      });
    return () => controller.abort();
  }, [allBusStations.length, setAllBusStations]);

  // 지도 컨테이너 크기 변경(사이드바 토글 등) 시 레이아웃 재계산
  useEffect(() => {
    if (!map) return;
    
    const container = document.getElementById('map-wrapper');
    if (!container) return;
    
    const resizeObserver = new ResizeObserver(() => {
      map.relayout();
    });
    
    resizeObserver.observe(container);
    return () => resizeObserver.disconnect();
  }, [map]);

  // 선택된 정류장이나 관광지(및 도보 경로)가 변경될 때 지도 영역 맞춤
  useEffect(() => {
    if (!map) return;

    if (selectedStop && selectedTourism) {
      const bounds = new kakao.maps.LatLngBounds();
      bounds.extend(new kakao.maps.LatLng(selectedStop.lat, selectedStop.lng));
      bounds.extend(new kakao.maps.LatLng(selectedTourism.mapy, selectedTourism.mapx));
      if (walkRoute?.path) {
        walkRoute.path.forEach((pt) => {
          bounds.extend(new kakao.maps.LatLng(pt.lat, pt.lng));
        });
      }

      const isMobile = window.innerWidth < 768;
      const topSafe = isMobile ? 104 : 116;
      const bottomSheetReserve = isMobile
        ? Math.min(430, Math.round(window.innerHeight * 0.41))
        : 64;
      const sidePad = isMobile ? 48 : 84;

      map.setBounds(bounds, topSafe, sidePad, bottomSheetReserve, sidePad);
      return;
    }

    let targetLat = 0;
    let targetLng = 0;

    if (selectedTourism) {
      targetLat = selectedTourism.mapy;
      targetLng = selectedTourism.mapx;
    } else if (selectedStop) {
      targetLat = selectedStop.lat;
      targetLng = selectedStop.lng;
    } else {
      return;
    }

    // 하단 시트가 마운트된 직후 높이를 정확히 반영하도록 다음 프레임에 단 한 번의 setCenter로 정렬
    const timer = setTimeout(() => {
      centerInOpenArea(map, targetLat, targetLng, 4);
    }, 30);

    return () => clearTimeout(timer);

  }, [map, selectedStop, selectedTourism, walkRoute, centerInOpenArea]);



  const visibleStops = useMemo(() => {
    if (!selectedRouteDir) return busStops;
    return busStops.filter(stop => stop.dir === selectedRouteDir);
  }, [busStops, selectedRouteDir]);

  const visibleRouteStopIds = useMemo(
    () => new Set(visibleStops.map((s) => s.nodeId)),
    [visibleStops]
  );

  const activeTourism = useMemo(
    () => allTourism.filter((p) => activeCategories.includes(p.contentTypeId)),
    [allTourism, activeCategories]
  );

  const hasTourismWithinRadius = useCallback(
    (lat: number, lng: number, radiusMeters: number) => {
      const latDelta = radiusMeters / 111000;
      const lngDelta = radiusMeters / 88000;
      for (const place of activeTourism) {
        if (
          Math.abs(lat - place.mapy) <= latDelta &&
          Math.abs(lng - place.mapx) <= lngDelta &&
          getDistance(lat, lng, place.mapy, place.mapx) <= radiusMeters
        ) {
          return true;
        }
      }
      return false;
    },
    [activeTourism]
  );

  // 현재 지도 화면(viewport) 안에 들어오는 전체 버스 정류장 필터링 (광역 축소 시 숨김 + 모바일 성능 최적화)
  const viewportBackgroundStops = useMemo(() => {
    if (transportMode !== 'bus' || !mapViewport || allBusStations.length === 0) {
      return [];
    }
    // 지도를 크게 축소(level >= 7)하면 배경 정류장은 숨겨 지도 가독성과 성능을 유지
    if (mapViewport.level >= 7) {
      return [];
    }

    const latPad = (mapViewport.neLat - mapViewport.swLat) * 0.12;
    const lngPad = (mapViewport.neLng - mapViewport.swLng) * 0.12;
    const minLat = mapViewport.swLat - latPad;
    const maxLat = mapViewport.neLat + latPad;
    const minLng = mapViewport.swLng - lngPad;
    const maxLng = mapViewport.neLng + lngPad;

    const inBounds: BusStationSummary[] = [];
    for (const s of allBusStations) {
      if (visibleRouteStopIds.has(s.nodeId)) continue;
      if (selectedStop?.type === 'bus' && selectedStop.id === s.nodeId) continue;
      if (s.lat >= minLat && s.lat <= maxLat && s.lng >= minLng && s.lng <= maxLng) {
        inBounds.push(s);
      }
    }

    const maxMarkers = mapViewport.level <= 5 ? 350 : mapViewport.level === 6 ? 220 : 160;
    if (inBounds.length <= maxMarkers) {
      return inBounds;
    }

    // 축소된 지도에서는 관광지 연계 정류장을 우선 포함하고 나머지는 균등 샘플링
    const withTour: BusStationSummary[] = [];
    const withoutTour: BusStationSummary[] = [];
    for (const s of inBounds) {
      if (hasTourismWithinRadius(s.lat, s.lng, 300)) {
        withTour.push(s);
      } else {
        withoutTour.push(s);
      }
    }

    const result: BusStationSummary[] = [];
    if (withTour.length <= maxMarkers) {
      result.push(...withTour);
      const remaining = maxMarkers - result.length;
      if (remaining > 0 && withoutTour.length > 0) {
        const step = Math.max(1, Math.ceil(withoutTour.length / remaining));
        for (let i = 0; i < withoutTour.length && result.length < maxMarkers; i += step) {
          result.push(withoutTour[i]);
        }
      }
    } else {
      const step = Math.max(1, Math.ceil(withTour.length / maxMarkers));
      for (let i = 0; i < withTour.length && result.length < maxMarkers; i += step) {
        result.push(withTour[i]);
      }
    }
    return result;
  }, [transportMode, mapViewport, allBusStations, visibleRouteStopIds, selectedStop, hasTourismWithinRadius]);

  // 버스 노선 선택 시 전체 정류장이 상단 HUD/모바일 하단 시트에 가려지지 않도록 여백을 두고 bounds 설정
  useEffect(() => {
    if (!map || transportMode !== 'bus' || visibleStops.length === 0) return;
    const bounds = new kakao.maps.LatLngBounds();
    visibleStops.forEach(stop => bounds.extend(new kakao.maps.LatLng(stop.lat, stop.lng)));

    if (window.innerWidth < 768) {
      const sheetEl = document.getElementById('mobile-transport-sheet');
      const sheetHeight = sheetEl && sheetEl.offsetHeight > 0
        ? sheetEl.offsetHeight
        : Math.round(window.innerHeight * 0.40);
      const bottomPad = sheetHeight + 16;
      map.setBounds(bounds, 72, 24, bottomPad, 24);
    } else {
      map.setBounds(bounds, 80, 48, 40, 48);
    }
  }, [map, transportMode, visibleStops]);

  const filteredTourism = nearbyTourism.filter((p) =>
    activeCategories.includes(p.contentTypeId)
  );

  const stopsWithTourism = useMemo(() => {
    const set = new Set<string>();
    visibleStops.forEach((stop) => {
      if (hasTourismWithinRadius(stop.lat, stop.lng, 300)) {
        set.add(stop.nodeId);
      }
    });
    viewportBackgroundStops.forEach((stop) => {
      if (hasTourismWithinRadius(stop.lat, stop.lng, 300)) {
        set.add(stop.nodeId);
      }
    });
    subwayStations.forEach((station) => {
      if (hasTourismWithinRadius(station.lat, station.lng, 500)) {
        set.add(String(station.stationId));
      }
    });
    return set;
  }, [visibleStops, viewportBackgroundStops, subwayStations, hasTourismWithinRadius]);

  // 정류장/역과 관광지가 모두 선택되면 OpenRouteService 도보 경로 조회 (클라이언트 캐시)
  useEffect(() => {
    if (!selectedStop || !selectedTourism) {
      setWalkRoute(null);
      setIsWalkLoading(false);
      return;
    }

    const cacheKey = `${selectedStop.lat.toFixed(5)},${selectedStop.lng.toFixed(5)}->${selectedTourism.mapy.toFixed(5)},${selectedTourism.mapx.toFixed(5)}`;
    const cached = walkCacheRef.current[cacheKey];
    if (cached) {
      setWalkRoute(cached);
      setIsWalkLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsWalkLoading(true);
    setWalkRoute(null);

    const params = new URLSearchParams({
      sLat: String(selectedStop.lat),
      sLng: String(selectedStop.lng),
      eLat: String(selectedTourism.mapy),
      eLng: String(selectedTourism.mapx),
    });

    fetch(`/api/walk/route?${params.toString()}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((json) => {
        if (json.success && json.data) {
          walkCacheRef.current[cacheKey] = json.data;
          setWalkRoute(json.data);
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        console.error('[Walk Route Fetch Error]', err);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsWalkLoading(false);
        }
      });

    return () => controller.abort();
  }, [selectedStop, selectedTourism, setWalkRoute]);

  if (loading) return <CharacterLoader />;
  if (error) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-red-500">지도를 불러오는데 실패했습니다. 카카오 지도 API 키를 확인해주세요.</p>
      </div>
    );
  }

  const statusLabel = selectedStop && selectedTourism
    ? isWalkLoading
      ? `🚶 ${selectedStop.name} → ${selectedTourism.title} 도보 경로 탐색 중...`
      : walkRoute
        ? `🚶 ${selectedStop.name} → ${selectedTourism.title} · 약 ${Math.max(1, Math.round(walkRoute.duration / 60))}분 (${walkRoute.distance}m${walkRoute.isFallback ? ' · 직선' : ''})`
        : `${selectedStop.name} → ${selectedTourism.title}`
    : selectedStop
      ? `${selectedStop.name} · 주변 ${filteredTourism.length}곳`
      : selectedBusRoute
        ? `${selectedBusRoute.routeNo}번 노선 · 정류장을 선택하세요`
        : `${transportMode === 'bus' ? '버스 노선' : '지하철역'}을 선택해 주변 관광지를 찾아보세요`;

  return (
    <div id="map-wrapper" className="relative w-full h-full">
      {/* 상단 글래스모픽 상태 안내 HUD (폴리라인/마커와 겹치지 않는 상단 여백 영역에 고정) */}
      <div className="pointer-events-none absolute top-3 left-3 right-14 sm:right-auto sm:max-w-xl z-20">
        <div className="pointer-events-auto inline-flex max-w-full items-center gap-1.5 sm:gap-2 rounded-full border border-white/60 bg-white/90 px-3 sm:px-3.5 py-1.5 sm:py-2 text-xs font-medium text-slate-800 shadow-md backdrop-blur-md">
          <span
            className={`inline-block h-2 w-2 shrink-0 rounded-full ${
              selectedStop
                ? selectedStop.type === 'bus'
                  ? 'bg-[#1E3A8A]'
                  : 'bg-[#7C3AED]'
                : selectedBusRoute
                  ? 'bg-emerald-500'
                  : 'bg-sky-500'
            }`}
          />
          {selectedStop && selectedTourism && walkRoute && !isWalkLoading ? (() => {
            const eco = calculateWalkEcoStats(walkRoute.distance, selectedStop.type);
            return (
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="shrink-0 font-extrabold text-emerald-700 whitespace-nowrap">
                  🚶 {Math.max(1, Math.round(walkRoute.duration / 60))}분 ({walkRoute.distance}m{walkRoute.isFallback ? '·직선' : ''})
                </span>
                <span className="shrink-0 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-800 whitespace-nowrap">
                  🌱 CO₂ -{formatCo2Grams(eco.tripCo2SavedGrams)}
                </span>
                <span className="truncate text-slate-600 text-[11px] sm:text-xs">
                  {selectedStop.name} → {selectedTourism.title}
                </span>
              </div>
            );
          })() : (
            <span className="truncate">{statusLabel}</span>
          )}
          {selectedStop && selectedTourism && (
            <div className="flex items-center gap-1 shrink-0 ml-0.5">
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== 'undefined' && window.innerWidth >= 768) {
                    setSidebarOpen(true);
                  } else {
                    setMobileSheetOpen(true);
                  }
                }}
                className="rounded-full bg-slate-100 hover:bg-blue-100 text-slate-700 hover:text-blue-800 px-2 py-0.5 text-[10px] font-bold transition-colors whitespace-nowrap"
              >
                상세
              </button>
              <button
                type="button"
                aria-label="도보 경로 닫기"
                onClick={() => setSelectedTourism(null)}
                className="w-5 h-5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center text-[10px] font-bold transition-colors"
              >
                ✕
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 우측 상단 GPS 내 위치 버튼 */}
      <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-2">
        <button
          type="button"
          onClick={handleLocateMe}
          disabled={isLocating}
          title="내 위치로 이동 (위치 정보는 저장·전송되지 않습니다)"
          aria-label="내 위치로 이동 (위치 정보는 저장·전송되지 않습니다)"
          className={`flex h-10 w-10 items-center justify-center rounded-full border shadow-md backdrop-blur-md transition active:scale-95 disabled:opacity-70 ${
            isFollowingUser && userLocation
              ? 'border-emerald-300 bg-emerald-50/95 text-emerald-700 hover:bg-emerald-100'
              : 'border-white/60 bg-white/90 text-slate-700 hover:bg-white hover:text-[#1E3A8A]'
          }`}
        >
          {isLocating ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#1E3A8A] border-t-transparent" />
          ) : (
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v3m0 12v3m9-9h-3M6 12H3m15.364 0A6.364 6.364 0 115.636 12a6.364 6.364 0 0112.728 0z" />
              <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
            </svg>
          )}
        </button>

        {locationError && (
          <div className="flex max-w-[230px] items-start gap-2 rounded-xl border border-rose-200 bg-white/95 px-3 py-2 text-[11px] text-rose-700 shadow-lg backdrop-blur-md">
            <span className="leading-snug">{locationError}</span>
            <button
              type="button"
              onClick={() => setLocationError(null)}
              aria-label="위치 오류 알림 닫기"
              className="shrink-0 text-rose-400 hover:text-rose-600"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      <Map
        center={{ lat: GWANGJU_CENTER.lat, lng: GWANGJU_CENTER.lng }}
      style={{ width: '100%', height: '100%' }}
      level={5}
      onCreate={handleMapCreate}
      onIdle={syncMapViewport}
      onZoomChanged={syncMapViewport}
      onDragStart={handleMapDragStart}
      onClick={() => {
        // 사용자가 명시적으로 X버튼이나 닫기 버튼을 눌러야만 닫히도록 변경됨
        // (지도 바깥쪽 클릭 시 닫히지 않음)
      }}
    >
      {/* 현재 위치 GPS 오버레이 (저장/서버 전송 없이 메모리에서만 실시간 표시) */}
      {userLocation && (
        <CustomOverlayMap position={userLocation} zIndex={15}>
          <div className="pointer-events-none relative flex flex-col items-center">
            <div className="relative flex items-center justify-center">
              <div className="absolute h-7 w-7 animate-ping rounded-full bg-emerald-400/60" />
              <div className="relative h-4 w-4 rounded-full border-2 border-white bg-emerald-500 shadow-md" />
            </div>
            <span className="mt-1 rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-semibold text-white shadow whitespace-nowrap">
              내 위치
            </span>
          </div>
        </CustomOverlayMap>
      )}
      {/* 전체 버스 정류장 마커 (노선 미선택 시 컬러, 노선 선택 시 미포함 정류장은 회색 처리) */}
      {transportMode === 'bus' && viewportBackgroundStops.map((station) => (
        <BusStopMarker
          key={`bg-${station.nodeId}`}
          stop={{
            nodeId: station.nodeId,
            nodeName: station.nodeName,
            arsId: station.arsId,
            lat: station.lat,
            lng: station.lng,
            nodeOrder: 0,
          }}
          isSelected={false}
          isMuted={Boolean(selectedBusRoute)}
          hasTourism={stopsWithTourism.has(station.nodeId)}
          mapLevel={mapViewport?.level ?? 5}
          zIndex={1}
          onSelect={() => onStopSelect({
            type: 'bus',
            id: station.nodeId,
            name: station.nodeName,
            arsId: station.arsId,
            lat: station.lat,
            lng: station.lng,
          })}
        />
      ))}

      {/* 선택된 버스 노선의 경유 정류장 마커 (항상 컬러 강조) */}
      {transportMode === 'bus' && visibleStops.map((stop) => (
        <BusStopMarker
          key={stop.nodeId}
          stop={stop}
          isSelected={selectedStop?.id === stop.nodeId}
          isMuted={false}
          hasTourism={stopsWithTourism.has(stop.nodeId)}
          mapLevel={mapViewport?.level ?? 5}
          zIndex={5}
          onSelect={() => onStopSelect({
            type: 'bus',
            id: stop.nodeId,
            name: stop.nodeName,
            arsId: stop.arsId,
            lat: stop.lat,
            lng: stop.lng,
          })}
        />
      ))}

      {/* 직접 선택(또는 검색)된 정류장이 현재 노선 목록에 없을 때도 최상단 컬러 마커로 표시 */}
      {transportMode === 'bus' &&
        selectedStop?.type === 'bus' &&
        !visibleRouteStopIds.has(selectedStop.id) && (
          <BusStopMarker
            key={`searched-${selectedStop.id}`}
            stop={{
              nodeId: selectedStop.id,
              nodeName: selectedStop.name,
              arsId: selectedStop.arsId,
              lat: selectedStop.lat,
              lng: selectedStop.lng,
              nodeOrder: 0,
            }}
            isSelected={true}
            isMuted={false}
            hasTourism={filteredTourism.length > 0}
            mapLevel={mapViewport?.level ?? 5}
            zIndex={10}
            onSelect={() => onStopSelect(selectedStop)}
          />
        )}

      {/* 지하철역 마커 */}
      {transportMode === 'subway' && subwayStations.map((station) => (
        <SubwayStationMarker
          key={station.stationId}
          station={station}
          isSelected={selectedStop?.id === String(station.stationId)}
          hasTourism={stopsWithTourism.has(String(station.stationId))}
          mapLevel={mapViewport?.level ?? 5}
          onSelect={() => onStopSelect({
            type: 'subway',
            id: String(station.stationId),
            name: station.stationName,
            lat: station.lat,
            lng: station.lng,
          })}
        />
      ))}

      {/* 관광지 마커 (필터된 관광지 + 선택된 연관 관광지) */}
      {[
        ...filteredTourism,
        ...(selectedTourism && !filteredTourism.find(p => p.contentId === selectedTourism.contentId) ? [selectedTourism] : [])
      ].map((place) => (
        <TourismMarker
          key={place.contentId}
          place={place}
          isSelected={selectedTourism?.contentId === place.contentId}
          mapLevel={mapViewport?.level ?? 5}
          onSelect={() => setSelectedTourism(place)}
        />
      ))}

      {/* 정류장/역 → 선택된 관광지 도보 이동 폴리라인 (도보 거리/시간은 상단 HUD와 카드에 표시) */}
      {selectedStop && selectedTourism && walkRoute && walkRoute.path.length >= 2 && (
        <>
          <Polyline
            path={walkRoute.path}
            strokeWeight={9}
            strokeColor="#FFFFFF"
            strokeOpacity={0.95}
            strokeStyle="solid"
            zIndex={11}
          />
          <Polyline
            path={walkRoute.path}
            strokeWeight={5}
            strokeColor={walkRoute.isFallback ? '#10B981' : '#059669'}
            strokeOpacity={0.95}
            strokeStyle={walkRoute.isFallback ? 'shortdash' : 'solid'}
            endArrow={true}
            zIndex={12}
          />
        </>
      )}

      {/* 선택된 정류장 강조 오버레이 */}
      {selectedStop && (
        <CustomOverlayMap
          position={{ lat: selectedStop.lat, lng: selectedStop.lng }}
          zIndex={10}
        >
          <div className="relative flex items-center justify-center">
            <div
              className="absolute rounded-full animate-ping opacity-60"
              style={{
                width: 30,
                height: 30,
                backgroundColor: selectedStop.type === 'bus' ? '#1E3A8A' : '#7C3AED',
              }}
            />
            <div
              className="relative rounded-full border-2 border-white"
              style={{
                width: 16,
                height: 16,
                backgroundColor: selectedStop.type === 'bus' ? '#1E3A8A' : '#7C3AED',
              }}
            />
          </div>
        </CustomOverlayMap>
      )}

      </Map>
    </div>
  );
}
