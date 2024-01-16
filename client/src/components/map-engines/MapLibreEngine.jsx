/**
 * MapLibreEngine.jsx  💤 STUB — ready to activate
 * --------------------------------------------------
 * MapLibre GL engine with custom tile support (Mapbox-compatible).
 *
 * To activate:
 *   1. npm install maplibre-gl
 *   2. Import CSS: import "maplibre-gl/dist/maplibre-gl.css";
 *   3. Set MAP_ENGINE = "maplibre" in MapWrapper.jsx
 *   4. Set VITE_MAPTILER_KEY or any compatible tile URL in .env
 */

/*
import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

const TILE_URL =
  import.meta.env.VITE_MAPTILER_KEY
    ? `https://api.maptiler.com/maps/dataviz-dark/style.json?key=${import.meta.env.VITE_MAPTILER_KEY}`
    : "https://demotiles.maplibre.org/style.json"; // free fallback

export default function MapLibreEngine({ center, zoom = 14, markers = [], onMapReady }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef(new Map());

  useEffect(() => {
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: TILE_URL,
      center: [center?.lng ?? -122.4194, center?.lat ?? 37.7749],
      zoom,
    });

    map.addControl(new maplibregl.NavigationControl(), "top-right");

    map.on("load", () => {
      mapRef.current = map;
      onMapReady?.(map);
    });

    return () => map.remove();
  }, []);

  // Sync markers
  useEffect(() => {
    if (!mapRef.current) return;

    const seen = new Set();

    markers.forEach(({ userId, lat, lng, name, isOwn }) => {
      seen.add(userId);

      if (markersRef.current.has(userId)) {
        markersRef.current.get(userId).setLngLat([lng, lat]);
      } else {
        const el = document.createElement("div");
        el.className = isOwn ? "own-marker" : "remote-marker";
        el.textContent = (name || userId).charAt(0).toUpperCase();

        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([lng, lat])
          .setPopup(new maplibregl.Popup().setHTML(`<b>${name || userId}</b>`))
          .addTo(mapRef.current);

        markersRef.current.set(userId, marker);
      }
    });

    markersRef.current.forEach((marker, userId) => {
      if (!seen.has(userId)) {
        marker.remove();
        markersRef.current.delete(userId);
      }
    });
  }, [markers]);

  return <div ref={containerRef} className="w-full h-full rounded-xl" />;
}
*/

// Stub export — remove when activating
export default function MapLibreEngine() {
  return null;
}
