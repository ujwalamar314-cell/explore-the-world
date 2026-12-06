"use client";

import { useEffect, useRef } from "react";
import {
  Map as LibreMap,
  NavigationControl,
  Popup as LibrePopup,
  type GeoJSONSource,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { PlaceItem } from "@/data/places";

export type GlobeZoomLevel = "global" | "country" | "state" | "place";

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
}

const ZOOM_LEVELS: Record<GlobeZoomLevel, number> = {
  global: 1.65,
  country: 4.6,
  state: 7.2,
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
}: GoogleEarthGlobeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LibreMap | null>(null);
  const popupRef = useRef<LibrePopup | null>(null);
  const placesRef = useRef<PlaceItem[]>(places);
  const onSelectPlaceRef = useRef(onSelectPlace);
  const isUserInteractingRef = useRef(false);
  const allowAutoSpinRef = useRef(true);

  useEffect(() => {
    onSelectPlaceRef.current = onSelectPlace;
  }, [onSelectPlace]);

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

    const map = new LibreMap({
      container,
      center: [15, 18],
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
            maxzoom: 15,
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

    map.addControl(
      new NavigationControl({ visualizePitch: true }),
      "bottom-right"
    );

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

    map.on("load", () => {
      map.addSource("places-source", {
        type: "geojson",
        data: placesToGeoJson(placesRef.current),
      });

      // Small, crisp pins that scale naturally with zoom like Google Earth
      map.addLayer({
        id: "places-circles",
        type: "circle",
        source: "places-source",
        paint: {
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            1,
            2.8,
            5,
            4.2,
            10,
            5.8,
            15,
            7.5,
          ],
          "circle-color": [
            "match",
            ["get", "category"],
            "accommodation",
            "#1a73e8",
            "#d97706",
          ],
          "circle-stroke-width": [
            "interpolate",
            ["linear"],
            ["zoom"],
            1,
            1,
            10,
            1.75,
          ],
          "circle-stroke-color": "#ffffff",
          "circle-opacity": 0.95,
        },
      });

      // Place labels appear & scale as you zoom in, matching Google Earth POIs
      map.addLayer({
        id: "places-labels",
        type: "symbol",
        source: "places-source",
        minzoom: 4,
        layout: {
          "text-field": ["get", "name"],
          "text-size": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4,
            10,
            10,
            12,
            15,
            13.5,
          ],
          "text-offset": [0, 1.0],
          "text-anchor": "top",
          "text-optional": true,
        },
        paint: {
          "text-color": "#f5f5f4",
          "text-halo-color": "rgba(0, 0, 0, 0.85)",
          "text-halo-width": 1.5,
        },
      });

      map.on("mouseenter", "places-circles", () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "places-circles", () => {
        map.getCanvas().style.cursor = "";
      });

      map.on("click", "places-circles", (e) => {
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
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Fly smoothly to Country, State, Global, or Place on the same 3D globe
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !targetView) return;

    if (targetView.zoom === "global") {
      allowAutoSpinRef.current = !window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      popupRef.current?.remove();
      map.flyTo({
        center: [15, 18],
        zoom: ZOOM_LEVELS.global,
        pitch: 0,
        bearing: 0,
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
      duration: 1600,
      essential: true,
    });
  }, [targetView]);

  // Smoothly shift globe center left when floating form is open, and back to center when hidden
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const rightPadding =
      isFormOpen && window.innerWidth >= 1024 ? Math.round(window.innerWidth * 0.36) : 0;
    map.easeTo({
      padding: { top: 0, bottom: 0, left: 0, right: rightPadding },
      duration: 500,
    });
  }, [isFormOpen]);

  // Show popup for selected place when zoomed in
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    popupRef.current?.remove();
    if (!selectedPlace) return;

    const popupHtml = `
      <div style="color:#111827;font-family:sans-serif;max-width:230px;padding:2px;">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:${
          selectedPlace.category === "accommodation" ? "#1a73e8" : "#b45309"
        };">
          ${selectedPlace.category === "accommodation" ? "Accommodation" : "Tourist Place"}
        </div>
        <div style="font-size:14px;font-weight:700;margin-top:2px;">${selectedPlace.name}</div>
        <div style="font-size:12px;color:#4b5563;margin-top:2px;">${selectedPlace.city}, ${selectedPlace.country}</div>
        ${
          selectedPlace.priceLabel
            ? `<div style="font-size:12px;font-weight:600;margin-top:4px;color:#111827;">${selectedPlace.priceLabel}</div>`
            : ""
        }
        <div style="font-size:12px;color:#374151;margin-top:4px;">${selectedPlace.description}</div>
      </div>
    `;

    popupRef.current = new LibrePopup({ offset: 14 })
      .setLngLat([selectedPlace.longitude, selectedPlace.latitude])
      .setHTML(popupHtml)
      .addTo(map);
  }, [selectedPlace]);

  return <div ref={containerRef} className="h-full w-full bg-black" />;
}
