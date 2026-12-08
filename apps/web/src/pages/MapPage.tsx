import { divIcon } from 'leaflet';
import type { DivIcon, Map as LeafletMap, Marker as LeafletMarker } from 'leaflet';
import { Crosshair, Loader2, MapPin, Minus, Plus, RefreshCw, Search, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { Link, useSearchParams } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import { Chips } from '../components/Chips';
import { EmptyState } from '../components/EmptyState';
import { RatingStars } from '../components/RatingStars';
import { useToast } from '../context/ToastContext';
import { KIND_META } from '../lib/categories';
import { categoryEmoji, formatNumber, kindLabel, pluralReviews } from '../lib/format';
import {
  useBusiness,
  useDebouncedValue,
  useGeoClusters,
  useGeoPoints,
  useMeta,
} from '../lib/queries';
import { haptic } from '../lib/telegram';
import type { BusinessKind, GeoCluster, GeoPoint } from '../types';

/** Adrar, Algeria — the default frame of the map. */
const DEFAULT_CENTER: [number, number] = [27.8743, -0.2939];
const DEFAULT_ZOOM = 13;
/** Below this zoom the API returns grid clusters, at or above it individual points. */
const POINTS_ZOOM = 14;
const MIN_ZOOM = 3;
const MAX_ZOOM = 19;
const MOVE_DEBOUNCE_MS = 250;
const POINTS_LIMIT = 250;
/** Zoom used when a deep link (or geolocation) targets a single business. */
const FOCUS_ZOOM = 16;
const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

interface ViewBox {
  south: number;
  west: number;
  north: number;
  east: number;
  zoom: number;
}

interface UserLocation {
  latitude: number;
  longitude: number;
}

interface ClusterMarker {
  key: string;
  cluster: GeoCluster;
  icon: DivIcon;
}

interface PointMarker {
  key: string;
  point: GeoPoint;
  icon: DivIcon;
}

/** `minLng,minLat,maxLng,maxLat`, or `null` for a degenerate/invalid viewport. */
function formatBbox(view: ViewBox): string | null {
  const { south, west, north, east } = view;
  if (![south, west, north, east].every((value) => Number.isFinite(value))) return null;
  if (north <= south || east <= west) return null;
  if (north - south < 1e-6 || east - west < 1e-6) return null;
  if (Math.abs(north) > 85 || Math.abs(south) > 85) return null;
  if (Math.abs(east) > 180 || Math.abs(west) > 180) return null;
  return [west, south, east, north].map((value) => value.toFixed(6)).join(',');
}

function clampZoom(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_ZOOM;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value)));
}

function clusterIcon(count: number): DivIcon {
  const size = Math.round(Math.min(56, 26 + Math.sqrt(count) * 5));
  return divIcon({
    className: 'map-cluster-icon',
    html: `<span>${formatNumber(count)}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function pinIcon(point: GeoPoint): DivIcon {
  return divIcon({
    className: 'map-pin-icon',
    html: `<span>${categoryEmoji(point.category, point.kind)}</span>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
  });
}

const FOCUS_ICON = divIcon({
  className: 'map-pin-icon map-pin-focus',
  html: '<span>★</span>',
  iconSize: [38, 38],
  iconAnchor: [19, 19],
  popupAnchor: [0, -19],
});

const USER_ICON = divIcon({
  className: 'map-user-icon',
  html: '<span class="map-user-dot"></span>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

/** `count === 1` clusters carry the business fields and must render as a normal pin. */
function clusterToPoint(cluster: GeoCluster): GeoPoint | null {
  if (cluster.count !== 1 || !cluster.id || !cluster.slug) return null;
  return {
    id: cluster.id,
    name: cluster.name ?? 'مكان',
    slug: cluster.slug,
    kind: cluster.kind ?? 'place',
    category: '',
    city: null,
    latitude: cluster.latitude,
    longitude: cluster.longitude,
    rating: cluster.rating ?? 0,
    reviewCount: cluster.reviewCount ?? 0,
    coverImageUrl: cluster.coverImageUrl ?? null,
  };
}

/** Reports the settled viewport (debounced) after pan/zoom. */
function MapSettle({ delay, onSettle }: { delay: number; onSettle: (view: ViewBox) => void }) {
  const map = useMap();
  const timer = useRef<number | null>(null);
  const callback = useRef(onSettle);
  callback.current = onSettle;

  useEffect(() => {
    const read = () => {
      const bounds = map.getBounds();
      const zoom = map.getZoom();
      if (!Number.isFinite(zoom)) return;
      callback.current({
        south: bounds.getSouth(),
        west: bounds.getWest(),
        north: bounds.getNorth(),
        east: bounds.getEast(),
        zoom: Math.round(zoom),
      });
    };
    const schedule = () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(read, delay);
    };

    read();
    map.on('moveend', schedule);
    map.on('zoomend', schedule);
    return () => {
      map.off('moveend', schedule);
      map.off('zoomend', schedule);
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, [map, delay]);

  return null;
}

/**
 * React 19's StrictMode detaches and re-attaches refs and tears the Leaflet map down
 * in between, while `<MapContainer>` only creates its instance once per component.
 * Bumping a key re-creates the map only when that (development-only) cycle destroyed
 * it; in production the cleanup never runs before a real unmount.
 */
function useStrictModeMapKey(): number {
  const [key, setKey] = useState(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      void Promise.resolve().then(() => {
        if (mounted.current) setKey((value) => value + 1);
      });
    };
  }, []);

  return key;
}

/** Keeps Leaflet's canvas in sync with the shell (Telegram header/nav, rotation, resizes). */
function MapLifecycle() {
  const map = useMap();

  useEffect(() => {
    const invalidate = () => map.invalidateSize();
    invalidate();
    const frame = window.requestAnimationFrame(invalidate);
    const timer = window.setTimeout(invalidate, 320);
    window.addEventListener('orientationchange', invalidate);
    window.addEventListener('resize', invalidate);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(invalidate);
      observer.observe(map.getContainer());
    }

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener('orientationchange', invalidate);
      window.removeEventListener('resize', invalidate);
      observer?.disconnect();
    };
  }, [map]);

  return null;
}

