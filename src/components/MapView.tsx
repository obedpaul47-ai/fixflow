import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { icon } from '@fortawesome/fontawesome-svg-core';
import { faLocationDot } from '@fortawesome/free-solid-svg-icons';
import type { Issue } from '../types/issue';

const pinIcon = (cls: string, html: string) =>
  L.divIcon({ className: `pin ${cls}`, html, iconSize: [32, 32] });

export function MapView({
  issues,
  onSelect,
  onPick,
  picked,
  centerOnUserTrigger = 0,
}: {
  issues: Issue[];
  onSelect?: (i: Issue) => void;
  onPick?: (lat: number, lng: number) => void;
  picked?: [number, number] | null;
  centerOnUserTrigger?: number;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const satelliteLayer = useRef<L.TileLayer | null>(null);
  const streetLayer = useRef<L.TileLayer | null>(null);
  const layer = useRef(L.layerGroup());
  const pin = useRef<L.Marker | null>(null);
  const userMarker = useRef<L.CircleMarker | null>(null);
  const userAccuracy = useRef<L.Circle | null>(null);
  const lastCoords = useRef<[number, number] | null>(null);
  const hasInitialPan = useRef(false);
  const onPickRef = useRef(onPick);
  const onSelectRef = useRef(onSelect);

  const [mapStyle, setMapStyle] = useState<'satellite' | 'street'>('satellite');

  useEffect(() => {
    onPickRef.current = onPick;
    onSelectRef.current = onSelect;
  }, [onPick, onSelect]);

  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current).setView([9.0765, 7.3986], 13);
    map.current = m;

    const sat = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics',
        maxZoom: 19,
      }
    );

    const street = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    });

    satelliteLayer.current = sat;
    streetLayer.current = street;

    // Default to Satellite imagery
    sat.addTo(m);
    layer.current.addTo(m);

    if (onPickRef.current) {
      m.on('click', (e) => onPickRef.current?.(e.latlng.lat, e.latlng.lng));
    }

    let watchId: number | undefined;
    if (navigator.geolocation) {
      watchId = navigator.geolocation.watchPosition(
        (p) => {
          if (!map.current) return;
          const coords: [number, number] = [p.coords.latitude, p.coords.longitude];
          const accuracy = Math.max(15, p.coords.accuracy || 30);
          lastCoords.current = coords;

          if (!userMarker.current) {
            userMarker.current = L.circleMarker(coords, {
              radius: 8,
              fillColor: '#2f80ff',
              color: '#ffffff',
              weight: 2.5,
              opacity: 1,
              fillOpacity: 1,
            }).addTo(map.current);
          } else {
            userMarker.current.setLatLng(coords);
          }

          if (!userAccuracy.current) {
            userAccuracy.current = L.circle(coords, {
              radius: accuracy,
              color: '#2f80ff',
              fillColor: '#2f80ff',
              fillOpacity: 0.14,
              weight: 1,
            }).addTo(map.current);
          } else {
            userAccuracy.current.setLatLng(coords).setRadius(accuracy);
          }

          if (!hasInitialPan.current) {
            hasInitialPan.current = true;
            map.current.setView(coords, 15);
          }
        },
        () => {
          // Keep default coordinates if location permission is denied or unavailable
        },
        { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
      );
    }

    return () => {
      if (watchId !== undefined && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
      }
      m.remove();
      map.current = null;
      satelliteLayer.current = null;
      streetLayer.current = null;
      userMarker.current = null;
      userAccuracy.current = null;
    };
  }, []);

  // Swap tile layers whenever user toggles between Satellite and Street
  useEffect(() => {
    const m = map.current;
    const sat = satelliteLayer.current;
    const street = streetLayer.current;
    if (!m || !sat || !street) return;

    if (mapStyle === 'satellite') {
      if (m.hasLayer(street)) m.removeLayer(street);
      if (!m.hasLayer(sat)) sat.addTo(m);
    } else {
      if (m.hasLayer(sat)) m.removeLayer(sat);
      if (!m.hasLayer(street)) street.addTo(m);
    }
  }, [mapStyle]);

  useEffect(() => {
    if (!centerOnUserTrigger || !map.current) return;
    if (lastCoords.current) {
      map.current.setView(lastCoords.current, 16);
    }
  }, [centerOnUserTrigger]);

  useEffect(() => {
    layer.current.clearLayers();
    issues.forEach((i) => {
      L.marker([i.lat, i.lng], {
        icon: pinIcon(`${i.category} ${i.status}`, i.category === 'security' ? '🛡' : '⚠'),
      })
        .on('click', () => onSelectRef.current?.(i))
        .addTo(layer.current);
    });
  }, [issues]);

  useEffect(() => {
    if (!map.current) return;
    pin.current?.remove();
    pin.current = null;
    if (picked) {
      pin.current = L.marker(picked, {
        icon: pinIcon(
          'picked',
          icon(faLocationDot, { styles: { color: '#ffffff' } }).html.join('')
        ),
      }).addTo(map.current);
    }
  }, [picked]);

  return (
    <div className="map-shell">
      <div ref={el} className="map" />
      <div
        className="map-style-toggle"
        role="group"
        aria-label="Map layer switcher"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className={mapStyle === 'satellite' ? 'on' : ''}
          onClick={() => setMapStyle('satellite')}
        >
          🛰 Satellite
        </button>
        <button
          type="button"
          className={mapStyle === 'street' ? 'on' : ''}
          onClick={() => setMapStyle('street')}
        >
          🗺 Street
        </button>
      </div>
    </div>
  );
}
