/**
 * GoogleMapEngine.jsx — v5
 * =========================
 * FIXES:
 *  - Polyline now draws with 2+ points including when both points
 *    are at same coordinates (same-machine testing scenario)
 *  - Second animated polyline overlay stored in ref (no memory leak)
 *  - startDot ref properly cleaned up
 *  - Map only pans when center changes > 5m (stops jitter)
 *  - Marker animations cleared before starting new one (no jitter)
 */
import { useEffect, useRef, useCallback } from "react";

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";

// ── SVG markers ───────────────────────────────────────────────────────────────
const OWN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="52" viewBox="0 0 44 52">
  <defs><filter id="g1"><feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="rgba(59,130,246,0.6)"/></filter></defs>
  <ellipse cx="22" cy="49" rx="8" ry="2.5" fill="rgba(0,0,0,0.25)"/>
  <path d="M22 2C11 2 2 11 2 22c0 14 20 28 20 28s20-14 20-28C42 11 33 2 22 2z" fill="#3B82F6" filter="url(#g1)"/>
  <circle cx="22" cy="22" r="11" fill="#60A5FA"/>
  <circle cx="22" cy="22" r="5" fill="white"/>
</svg>`;

const PARTNER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="56" viewBox="0 0 48 56">
  <defs><filter id="g2"><feDropShadow dx="0" dy="3" stdDeviation="6" flood-color="rgba(16,185,129,0.7)"/></filter></defs>
  <ellipse cx="24" cy="52" rx="10" ry="3" fill="rgba(0,0,0,0.2)"/>
  <path d="M24 2C12 2 2 12 2 24c0 15 22 30 22 30s22-15 22-30C46 12 36 2 24 2z" fill="#059669" filter="url(#g2)"/>
  <circle cx="24" cy="24" r="13" fill="#10B981"/>
  <circle cx="24" cy="24" r="7" fill="white"/>
  <circle cx="24" cy="24" r="11" fill="none" stroke="#6EE7B7" stroke-width="2" opacity="0.8"/>
</svg>`;

function userSvg(color, initial) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="48" viewBox="0 0 40 48">
    <defs><filter id="g3"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="rgba(0,0,0,0.45)"/></filter></defs>
    <ellipse cx="20" cy="45" rx="8" ry="2.5" fill="rgba(0,0,0,0.2)"/>
    <path d="M20 2C10 2 2 10 2 20c0 13 18 26 18 26s18-13 18-26C38 10 30 2 20 2z" fill="${color}" filter="url(#g3)"/>
    <circle cx="20" cy="20" r="10" fill="rgba(255,255,255,0.12)"/>
    <text x="20" y="25" text-anchor="middle" font-family="system-ui,sans-serif"
      font-weight="700" font-size="13" fill="white">${initial}</text>
  </svg>`;
}

const COLORS = ["#8B5CF6","#F59E0B","#EF4444","#EC4899","#06B6D4","#84CC16","#F97316","#14B8A6"];
function userColor(id) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

// ── Script loader ─────────────────────────────────────────────────────────────
let _loaded = false, _promise = null;
function loadGMaps() {
  if (_loaded)   return Promise.resolve();
  if (_promise)  return _promise;
  _promise = new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src     = `https://maps.googleapis.com/maps/api/js?key=${GOOGLE_MAPS_API_KEY}`;
    s.async   = true;
    s.onload  = () => { _loaded = true; res(); };
    s.onerror = rej;
    document.head.appendChild(s);
  });
  return _promise;
}

