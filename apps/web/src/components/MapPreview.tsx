import { ExternalLink, Navigation } from 'lucide-react';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { openExternalLink } from '../lib/telegram';
import { mapPinIcon } from './mapPin';

interface MapPreviewProps {
  name: string;
  latitude: number;
  longitude: number;
  address?: string | null;
}

const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export function MapPreview({ name, latitude, longitude, address }: MapPreviewProps) {
  const googleDirections = `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
  const osmLink = `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`;

  return (
    <div className="business-map">
      <div className="business-map-canvas">
        <MapContainer
          center={[latitude, longitude]}
          zoom={16}
          scrollWheelZoom={false}
          zoomControl={false}
          attributionControl
        >
          <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} detectRetina />
          <Marker position={[latitude, longitude]} icon={mapPinIcon()}>
            <Popup>
              <strong>{name}</strong>
              {address && <span>{address}</span>}
            </Popup>
          </Marker>
        </MapContainer>
      </div>
      <div className="business-map-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => openExternalLink(googleDirections)}
        >
          <Navigation size={17} />
          الاتجاهات
        </button>
        <button
          type="button"
          className="btn btn-soft"
          onClick={() => openExternalLink(osmLink)}
        >
          <ExternalLink size={16} />
          عرض أكبر
        </button>
      </div>
    </div>
  );
}
