"use client";

import { useEffect, useRef } from "react";
import {
  Map as LibreMap,
  Marker as LibreMarker,
  Popup as LibrePopup,
  setWorkerUrl,
  type GeoJSONSource,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { renderTouristPin2D, renderTouristPinDataUrl } from "@/lib/touristPin2D";
import type { PlaceItem } from "@/data/places";

export type GlobeZoomLevel = "global" | "country" | "state" | "district" | "place";

export interface GlobeTargetView {
  lat: number;
  lng: number;
  zoom: GlobeZoomLevel;
  timestamp?: number;
}

interface GoogleEarthGlobeProps {
  places: PlaceItem[];
  targetView: GlobeTargetView | null;
  selectedPlace: PlaceItem | null;
  onSelectPlace: (place: PlaceItem) => void;
  isFormOpen?: boolean;
  is3D?: boolean;
  zoomStepRequest?: { dir: 1 | -1; ts: number } | null;
  draggableCoords?: { lat: number; lng: number } | null;
  onDraggablePinMoved?: (lat: number, lng: number) => void;
}

const ZOOM_LEVELS: Record<GlobeZoomLevel, number> = {
  global: 1.65,
  country: 4.6,
  state: 7.2,
  district: 10.2,
  place: 15.2,
};

function placesToGeoJson(places: PlaceItem[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: places.map((p) => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [p.longitude, p.latitude],
      },
      properties: {
        id: p.id,
        name: p.name,
        category: p.category,
        city: p.city,
        state: p.state,
        country: p.country,
        description: p.description,
        priceLabel: p.priceLabel ?? "",
      },
    })),
  };
}