/** Centres the map on the deep-linked business from inside the map tree. */
function FocusFlyTo({ target }: { target: GeoPoint | null }) {
  const map = useMap();

  useEffect(() => {
    if (!target) return;
    const position: [number, number] = [target.latitude, target.longitude];
    map.flyTo(position, FOCUS_ZOOM, { duration: 0.7 });
    // Guarantee the landing even when the fly animation is interrupted or throttled.
    const timer = window.setTimeout(() => {
      if (map.getZoom() < FOCUS_ZOOM) map.setView(position, FOCUS_ZOOM, { animate: false });
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [map, target]);

  return null;
}

function PointPopup({ point }: { point: GeoPoint }) {
  const meta = [point.category, point.city].filter(Boolean).join(' · ');

  return (
    <div className="map-popup">
      <strong className="map-popup-title">{point.name}</strong>
      <span className="map-popup-meta">{meta || kindLabel(point.kind)}</span>
      <div className="map-popup-rating">
        <RatingStars value={point.rating} size={13} />
        <span>{point.rating > 0 ? point.rating.toFixed(1) : 'جديد'}</span>
        <span className="map-popup-reviews">({pluralReviews(point.reviewCount)})</span>
      </div>
      <Link to={`/business/${point.slug}`} className="btn btn-primary map-popup-link">
        افتح الصفحة
      </Link>
    </div>
  );
}

export function MapPage() {
  const [searchParams] = useSearchParams();
  const focusSlug = searchParams.get('focus')?.trim() || undefined;
  const { toast } = useToast();

  const mapRef = useRef<LeafletMap | null>(null);
  const mapKey = useStrictModeMapKey();
  const [view, setView] = useState<ViewBox | null>(null);
  const [kind, setKind] = useState<'all' | BusinessKind>('all');
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 400);
  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const [locating, setLocating] = useState(false);
  const [focusedPoint, setFocusedPoint] = useState<GeoPoint | null>(null);
  const focusHandled = useRef<string | null>(null);

  const bbox = useMemo(() => (view ? formatBbox(view) : null), [view]);
  const zoom = view ? clampZoom(view.zoom) : DEFAULT_ZOOM;
  const mode: 'points' | 'clusters' = zoom >= POINTS_ZOOM ? 'points' : 'clusters';
  const term = debouncedQuery.trim();

  const pointParams = useMemo(
    () => ({
      bbox: bbox ?? '',
      kind: kind === 'all' ? undefined : kind,
      category: category === 'all' ? undefined : category,
      q: term || undefined,
      limit: POINTS_LIMIT,
    }),
    [bbox, kind, category, term],
  );

  const clusterParams = useMemo(
    () => ({
      bbox: bbox ?? '',
      zoom,
      kind: kind === 'all' ? undefined : kind,
      category: category === 'all' ? undefined : category,
      q: term || undefined,
    }),
    [bbox, zoom, kind, category, term],
  );

  const pointsQuery = useGeoPoints(pointParams, mode === 'points' && Boolean(bbox));
  const clustersQuery = useGeoClusters(clusterParams, mode === 'clusters' && Boolean(bbox));

  const activeQuery = mode === 'points' ? pointsQuery : clustersQuery;
  const isLoading = activeQuery.isLoading;
  const isFetching = activeQuery.isFetching;
  const isError = activeQuery.isError;
  const total = (mode === 'points' ? pointsQuery.data?.total : clustersQuery.data?.total) ?? 0;
  const errorMessage =
    activeQuery.error instanceof Error
      ? activeQuery.error.message
      : 'تعذّر تحميل الأماكن على الخريطة.';

  const { data: meta } = useMeta();
  const { data: focusData, isError: focusFailed } = useBusiness(focusSlug);

  // The map lives inside the shell: lock the document scroll so only the map pans.
  useEffect(() => {
    const { body } = document;
    const previous = body.style.overflow;
    body.style.overflow = 'hidden';
    return () => {
      body.style.overflow = previous;
    };
  }, []);

  const handleSettle = useCallback((next: ViewBox) => {
    setView(next);
  }, []);

  // Deep link: `/map?focus=<slug>` centres on the business and opens its popup.
  useEffect(() => {
    const business = focusData?.business;
    if (!focusSlug || !business || focusHandled.current === focusSlug) return;
    const { latitude, longitude } = business;
    if (
      typeof latitude !== 'number' ||
      typeof longitude !== 'number' ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      focusHandled.current = focusSlug;
      toast('تعذّر تحديد موقع هذا النشاط على الخريطة.', 'info');
      return;
    }

    focusHandled.current = focusSlug;
    setFocusedPoint({
      id: business.id,
      name: business.name,
      slug: business.slug,
      kind: business.kind,
      category: business.category,
      city: business.city,
      latitude,
      longitude,
      rating: business.rating,
      reviewCount: business.reviewCount,
      coverImageUrl: business.coverImageUrl ?? null,
    });
  }, [focusSlug, focusData, toast]);

  // A broken deep link must never break the map itself.
  useEffect(() => {
    if (!focusSlug || !focusFailed || focusHandled.current === focusSlug) return;
    focusHandled.current = focusSlug;
    toast('لم نجد النشاط المطلوب، إليك الخريطة.', 'info');
  }, [focusSlug, focusFailed, toast]);

  const kindOptions = useMemo(
    () => [
      { value: 'all', label: 'الكل' },
      ...(Object.keys(KIND_META) as BusinessKind[]).map((value) => ({
        value,
        label: KIND_META[value].label,
      })),
    ],
    [],
  );

  const categoryOptions = useMemo(() => {
    const list = [...(meta?.categories ?? [])].sort((a, b) => b.count - a.count).slice(0, 6);
    return [
      { value: 'all', label: 'كل التصنيفات' },
      ...list.map((item) => ({
        value: item.category,
        label: item.category,
        count: item.count,
      })),
    ];
  }, [meta]);

  const changeKind = useCallback((value: string) => {
    setKind(value as 'all' | BusinessKind);
    setCategory('all');
  }, []);

  const { clusterMarkers, singlePoints } = useMemo(() => {
    const items = mode === 'clusters' ? clustersQuery.data?.items ?? [] : [];
    const clusters: ClusterMarker[] = [];
    const singles: GeoPoint[] = [];

    items.forEach((item, index) => {
      const key = `cluster:${index}:${item.latitude.toFixed(5)}:${item.longitude.toFixed(5)}`;
      const point = item.count === 1 ? clusterToPoint(item) : null;
      if (point) singles.push(point);
      else clusters.push({ key, cluster: item, icon: clusterIcon(item.count) });
    });

    return { clusterMarkers: clusters, singlePoints: singles };
  }, [mode, clustersQuery.data]);

  const pointMarkers = useMemo(() => {
    const base = mode === 'points' ? pointsQuery.data?.items ?? [] : singlePoints;
    const markers: PointMarker[] = [];
    const seen = new Set<string>();

    for (const point of base) {
      if (focusedPoint && point.id === focusedPoint.id) continue;
      if (seen.has(point.id)) continue;
      seen.add(point.id);
      markers.push({ key: `point:${point.id}`, point, icon: pinIcon(point) });
    }

    return markers;
  }, [mode, pointsQuery.data, singlePoints, focusedPoint]);

  const openCluster = useCallback((cluster: GeoCluster) => {
    const map = mapRef.current;
    if (!map) return;
    const target = Math.max(POINTS_ZOOM, Math.min(MAX_ZOOM, clampZoom(map.getZoom()) + 2));
    map.flyTo([cluster.latitude, cluster.longitude], target, { duration: 0.6 });
  }, []);

  const locate = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      toast('جهازك لا يدعم تحديد الموقع.', 'error');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const next = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        setLocating(false);
        setUserLocation(next);
        mapRef.current?.flyTo([next.latitude, next.longitude], 16, { duration: 0.9 });
        haptic('light');
      },
      (error) => {
        setLocating(false);
        toast(
          error.code === error.PERMISSION_DENIED
            ? 'لم نتمكن من الوصول إلى موقعك. اسمح بالوصول من إعدادات تلغرام.'
            : 'تعذّر تحديد موقعك الآن. حاول مجددًا.',
          'error',
        );
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  }, [toast]);

  const showEmpty = Boolean(bbox) && !isLoading && !isError && total === 0;

  return (
    <section className="map-page" aria-label="خريطة الأماكن">
      <MapContainer
        key={mapKey}
        ref={mapRef}
        className="map-canvas"
        center={DEFAULT_CENTER}
        zoom={DEFAULT_ZOOM}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        zoomControl={false}
        scrollWheelZoom
      >
        <TileLayer
          url={TILE_URL}
          attribution={TILE_ATTRIBUTION}
          maxZoom={MAX_ZOOM}
          detectRetina
        />
        <MapLifecycle />
        <MapSettle delay={MOVE_DEBOUNCE_MS} onSettle={handleSettle} />
        <FocusFlyTo target={focusedPoint} />

        {clusterMarkers.map(({ key, cluster, icon }) => (
          <Marker
            key={key}
            position={[cluster.latitude, cluster.longitude]}
            icon={icon}
            eventHandlers={{ click: () => openCluster(cluster) }}
          />
        ))}

        {pointMarkers.map(({ key, point, icon }) => (
          <Marker
            key={key}
            position={[point.latitude, point.longitude]}
            icon={icon}
            title={point.name}
            alt={point.name}
          >
            <Popup maxWidth={240} minWidth={190}>
              <PointPopup point={point} />
            </Popup>
          </Marker>
        ))}

        {focusedPoint && (
          <Marker
            key={`focus:${focusedPoint.id}`}
            position={[focusedPoint.latitude, focusedPoint.longitude]}
            icon={FOCUS_ICON}
            zIndexOffset={900}
            eventHandlers={{
              add: (event) => {
                (event.target as LeafletMarker).openPopup();
              },
            }}
          >
            <Popup maxWidth={240} minWidth={190}>
              <PointPopup point={focusedPoint} />
            </Popup>
          </Marker>
        )}

        {userLocation && (
          <Marker
            position={[userLocation.latitude, userLocation.longitude]}
            icon={USER_ICON}
            interactive={false}
          />
        )}
      </MapContainer>

      <div className="map-overlay-top">
        <div className="map-search">
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="ابحث عن متجر أو مكان..."
            aria-label="ابحث على الخريطة"
            enterKeyHint="search"
          />
          {query && (
            <button
              type="button"
              className="map-search-clear"
              onClick={() => setQuery('')}
              aria-label="مسح البحث"
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>
        <Chips options={kindOptions} value={kind} onChange={changeKind} label="تصفية حسب النوع" />
        {categoryOptions.length > 1 && (
          <Chips
            options={categoryOptions}
            value={category}
            onChange={setCategory}
            label="تصفية حسب التصنيف"
          />
        )}
      </div>

      {(isLoading || !bbox) && (
        <div className="map-status" role="status">
          <Loader2 size={16} className="spin" aria-hidden="true" />
          <span>جارٍ تحميل الأماكن...</span>
        </div>
      )}

      {showEmpty && (
        <div className="map-empty">
          <EmptyState
            icon={MapPin}
            title="لا توجد أماكن في هذه المنطقة"
            text="حرّك الخريطة أو غيّر البحث والتصفية للعثور على نتائج."
          />
        </div>
      )}

      {isError && (
        <div className="map-error">
          <div className="inline-error">
            <p>{errorMessage}</p>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void activeQuery.refetch()}
            >
              <RefreshCw size={15} aria-hidden="true" />
              إعادة المحاولة
            </button>
          </div>
        </div>
      )}

      <div className="map-hud">
        <div className="map-counter" role="status" aria-live="polite">
          {isFetching && !isLoading ? (
            <Loader2 size={13} className="spin" aria-hidden="true" />
          ) : (
            <MapPin size={13} aria-hidden="true" />
          )}
          <span>{`\u200F${formatNumber(total)} نتيجة`}</span>
        </div>

        <div className="map-controls">
          <button
            type="button"
            className="map-control map-locate"
            onClick={locate}
            disabled={locating}
            aria-label="موقعي"
          >
            {locating ? (
              <Loader2 size={17} className="spin" aria-hidden="true" />
            ) : (
              <Crosshair size={17} aria-hidden="true" />
            )}
            <span>موقعي</span>
          </button>
          <div className="map-zoom">
            <button
              type="button"
              className="map-control"
              onClick={() => mapRef.current?.zoomIn()}
              aria-label="تكبير الخريطة"
            >
              <Plus size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="map-control"
              onClick={() => mapRef.current?.zoomOut()}
              aria-label="تصغير الخريطة"
            >
              <Minus size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