function distM(a, b) {
  if (!a || !b) return Infinity;
  const R = 6371000, dLat=(b.lat-a.lat)*Math.PI/180, dLng=(b.lng-a.lng)*Math.PI/180;
  const x = Math.sin(dLat/2)**2 + Math.cos(a.lat*Math.PI/180)*Math.cos(b.lat*Math.PI/180)*Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1-x));
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function GoogleMapEngine({
  center, zoom = 15, markers = [], ridePath = [], ridePartnerId = null,
}) {
  const containerRef  = useRef(null);
  const mapRef        = useRef(null);
  const markersRef    = useRef(new Map());
  const animRef       = useRef(new Map());      // userId → interval
  const polylineRef   = useRef(null);           // main trail
  const arrowLineRef  = useRef(null);           // animated arrow overlay
  const startDotRef   = useRef(null);
  const lastCenterRef = useRef(null);

  // Init map once
  useEffect(() => {
    loadGMaps().then(() => {
      if (!containerRef.current || mapRef.current) return;
      mapRef.current = new window.google.maps.Map(containerRef.current, {
        center:          center || { lat: 20.5937, lng: 78.9629 },
        zoom,
        styles:          darkStyles,
        disableDefaultUI:false,
        gestureHandling: "greedy",
        clickableIcons:  false,
      });
    });
  }, []); // eslint-disable-line

  // Pan only when center moves > 5m
  useEffect(() => {
    if (!mapRef.current || !center) return;
    if (distM(lastCenterRef.current, center) < 5) return;
    lastCenterRef.current = center;
    mapRef.current.panTo(center);
  }, [center]);

  // Sync user markers
  const syncMarkers = useCallback(() => {
    if (!mapRef.current || !window.google) return;
    const seen = new Set();

    markers.forEach(({ userId, lat, lng, name, isOwn }) => {
      seen.add(userId);
      const isPartner = userId === ridePartnerId;
      const pos       = new window.google.maps.LatLng(lat, lng);

      if (markersRef.current.has(userId)) {
        const m = markersRef.current.get(userId);
        smoothMove(userId, m, pos, animRef);
        if (isPartner) {
          m.setIcon(makeIcon(PARTNER_SVG, 48, 56, 24, 56));
          m.setZIndex(998);
        }
      } else {
        let svg, w, h, ax, ay;
        if (isOwn)      [svg,w,h,ax,ay] = [OWN_SVG,   44,52,22,52];
        else if (isPartner) [svg,w,h,ax,ay] = [PARTNER_SVG,48,56,24,56];
        else {
          const c = userColor(userId), i = (name||userId).charAt(0).toUpperCase();
          [svg,w,h,ax,ay] = [userSvg(c,i), 40,48,20,48];
        }
        const marker = new window.google.maps.Marker({
          position: pos, map: mapRef.current,
          icon: makeIcon(svg,w,h,ax,ay),
          title: name || userId, optimized: false,
          zIndex: isOwn ? 999 : isPartner ? 998 : 1,
        });
        const iw = new window.google.maps.InfoWindow({
          content: `<div style="background:#0f172a;color:#f1f5f9;padding:8px 12px;border-radius:8px;
            font-family:monospace;font-size:12px;line-height:1.6;border:1px solid rgba(255,255,255,0.06)">
            <strong style="color:${isOwn?"#60A5FA":isPartner?"#34D399":"#94A3B8"}">${name||"Unknown"}</strong><br/>
            <span style="color:#475569">${lat.toFixed(5)}, ${lng.toFixed(5)}</span>
            ${isPartner?"<br/><span style='color:#34D399'>● Live tracking</span>":""}
          </div>`,
        });
        marker.addListener("click", () => iw.open({ anchor:marker, map:mapRef.current }));
        markersRef.current.set(userId, marker);
      }
    });

    // Remove gone markers
    markersRef.current.forEach((m, id) => {
      if (!seen.has(id)) {
        clearInterval(animRef.current.get(id));
        animRef.current.delete(id);
        m.setMap(null);
        markersRef.current.delete(id);
      }
    });
  }, [markers, ridePartnerId]);

  useEffect(() => { syncMarkers(); }, [syncMarkers]);

  // Ride path
  useEffect(() => {
    // Clear previous layers
    [polylineRef, arrowLineRef, startDotRef].forEach(r => {
      if (r.current) { r.current.setMap(null); r.current = null; }
    });

    if (!mapRef.current || !window.google || ridePath.length === 0) return;

    const G = window.google.maps;
    const path = ridePath.map(p => ({ lat: p.lat, lng: p.lng }));

    // ── SINGLE POINT or same-location start: draw pulsing circle ──────────
    if (ridePath.length === 1 || path.every(p => p.lat === path[0].lat && p.lng === path[0].lng)) {
      startDotRef.current = new G.Marker({
        position: new G.LatLng(ridePath[0].lat, ridePath[0].lng),
        map: mapRef.current,
        icon: {
          path: G.SymbolPath.CIRCLE,
          scale: 12, fillColor: "#10B981", fillOpacity: 0.3,
          strokeColor: "#34D399", strokeWeight: 2.5, strokeOpacity: 0.9,
        },
        optimized: false, zIndex: 2,
      });
      return;
    }

    // ── 2+ DISTINCT POINTS: draw trail + animated arrows ──────────────────
    // Solid emerald trail
    polylineRef.current = new G.Polyline({
      path, map: mapRef.current,
      strokeColor: "#10B981", strokeOpacity: 0.8, strokeWeight: 4,
    });

    // Animated arrows along the trail
    arrowLineRef.current = new G.Polyline({
      path, map: mapRef.current,
      strokeOpacity: 0,
      icons: [{
        icon: {
          path: G.SymbolPath.FORWARD_CLOSED_ARROW,
          scale: 3.5,
          strokeColor: "#34D399", strokeOpacity: 1,
          fillColor: "#34D399", fillOpacity: 1,
        },
        offset: "100%", repeat: "80px",
      }],
    });

    // Start dot
    startDotRef.current = new G.Marker({
      position: new G.LatLng(ridePath[0].lat, ridePath[0].lng),
      map: mapRef.current,
      icon: {
        path: G.SymbolPath.CIRCLE,
        scale: 6, fillColor: "#10B981", fillOpacity: 0.7,
        strokeColor: "#34D399", strokeWeight: 1.5,
      },
      optimized: false, zIndex: 3,
    });

    // Fit map to show full path
    const bounds = new G.LatLngBounds();
    ridePath.forEach(p => bounds.extend(p));
    mapRef.current.fitBounds(bounds, { top: 80, bottom: 220, left: 60, right: 60 });

  }, [ridePath]);

  return <div ref={containerRef} className="w-full h-full" aria-label="Live map"/>;
}