export default function GoogleEarthGlobe({
  places,
  targetView,
  selectedPlace,
  onSelectPlace,
  isFormOpen = false,
  is3D = true,
  zoomStepRequest = null,
  draggableCoords = null,
  onDraggablePinMoved,
}: GoogleEarthGlobeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LibreMap | null>(null);
  const popupRef = useRef<LibrePopup | null>(null);
  const draggableMarkerRef = useRef<LibreMarker | null>(null);
  const placesRef = useRef<PlaceItem[]>(places);
  const onSelectPlaceRef = useRef(onSelectPlace);
  const onDraggablePinMovedRef = useRef(onDraggablePinMoved);
  const isUserInteractingRef = useRef(false);
  const allowAutoSpinRef = useRef(true);
  const isLoadedRef = useRef(false);
  const pendingTargetViewRef = useRef<GlobeTargetView | null>(null);
  const isFormOpenRef = useRef(isFormOpen);

  const getRightPadding = () =>
    isFormOpenRef.current && window.innerWidth >= 1024
      ? Math.round(window.innerWidth * 0.36)
      : 0;

  useEffect(() => {
    onSelectPlaceRef.current = onSelectPlace;
  }, [onSelectPlace]);

  useEffect(() => {
    onDraggablePinMovedRef.current = onDraggablePinMoved;
  }, [onDraggablePinMoved]);

  useEffect(() => {
    placesRef.current = places;
    const map = mapRef.current;
    if (!map) return;
    const source = map.getSource("places-source") as GeoJSONSource | undefined;
    if (source) {
      source.setData(placesToGeoJson(places));
    }
  }, [places]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReducedMotion) {
      allowAutoSpinRef.current = false;
    }

    setWorkerUrl("/api/maplibre-worker");

    const map = new LibreMap({
      container,
      center: [15, 4],
      zoom: ZOOM_LEVELS.global,
      pitch: 0,
      bearing: 0,
      maxPitch: 75,
      attributionControl: false,
      style: {
        version: 8,
        projection: {
          type: "globe",
        },
        sky: {
          "sky-color": "#000000",
          "horizon-color": "#0b1a30",
          "fog-color": "#000000",
          "fog-ground-blend": 0.15,
          "horizon-fog-blend": 0.35,
          "sky-horizon-blend": 0.5,
          "atmosphere-blend": [
            "interpolate",
            ["linear"],
            ["zoom"],
            0,
            0.85,
            5,
            0.45,
            8,
            0,
          ],
        },
        sources: {
          googleHybrid: {
            type: "raster",
            tiles: [
              "https://mt0.google.com/vt/lyrs=y&scale=2&x={x}&y={y}&z={z}",
              "https://mt1.google.com/vt/lyrs=y&scale=2&x={x}&y={y}&z={z}",
              "https://mt2.google.com/vt/lyrs=y&scale=2&x={x}&y={y}&z={z}",
              "https://mt3.google.com/vt/lyrs=y&scale=2&x={x}&y={y}&z={z}",
            ],
            tileSize: 256,
            maxzoom: 20,
          },
          terrainDem: {
            type: "raster-dem",
            tiles: [
              "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
            ],
            encoding: "terrarium",
            tileSize: 256,
            maxzoom: 13,
          },
        },
        terrain: {
          source: "terrainDem",
          exaggeration: 1.35,
        },
        layers: [
          {
            id: "google-hybrid-layer",
            type: "raster",
            source: "googleHybrid",
          },
        ],
      },
    });

    mapRef.current = map;

    map.on("error", (event) => {
      // Suppress transient raster/DEM tile network errors during rapid pan/zoom
      const err = event.error as { status?: number; message?: string } | undefined;
      if (err && (err.status === 0 || err.message?.includes("Failed to fetch"))) {
        return;
      }
      if (err) {
        console.warn("MapLibre warning:", err.message ?? err);
      }
    });

    const stopSpin = () => {
      isUserInteractingRef.current = true;
    };
    const resumeSpinIfGlobal = () => {
      isUserInteractingRef.current = false;
    };

    map.on("mousedown", stopSpin);
    map.on("touchstart", stopSpin);
    map.on("wheel", stopSpin);
    map.on("mouseup", resumeSpinIfGlobal);
    map.on("touchend", resumeSpinIfGlobal);

    map.on("load", async () => {
      isLoadedRef.current = true;
      const pinImage = await renderTouristPin2D();
      if (!map.hasImage("tourist-pin")) {
        map.addImage("tourist-pin", pinImage, { pixelRatio: 2 });
      }

      map.addSource("places-source", {
        type: "geojson",
        data: placesToGeoJson(placesRef.current),
      });

      const rightPadding = getRightPadding();
      const pending = pendingTargetViewRef.current;
      if (pending && pending.zoom !== "global") {
        allowAutoSpinRef.current = false;
        map.flyTo({
          center: [pending.lng, pending.lat],
          zoom: ZOOM_LEVELS[pending.zoom],
          pitch: pending.zoom === "place" ? 58 : 0,
          bearing: pending.zoom === "place" ? -15 : 0,
          padding: { top: 0, bottom: 0, left: 0, right: rightPadding },
          duration: 1600,
          essential: true,
        });
      } else if (rightPadding > 0) {
        map.easeTo({
          padding: { top: 0, bottom: 0, left: 0, right: rightPadding },
          duration: 500,
        });
      }

      // 3D Tourist Pin (floral shirt, cap, neck camera, clear glass taper)
      map.addLayer({
        id: "places-pins",
        type: "symbol",
        source: "places-source",
        layout: {
          "icon-image": "tourist-pin",
          "icon-anchor": "bottom",
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
          "icon-size": [
            "interpolate",
            ["linear"],
            ["zoom"],
            1,
            0.22,
            5,
            0.34,
            10,
            0.5,
            15,
            0.72,
          ],
          "text-field": [
            "step",
            ["zoom"],
            "",
            4.5,
            ["get", "name"],
          ],
          "text-size": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4.5,
            10,
            10,
            12,
            15,
            13.5,
          ],
          "text-offset": [0, 0.35],
          "text-anchor": "top",
          "text-optional": true,
        },
        paint: {
          "text-color": "#f5f5f4",
          "text-halo-color": "rgba(0, 0, 0, 0.85)",
          "text-halo-width": 1.5,
        },
      });

      map.on("mouseenter", "places-pins", () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "places-pins", () => {
        map.getCanvas().style.cursor = "";
      });

      map.on("click", "places-pins", (e) => {
        const feature = e.features?.[0];
        if (!feature?.properties?.id) return;
        const found = placesRef.current.find(
          (p) => p.id === String(feature.properties?.id)
        );
        if (found) {
          onSelectPlaceRef.current(found);
        }
      });
    });

    // Gentle rotation only at global zoom when idle
    let rafId = 0;
    const spinGlobe = () => {
      rafId = requestAnimationFrame(spinGlobe);
      if (
        allowAutoSpinRef.current &&
        !isUserInteractingRef.current &&
        !map.isMoving() &&
        map.getZoom() < 2.8
      ) {
        const center = map.getCenter();
        center.lng += 0.04;
        map.setCenter(center);
      }
    };
    rafId = requestAnimationFrame(spinGlobe);

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      popupRef.current?.remove();
      draggableMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
      isLoadedRef.current = false;
    };
  }, []);

  // Fly smoothly to Country, State, Global, or Place on the same 3D globe
  useEffect(() => {
    pendingTargetViewRef.current = targetView;
    const map = mapRef.current;
    if (!map || !targetView || !isLoadedRef.current) return;

    const rightPadding = getRightPadding();
    if (targetView.zoom === "global") {
      allowAutoSpinRef.current = !window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      popupRef.current?.remove();
      map.flyTo({
        center: [15, 4],
        zoom: ZOOM_LEVELS.global,
        pitch: 0,
        bearing: 0,
        padding: { top: 0, bottom: 0, left: 0, right: rightPadding },
        duration: 1400,
        essential: true,
      });
      return;
    }

    allowAutoSpinRef.current = false;
    map.flyTo({
      center: [targetView.lng, targetView.lat],
      zoom: ZOOM_LEVELS[targetView.zoom],
      pitch: targetView.zoom === "place" ? 58 : 0,
      bearing: targetView.zoom === "place" ? -15 : 0,
      padding: { top: 0, bottom: 0, left: 0, right: rightPadding },
      duration: 1600,
      essential: true,
    });
  }, [targetView]);

  // Smoothly shift globe center left when floating form is open, and back to center when hidden
  useEffect(() => {
    isFormOpenRef.current = isFormOpen;
    const map = mapRef.current;
    if (!map || !isLoadedRef.current) return;
    const rightPadding = getRightPadding();
    map.easeTo({
      padding: { top: 0, bottom: 0, left: 0, right: rightPadding },
      duration: 500,
    });
  }, [isFormOpen]);

  // Toggle 3D tilt vs 2D top-down view (keep pitch 0 at global zoom so Earth stays vertically centered)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({
      pitch: is3D && map.getZoom() >= 10 ? 58 : 0,
      duration: 450,
    });
  }, [is3D]);

  // Trigger smooth + / - zoom steps from custom circular controls
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !zoomStepRequest) return;
    if (zoomStepRequest.dir > 0) {
      map.zoomIn({ duration: 280 });
    } else {
      map.zoomOut({ duration: 280 });
    }
  }, [zoomStepRequest]);

  // Interactive raise + Move button + drag-to-relocate marker for Add Place
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    draggableMarkerRef.current?.remove();
    draggableMarkerRef.current = null;

    if (!draggableCoords) return;

    let cancelled = false;

    async function mountDraggablePin() {
      const dataUrl = await renderTouristPinDataUrl();
      if (cancelled || !mapRef.current) return;

      const wrapper = document.createElement("div");
      wrapper.style.position = "relative";
      wrapper.style.display = "flex";
      wrapper.style.flexDirection = "column";
      wrapper.style.alignItems = "center";
      wrapper.style.userSelect = "none";

      // "Move" button appearing on top when pin is clicked
      const moveBtn = document.createElement("button");
      moveBtn.type = "button";
      moveBtn.textContent = "Move";
      moveBtn.style.position = "absolute";
      moveBtn.style.bottom = "calc(100% + 32px)";
      moveBtn.style.padding = "5px 14px";
      moveBtn.style.borderRadius = "9999px";
      moveBtn.style.border = "1px solid rgba(255, 255, 255, 0.25)";
      moveBtn.style.background = "rgba(0, 0, 0, 0.65)";
      moveBtn.style.backdropFilter = "blur(16px)";
      moveBtn.style.color = "#f5f5f4";
      moveBtn.style.fontSize = "12px";
      moveBtn.style.fontWeight = "600";
      moveBtn.style.cursor = "pointer";
      moveBtn.style.boxShadow = "0 8px 24px rgba(0, 0, 0, 0.5)";
      moveBtn.style.display = "none";
      moveBtn.style.whiteSpace = "nowrap";

      const pinImg = document.createElement("img");
      pinImg.src = dataUrl;
      pinImg.alt = "Selected location pin";
      pinImg.draggable = false;
      pinImg.style.width = "52px";
      pinImg.style.height = "70px";
      pinImg.style.cursor = "pointer";
      pinImg.style.transformOrigin = "bottom center";
      pinImg.style.transition = "transform 200ms ease, filter 200ms ease";
      pinImg.style.filter = "drop-shadow(0 4px 10px rgba(0,0,0,0.45))";

      wrapper.appendChild(moveBtn);
      wrapper.appendChild(pinImg);

      const marker = new LibreMarker({
        element: wrapper,
        anchor: "bottom",
        draggable: false,
      })
        .setLngLat([draggableCoords!.lng, draggableCoords!.lat])
        .addTo(mapRef.current);

      let isRaised = false;
      let isDragArmed = false;

      const setRaisedVisual = (raised: boolean) => {
        isRaised = raised;
        if (raised) {
          pinImg.style.transform = "translateY(-10px) scale(1.18)";
          pinImg.style.filter = "drop-shadow(0 14px 18px rgba(0,0,0,0.65))";
          moveBtn.style.display = "block";
        } else {
          pinImg.style.transform = "translateY(0) scale(1)";
          pinImg.style.filter = "drop-shadow(0 4px 10px rgba(0,0,0,0.45))";
          moveBtn.style.display = "none";
          moveBtn.textContent = "Move";
        }
      };

      pinImg.addEventListener("click", (e) => {
        e.stopPropagation();
        if (isDragArmed) return;
        setRaisedVisual(!isRaised);
      });

      moveBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        isDragArmed = true;
        marker.setDraggable(true);
        pinImg.style.cursor = "grab";
        moveBtn.textContent = "Drag pin";
      });

      marker.on("dragstart", () => {
        pinImg.style.cursor = "grabbing";
      });

      marker.on("dragend", () => {
        const lngLat = marker.getLngLat();
        isDragArmed = false;
        marker.setDraggable(false);
        pinImg.style.cursor = "pointer";
        setRaisedVisual(false);
        onDraggablePinMovedRef.current?.(lngLat.lat, lngLat.lng);
      });

      draggableMarkerRef.current = marker;
    }

    void mountDraggablePin();

    return () => {
      cancelled = true;
      draggableMarkerRef.current?.remove();
      draggableMarkerRef.current = null;
    };
  }, [draggableCoords]);

  // Show popup for selected place above the pin with breathing space
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    popupRef.current?.remove();
    if (!selectedPlace) return;

    const placeDetailUrl = `/place/${encodeURIComponent(selectedPlace.id)}`;

    const popupHtml = `
      <a href="${placeDetailUrl}" style="display:block;text-decoration:none;color:inherit;font-family:inherit;max-width:240px;cursor:pointer;">
        <div style="font-size:14px;font-weight:700;color:#f5f5f4;line-height:1.3;">${selectedPlace.name}</div>
        <div style="font-size:12px;color:#d6d3d1;margin-top:3px;">${selectedPlace.city}, ${selectedPlace.country}</div>
        <div style="font-size:12px;color:#e7e5e4;margin-top:6px;line-height:1.45;">${selectedPlace.description}</div>
      </a>
    `;

    popupRef.current = new LibrePopup({
      anchor: "bottom",
      offset: [0, -92],
      className: "glass-earth-popup",
    })
      .setLngLat([selectedPlace.longitude, selectedPlace.latitude])
      .setHTML(popupHtml)
      .addTo(map);
  }, [selectedPlace]);

  return <div ref={containerRef} className="h-full w-full touch-none select-none bg-black" />;
}
