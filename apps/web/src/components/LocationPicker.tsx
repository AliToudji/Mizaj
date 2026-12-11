import { Crosshair, Loader2, MapPin } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { mapPinIcon } from './mapPin';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

interface LocationPickerProps {
  value: Coordinates | null;
  onChange: (value: Coordinates) => void;
  onClear?: () => void;
  city?: string | null;
}

const DEFAULT_CENTER: Coordinates = { latitude: 27.8743, longitude: -0.2889 };
const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

function ClickToPick({ onPick }: { onPick: (value: Coordinates) => void }) {
  useMapEvents({
    click(event) {
      onPick({
        latitude: Number(event.latlng.lat.toFixed(6)),
        longitude: Number(event.latlng.lng.toFixed(6)),
      });
    },
  });
  return null;
}

function Recenter({ value }: { value: Coordinates | null }) {
  const map = useMap();
  useEffect(() => {
    if (value) map.setView([value.latitude, value.longitude], Math.max(map.getZoom(), 15));
  }, [map, value?.latitude, value?.longitude]);
  return null;
}

export function LocationPicker({ value, onChange, onClear, city }: LocationPickerProps) {
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const center = value ?? DEFAULT_CENTER;

  const locate = () => {
    if (!navigator.geolocation) {
      setError('الجهاز لا يدعم تحديد الموقع. اضغط على الخريطة لتحديد المكان.');
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        onChange({
          latitude: Number(position.coords.latitude.toFixed(6)),
          longitude: Number(position.coords.longitude.toFixed(6)),
        });
      },
      () => {
        setLocating(false);
        setError('تعذّر الوصول إلى موقعك. اضغط على الخريطة لتحديد المكان يدويًا.');
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 30_000 },
    );
  };

  return (
    <div className="location-picker">
      <div className="location-picker-head">
        <div>
          <strong>موقع النشاط على الخريطة</strong>
          <p>اضغط على الخريطة أو حرّك الدبوس. هذا يساعد الناس على الوصول إليك.</p>
        </div>
        <button type="button" className="btn btn-soft btn-sm" onClick={locate} disabled={locating}>
          {locating ? <Loader2 size={15} className="spin" /> : <Crosshair size={15} />}
          موقعي
        </button>
      </div>

      <div className="location-picker-map">
        <MapContainer
          center={[center.latitude, center.longitude]}
          zoom={value ? 16 : 12}
          scrollWheelZoom={false}
          zoomControl
        >
          <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} detectRetina />
          <ClickToPick onPick={onChange} />
          <Recenter value={value} />
          {value && (
            <Marker
              position={[value.latitude, value.longitude]}
              icon={mapPinIcon()}
              draggable
              eventHandlers={{
                dragend(event) {
                  const position = event.target.getLatLng();
                  onChange({
                    latitude: Number(position.lat.toFixed(6)),
                    longitude: Number(position.lng.toFixed(6)),
                  });
                },
              }}
            />
          )}
        </MapContainer>
        {!value && (
          <div className="location-picker-hint">
            <MapPin size={15} />
            {city ? `اضغط لتحديد الموقع داخل ${city}` : 'اضغط لتحديد الموقع'}
          </div>
        )}
      </div>

      <div className="location-picker-foot">
        {value ? (
          <span className="coordinate-chip">
            <MapPin size={14} />
            {value.latitude.toFixed(5)}, {value.longitude.toFixed(5)}
          </span>
        ) : (
          <span className="muted">لم يتم تحديد الموقع بعد (اختياري)</span>
        )}
        {value && onClear && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClear}
          >
            إزالة الموقع
          </button>
        )}
      </div>
      {error && <p className="form-hint form-hint-error">{error}</p>}
    </div>
  );
}