function makeIcon(svg, w, h, ax, ay) {
  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new window.google.maps.Size(w, h),
    anchor:     new window.google.maps.Point(ax, ay),
  };
}

function smoothMove(userId, marker, target, animRef) {
  clearInterval(animRef.current.get(userId));
  const start = marker.getPosition();
  if (!start) { marker.setPosition(target); return; }
  const dLat = target.lat() - start.lat(), dLng = target.lng() - start.lng();
  if (Math.abs(dLat) < 1e-8 && Math.abs(dLng) < 1e-8) return;
  const STEPS = 30; let step = 0;
  const iv = setInterval(() => {
    step++;
    const t = 1 - (1 - step/STEPS) ** 3; // ease-out cubic
    marker.setPosition(new window.google.maps.LatLng(
      start.lat() + dLat * t, start.lng() + dLng * t
    ));
    if (step >= STEPS) { clearInterval(iv); animRef.current.delete(userId); }
  }, 16);
  animRef.current.set(userId, iv);
}

const darkStyles = [
  { elementType:"geometry",              stylers:[{color:"#0a1020"}]},
  { elementType:"labels.text.stroke",    stylers:[{color:"#0a1020"}]},
  { elementType:"labels.text.fill",      stylers:[{color:"#7a8fa8"}]},
  { featureType:"road",         elementType:"geometry",        stylers:[{color:"#172035"}]},
  { featureType:"road",         elementType:"geometry.stroke", stylers:[{color:"#1e2d45"}]},
  { featureType:"road.highway", elementType:"geometry",        stylers:[{color:"#1a3275"}]},
  { featureType:"road.highway", elementType:"geometry.stroke", stylers:[{color:"#152860"}]},
  { featureType:"water",        elementType:"geometry",        stylers:[{color:"#071830"}]},
  { featureType:"poi",          elementType:"geometry",        stylers:[{color:"#0d1a2e"}]},
  { featureType:"transit",      elementType:"geometry",        stylers:[{color:"#0d1a2e"}]},
  { featureType:"administrative",elementType:"geometry",       stylers:[{color:"#1a2840"}]},
  { featureType:"landscape.natural",elementType:"geometry",    stylers:[{color:"#091525"}]},
];

// @version v1-basic-markers

// @version v2-ride-path

// @version v3-perf

// @version v1-basic-markers

// @version v2-ride-path

// @version v3-perf
