"use client";

import { useEffect, useRef, useState } from "react";
import { importLibrary, setOptions } from "@googlemaps/js-api-loader";
import {
  Map as LibreMap,
  Marker as LibreMarker,
  NavigationControl,
  Popup as LibrePopup,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { ArrowLeft, ExternalLink } from "lucide-react";
import type { PlaceItem } from "@/data/places";

interface GoogleEarthMapProps {
  place: PlaceItem;
  nearbyPlaces: PlaceItem[];
  onBackToGlobe: () => void;
  onSelectNearby: (place: PlaceItem) => void;
}

let mapsOptionsInitialized = false;

export default function GoogleEarthMap({
  place,
  nearbyPlaces,
  onBackToGlobe,
  onSelectNearby,
}: GoogleEarthMapProps) {
  const googleMapRef = useRef<HTMLDivElement>(null);
  const libreContainerRef = useRef<HTMLDivElement>(null);
  const onBackRef = useRef(onBackToGlobe);
  const onSelectNearbyRef = useRef(onSelectNearby);

  useEffect(() => {
    onBackRef.current = onBackToGlobe;
  }, [onBackToGlobe]);

  useEffect(() => {
    onSelectNearbyRef.current = onSelectNearby;
  }, [onSelectNearby]);

  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ?? "";
  const [useGoogleMaps, setUseGoogleMaps] = useState(Boolean(apiKey));

  const googleEarthUrl = `https://earth.google.com/web/@${place.latitude},${place.longitude},250a,1200d,35y,0h,45t,0r`;

  // Mode 1: Google Maps JS API (when NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is configured)
  useEffect(() => {
    if (!useGoogleMaps || !apiKey || !googleMapRef.current) return;

    let cancelled = false;
    const markers: google.maps.Marker[] = [];

    async function initGoogleMap() {
      try {
        if (!mapsOptionsInitialized) {
          setOptions({ key: apiKey, v: "weekly" });
          mapsOptionsInitialized = true;
        }

        const { Map, InfoWindow } = (await importLibrary("maps")) as google.maps.MapsLibrary;
        const { PlacesService, PlacesServiceStatus } = (await importLibrary(
          "places"
        )) as google.maps.PlacesLibrary;

        if (cancelled || !googleMapRef.current) return;

        const map = new Map(googleMapRef.current, {
          center: { lat: place.latitude, lng: place.longitude },
          zoom: 16,
          tilt: 45,
          heading: 0,
          mapTypeId: "hybrid",
          mapTypeControl: true,
          streetViewControl: true,
          fullscreenControl: false,
        });

        const infoWindow = new InfoWindow();

        const mainMarker = new google.maps.Marker({
          map,
          position: { lat: place.latitude, lng: place.longitude },
          title: place.name,
        });
        markers.push(mainMarker);

        infoWindow.setContent(
          `<div style="color:#111827;font-family:sans-serif;max-width:220px;">
            <strong>${place.name}</strong><br/>
            <span style="font-size:12px;color:#4b5563;">${
              place.category === "accommodation" ? "Accommodation" : "Tourist Place"
            } · ${place.city}, ${place.country}</span>
          </div>`
        );
        infoWindow.open({ map, anchor: mainMarker });

        const service = new PlacesService(map);
        const queryTypes: Array<{ type: string; label: string; color: string }> = [
          { type: "tourist_attraction", label: "Tourist Place", color: "#d97706" },
          { type: "lodging", label: "Accommodation", color: "#1a73e8" },
        ];

        for (const qt of queryTypes) {
          service.nearbySearch(
            {
              location: { lat: place.latitude, lng: place.longitude },
              radius: 5000,
              type: qt.type,
            },
            (results, status) => {
              if (cancelled || status !== PlacesServiceStatus.OK || !results) return;
              for (const res of results.slice(0, 12)) {
                const loc = res.geometry?.location;
                if (!loc) continue;
                const marker = new google.maps.Marker({
                  map,
                  position: loc,
                  title: res.name ?? qt.label,
                  icon: {
                    path: google.maps.SymbolPath.CIRCLE,
                    scale: 7,
                    fillColor: qt.color,
                    fillOpacity: 0.95,
                    strokeColor: "#ffffff",
                    strokeWeight: 1.5,
                  },
                });
                marker.addListener("click", () => {
                  infoWindow.setContent(
                    `<div style="color:#111827;font-family:sans-serif;max-width:220px;">
                      <strong>${res.name ?? qt.label}</strong><br/>
                      <span style="font-size:12px;color:#4b5563;">${qt.label}</span>
                    </div>`
                  );
                  infoWindow.open({ map, anchor: marker });
                });
                markers.push(marker);
              }
            }
          );
        }
      } catch {
        if (!cancelled) {
          setUseGoogleMaps(false);
        }
      }
    }

    initGoogleMap();

    return () => {
      cancelled = true;
      for (const m of markers) {
        m.setMap(null);
      }
    };
  }, [apiKey, place, useGoogleMaps]);

  // Mode 2: Interactive 3D Satellite + Terrain MapLibre Earth (works immediately with zero API key)
  useEffect(() => {
    if (useGoogleMaps || !libreContainerRef.current) return;

    const container = libreContainerRef.current;

    const map = new LibreMap({
      container,
      center: [place.longitude, place.latitude],
      zoom: 11.2,
      pitch: 58,
      bearing: -16,
      maxPitch: 80,
      attributionControl: false,
      style: {
        version: 8,
        sources: {
          googleHybrid: {
            type: "raster",
            tiles: [
              "https://mt0.google.com/vt/lyrs=y&x={x}&y={y}&z={z}",
              "https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}",
              "https://mt2.google.com/vt/lyrs=y&x={x}&y={y}&z={z}",
              "https://mt3.google.com/vt/lyrs=y&x={x}&y={y}&z={z}",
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
          exaggeration: 1.45,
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

    map.addControl(
      new NavigationControl({ visualizePitch: true }),
      "bottom-right"
    );

    const markers: LibreMarker[] = [];

    const addPlaceMarker = (item: PlaceItem, isPrimary: boolean) => {
      const el = document.createElement("button");
      el.type = "button";
      el.ariaLabel = `${item.name} (${
        item.category === "accommodation" ? "Accommodation" : "Tourist Place"
      })`;
      el.style.width = isPrimary ? "18px" : "14px";
      el.style.height = isPrimary ? "18px" : "14px";
      el.style.borderRadius = "9999px";
      el.style.border = "2.5px solid #ffffff";
      el.style.backgroundColor =
        item.category === "accommodation" ? "#1a73e8" : "#d97706";
      el.style.boxShadow = "0 2px 10px rgba(0,0,0,0.6)";
      el.style.cursor = "pointer";

      const popupHtml = `
        <div style="color:#111827;font-family:sans-serif;max-width:230px;padding:2px;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:${
            item.category === "accommodation" ? "#1a73e8" : "#b45309"
          };">
            ${item.category === "accommodation" ? "Accommodation" : "Tourist Place"}
          </div>
          <div style="font-size:14px;font-weight:700;margin-top:2px;">${item.name}</div>
          <div style="font-size:12px;color:#4b5563;margin-top:2px;">${item.city}, ${item.country}</div>
          ${
            item.priceLabel
              ? `<div style="font-size:12px;font-weight:600;margin-top:4px;color:#111827;">${item.priceLabel}</div>`
              : ""
          }
          <div style="font-size:12px;color:#374151;margin-top:4px;">${item.description}</div>
        </div>
      `;

      const popup = new LibrePopup({ offset: 14 }).setHTML(popupHtml);
      const marker = new LibreMarker({ element: el })
        .setLngLat([item.longitude, item.latitude])
        .setPopup(popup)
        .addTo(map);

      if (isPrimary) {
        popup.addTo(map);
      } else {
        el.addEventListener("click", () => {
          onSelectNearbyRef.current(item);
        });
      }

      markers.push(marker);
    };

    map.on("load", () => {
      addPlaceMarker(place, true);
      for (const nearby of nearbyPlaces) {
        addPlaceMarker(nearby, false);
      }

      map.flyTo({
        center: [place.longitude, place.latitude],
        zoom: 15.2,
        pitch: 60,
        bearing: -15,
        duration: 1800,
        essential: true,
      });
    });

    // Zooming all the way out returns to the 3D Blender Earth
    let hasZoomedIn = false;
    map.on("zoomend", () => {
      const currentZoom = map.getZoom();
      if (currentZoom >= 12) hasZoomedIn = true;
      if (hasZoomedIn && currentZoom < 3.8) {
        onBackRef.current();
      }
    });

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      for (const m of markers) m.remove();
      map.remove();
    };
  }, [nearbyPlaces, place, useGoogleMaps]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-black">
      {/* Top overlay controls */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-center justify-between gap-2 p-4">
        <button
          type="button"
          onClick={onBackToGlobe}
          className="maps-panel pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-[#f5f5f4] shadow-lg transition-colors hover:bg-[rgba(28,32,38,0.92)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to 3D Globe</span>
        </button>

        <a
          href={googleEarthUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="maps-panel pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-[#93c5fd] shadow-lg transition-colors hover:bg-[rgba(28,32,38,0.92)]"
        >
          <span>Open in Google Earth</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>

      {useGoogleMaps ? (
        <div ref={googleMapRef} className="h-full w-full" />
      ) : (
        <div ref={libreContainerRef} className="h-full w-full" />
      )}
    </div>
  );
}
