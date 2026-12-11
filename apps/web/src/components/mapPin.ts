import { divIcon } from 'leaflet';
import type { DivIcon } from 'leaflet';

let cached: DivIcon | null = null;

/** A CSS-only pin so Leaflet never has to resolve image assets in the Mini App. */
export function mapPinIcon(): DivIcon {
  if (cached) return cached;
  cached = divIcon({
    className: 'mizaj-map-pin',
    html: '<span class="mizaj-map-pin-body"><span class="mizaj-map-pin-dot"></span></span>',
    iconSize: [36, 44],
    iconAnchor: [18, 42],
    popupAnchor: [0, -38],
  });
  return cached;
}
