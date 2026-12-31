import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Kaartbeeld van OpenStreetMap: geen sleutel nodig, wel internet en bronvermelding.
// Een andere tegelserver stel je in met VITE_MAP_TILES (en eventueel VITE_MAP_ATTRIBUTION) in client/.env.
const TILES = import.meta.env.VITE_MAP_TILES || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = import.meta.env.VITE_MAP_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

export type Point = { lat: number; lng: number };
export const areas: Record<string, { name: string; bounds: [[number, number], [number, number]] }> = {
  nl: { name: 'Nederland', bounds: [[50.7, 3.3], [53.6, 7.2]] },
  europa: { name: 'Europa', bounds: [[36, -11], [66, 30]] },
  wereld: { name: 'Wereldwijd', bounds: [[-50, -140], [70, 160]] },
};
export const kmLabel = (km: number) => km < 1 ? Math.round(km * 1000) + ' m' : km.toLocaleString('nl-NL', { maximumFractionDigits: km < 100 ? 1 : 0 }) + ' km';

export function createMap(element: HTMLElement, area: string, interactive: boolean) {
  const map = L.map(element, {
    zoomControl: false, worldCopyJump: true, zoomSnap: 0.25,
    dragging: interactive, touchZoom: interactive, scrollWheelZoom: interactive, doubleClickZoom: interactive, boxZoom: interactive, keyboard: interactive,
    // Het grote scherm staat in een geschaald vlak zonder animaties.
    zoomAnimation: interactive, fadeAnimation: interactive, markerZoomAnimation: interactive,
  });
  L.tileLayer(TILES, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(map);
  map.attributionControl.setPrefix(false);
  map.fitBounds((areas[area] || areas.europa).bounds, { animate: false });
  return map;
}

// Namen komen van deelnemers: alleen als tekst in de kaart zetten, nooit als HTML.
export function marker(point: Point, kind: 'mine' | 'truth' | 'guess', label = '', draggable = false) {
  const element = document.createElement('div');
  element.className = 'trip-pin ' + kind;
  if (label) {
    const tag = document.createElement('span');
    tag.textContent = label;
    element.appendChild(tag);
  }
  return L.marker([point.lat, point.lng], { draggable, keyboard: draggable, icon: L.divIcon({ html: element, className: 'trip-icon', iconSize: [26, 26], iconAnchor: [13, 26] }), zIndexOffset: kind === 'truth' ? 1000 : 0 });
}

export const line = (from: Point, to: Point, color = '#c7360a') => L.polyline([[from.lat, from.lng], [to.lat, to.lng]], { color, weight: 3, dashArray: '2 8', interactive: false });
export { L };
