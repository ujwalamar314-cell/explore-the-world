"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { PlaceItem } from "@/data/places";

export type GlobeZoomLevel = "global" | "country" | "state" | "place";

export interface GlobeTargetView {
  lat: number;
  lng: number;
  zoom: GlobeZoomLevel;
  timestamp?: number;
}

interface EarthSceneProps {
  isRotating: boolean;
  places?: PlaceItem[];
  selectedPlaceId?: string | null;
  targetView?: GlobeTargetView | null;
  onSelectPlace?: (place: PlaceItem) => void;
  enableZoomInteraction?: boolean;
  className?: string;
}

const ZOOM_DISTANCES: Record<GlobeZoomLevel, number> = {
  global: 3.65,
  country: 2.35,
  state: 1.78,
  place: 1.38,
};

function latLngToVector3(lat: number, lng: number, radius: number): THREE.Vector3 {
  const latRad = THREE.MathUtils.degToRad(lat);
  const lngRad = THREE.MathUtils.degToRad(lng);
  const x = radius * Math.cos(latRad) * Math.cos(lngRad);
  const y = radius * Math.sin(latRad);
  const z = -radius * Math.cos(latRad) * Math.sin(lngRad);
  return new THREE.Vector3(x, y, z);
}

export default function EarthScene({
  isRotating,
  places = [],
  selectedPlaceId = null,
  targetView = null,
  onSelectPlace,
  enableZoomInteraction = false,
  className = "fixed inset-0 z-0 h-full w-full",
}: EarthSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const isRotatingRef = useRef(isRotating);
  const targetViewRef = useRef<GlobeTargetView | null>(targetView);
  const onSelectPlaceRef = useRef(onSelectPlace);
  const placesRef = useRef<PlaceItem[]>(places);
  const selectedPlaceIdRef = useRef<string | null>(selectedPlaceId);
  const enableZoomRef = useRef(enableZoomInteraction);

  const [hoveredPlace, setHoveredPlace] = useState<{
    place: PlaceItem;
    x: number;
    y: number;
  } | null>(null);

  const markersGroupRef = useRef<THREE.Group | null>(null);
  const syncMarkersRef = useRef<(() => void) | null>(null);
  const targetCamZRef = useRef<number>(3.65);
  const targetRotRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    isRotatingRef.current = isRotating;
  }, [isRotating]);

  useEffect(() => {
    onSelectPlaceRef.current = onSelectPlace;
  }, [onSelectPlace]);

  useEffect(() => {
    enableZoomRef.current = enableZoomInteraction;
  }, [enableZoomInteraction]);

  useEffect(() => {
    targetViewRef.current = targetView;
    if (!targetView) return;
    targetCamZRef.current = ZOOM_DISTANCES[targetView.zoom];
    if (targetView.zoom === "global") {
      targetRotRef.current = { x: 0, y: -1.1 };
    } else {
      targetRotRef.current = {
        x: THREE.MathUtils.clamp(THREE.MathUtils.degToRad(targetView.lat), -0.95, 0.95),
        y: -THREE.MathUtils.degToRad(targetView.lng) - Math.PI / 2,
      };
    }
  }, [targetView]);

  useEffect(() => {
    placesRef.current = places;
    selectedPlaceIdRef.current = selectedPlaceId;
    syncMarkersRef.current?.();
  }, [places, selectedPlaceId]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(0, 0, 3.65);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const sunDirection = new THREE.Vector3(5, 2.2, 4).normalize();
    const sunLight = new THREE.DirectionalLight(0xfff7eb, 2.6);
    sunLight.position.copy(sunDirection).multiplyScalar(10);
    scene.add(sunLight);

    const ambientLight = new THREE.AmbientLight(0x161d29, 0.62);
    scene.add(ambientLight);

    const globeGroup = new THREE.Group();
    globeGroup.rotation.z = placesRef.current.length > 0 ? 0 : THREE.MathUtils.degToRad(23.4);
    globeGroup.rotation.y = -1.1;
    scene.add(globeGroup);

    const markersGroup = new THREE.Group();
    globeGroup.add(markersGroup);
    markersGroupRef.current = markersGroup;

    const textureLoader = new THREE.TextureLoader();

    const dayTex = textureLoader.load("/textures/earth_day.jpg");
    dayTex.colorSpace = THREE.SRGBColorSpace;
    dayTex.flipY = false;
    dayTex.anisotropy = 8;

    const bumpTex = textureLoader.load("/textures/earth_bump.jpg");
    bumpTex.flipY = false;

    const specTex = textureLoader.load("/textures/earth_spec.jpg");
    specTex.flipY = false;

    const lightsTex = textureLoader.load("/textures/earth_lights.jpg");
    lightsTex.colorSpace = THREE.SRGBColorSpace;
    lightsTex.flipY = false;

    const cloudsTex = textureLoader.load("/textures/earth_clouds.jpg");
    cloudsTex.colorSpace = THREE.SRGBColorSpace;

    const cloudsAlphaTex = textureLoader.load("/textures/earth_clouds_alpha.jpg");

    const earthMaterial = new THREE.MeshPhongMaterial({
      map: dayTex,
      bumpMap: bumpTex,
      bumpScale: 0.024,
      specularMap: specTex,
      specular: new THREE.Color(0x55708f),
      shininess: 22,
      emissiveMap: lightsTex,
      emissive: new THREE.Color(0xffd28a),
      emissiveIntensity: 0.9,
    });

    earthMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uSunDir = { value: sunDirection };
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
           varying vec3 vWorldNormal;`
        )
        .replace(
          "#include <worldpos_vertex>",
          `#include <worldpos_vertex>
           vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
           uniform vec3 uSunDir;
           varying vec3 vWorldNormal;`
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
           float sunDot = dot(normalize(vWorldNormal), normalize(uSunDir));
           float nightFactor = smoothstep(0.12, -0.25, sunDot);
           totalEmissiveRadiance *= nightFactor;`
        );
    };

    const gltfLoader = new GLTFLoader();
    gltfLoader.load(
      "/models/earth.glb",
      (gltf) => {
        const target = gltf.scene.getObjectByName("Earth") ?? gltf.scene;
        target.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            (child as THREE.Mesh).material = earthMaterial;
          }
        });
        globeGroup.add(target);
      },
      undefined,
      () => {
        const fallbackGeo = new THREE.SphereGeometry(1, 64, 64);
        globeGroup.add(new THREE.Mesh(fallbackGeo, earthMaterial));
      }
    );

    const cloudsGeo = new THREE.SphereGeometry(1.016, 64, 64);
    const cloudsMat = new THREE.MeshPhongMaterial({
      map: cloudsTex,
      alphaMap: cloudsAlphaTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const cloudsMesh = new THREE.Mesh(cloudsGeo, cloudsMat);
    globeGroup.add(cloudsMesh);

    const atmosphereGeo = new THREE.SphereGeometry(1.048, 64, 64);
    const atmosphereMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: sunDirection },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPosition.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        void main() {
          float intensity = pow(0.62 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.2);
          float sunSide = smoothstep(-0.3, 0.6, dot(normalize(vWorldPos), normalize(uSunDir)));
          vec3 skyColor = vec3(0.32, 0.56, 0.88);
          gl_FragColor = vec4(skyColor, 1.0) * intensity * (0.28 + 0.72 * sunSide);
        }
      `,
    });
    const atmosphereMesh = new THREE.Mesh(atmosphereGeo, atmosphereMat);
    scene.add(atmosphereMesh);

    // Pin geometries & materials (no neon colors: calm azure & warm terracotta)
    const pinGeo = new THREE.SphereGeometry(0.017, 16, 16);
    const hitGeo = new THREE.SphereGeometry(0.036, 12, 12);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const touristMat = new THREE.MeshBasicMaterial({ color: 0xd97706 });
    const stayMat = new THREE.MeshBasicMaterial({ color: 0x1a73e8 });
    const selectedMat = new THREE.MeshBasicMaterial({ color: 0xf5f5f4 });

    const syncMarkers = () => {
      while (markersGroup.children.length > 0) {
        markersGroup.remove(markersGroup.children[0]);
      }
      const list = placesRef.current;
      globeGroup.rotation.z = list.length > 0 ? 0 : THREE.MathUtils.degToRad(23.4);

      for (const place of list) {
        const pos = latLngToVector3(place.latitude, place.longitude, 1.022);
        const isSelected = place.id === selectedPlaceIdRef.current;
        const mat = isSelected
          ? selectedMat
          : place.category === "accommodation"
            ? stayMat
            : touristMat;

        const pin = new THREE.Mesh(pinGeo, mat);
        pin.position.copy(pos);
        if (isSelected) pin.scale.setScalar(1.45);
        pin.userData = { place };
        markersGroup.add(pin);

        const hit = new THREE.Mesh(hitGeo, hitMat);
        hit.position.copy(pos);
        hit.userData = { place };
        markersGroup.add(hit);
      }
    };

    syncMarkersRef.current = syncMarkers;
    syncMarkers();

    // Pointer drag + raycasting for place pins + wheel zoom
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let isDragging = false;
    let movedDistance = 0;
    let prevX = 0;
    let prevY = 0;
    let velX = 0;
    let velY = 0;

    const getHitPlace = (clientX: number, clientY: number): PlaceItem | null => {
      if (markersGroup.children.length === 0) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(markersGroup.children, false);
      for (const hit of hits) {
        const worldPos = new THREE.Vector3();
        hit.object.getWorldPosition(worldPos);
        // Only match pins on the front hemisphere facing the camera
        if (worldPos.z > 0.05 && hit.object.userData?.place) {
          return hit.object.userData.place as PlaceItem;
        }
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      movedDistance = 0;
      prevX = e.clientX;
      prevY = e.clientY;
      targetRotRef.current = null;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isDragging) {
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        movedDistance += Math.abs(dx) + Math.abs(dy);
        prevX = e.clientX;
        prevY = e.clientY;
        velX = dx * 0.0035;
        velY = dy * 0.0025;
        globeGroup.rotation.y += velX;
        globeGroup.rotation.x = THREE.MathUtils.clamp(
          globeGroup.rotation.x + velY,
          -0.95,
          0.95
        );
        setHoveredPlace(null);
        return;
      }

      if (onSelectPlaceRef.current && markersGroup.children.length > 0) {
        const place = getHitPlace(e.clientX, e.clientY);
        if (place) {
          const rect = container.getBoundingClientRect();
          renderer.domElement.style.cursor = "pointer";
          setHoveredPlace({
            place,
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
          });
        } else {
          renderer.domElement.style.cursor = "grab";
          setHoveredPlace(null);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isDragging && movedDistance < 6 && onSelectPlaceRef.current) {
        const place = getHitPlace(e.clientX, e.clientY);
        if (place) {
          onSelectPlaceRef.current(place);
        }
      }
      isDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (!enableZoomRef.current) return;
      e.preventDefault();
      targetCamZRef.current = THREE.MathUtils.clamp(
        targetCamZRef.current + e.deltaY * 0.0014,
        1.25,
        4.6
      );
      if (targetCamZRef.current <= 1.32 && onSelectPlaceRef.current) {
        const currentSelected = placesRef.current.find(
          (p) => p.id === selectedPlaceIdRef.current
        );
        if (currentSelected) {
          onSelectPlaceRef.current(currentSelected);
        }
      }
    };

    const domEl = renderer.domElement;
    domEl.style.touchAction = "none";
    domEl.addEventListener("pointerdown", onPointerDown);
    domEl.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);

    const resizeToContainer = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(resizeToContainer);
    resizeObserver.observe(container);
    window.addEventListener("resize", resizeToContainer);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);

      camera.position.z = THREE.MathUtils.lerp(
        camera.position.z,
        targetCamZRef.current,
        0.075
      );

      if (!isDragging) {
        if (targetRotRef.current) {
          // Shortest angular delta on Y
          let dy = targetRotRef.current.y - globeGroup.rotation.y;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          globeGroup.rotation.y += dy * 0.08;
          globeGroup.rotation.x = THREE.MathUtils.lerp(
            globeGroup.rotation.x,
            targetRotRef.current.x,
            0.08
          );
          if (Math.abs(dy) < 0.002 && Math.abs(targetRotRef.current.x - globeGroup.rotation.x) < 0.002) {
            if (targetViewRef.current?.zoom !== "global") {
              targetRotRef.current = null;
            }
          }
        } else if (isRotatingRef.current && (!targetViewRef.current || targetViewRef.current.zoom === "global")) {
          globeGroup.rotation.y += 0.00065;
          cloudsMesh.rotation.y += 0.00018;
        }

        if (Math.abs(velX) > 0.00005 || Math.abs(velY) > 0.00005) {
          globeGroup.rotation.y += velX;
          globeGroup.rotation.x = THREE.MathUtils.clamp(
            globeGroup.rotation.x + velY,
            -0.95,
            0.95
          );
          velX *= 0.93;
          velY *= 0.93;
        }
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      domEl.removeEventListener("pointerdown", onPointerDown);
      domEl.removeEventListener("wheel", onWheel);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("resize", resizeToContainer);

      dayTex.dispose();
      bumpTex.dispose();
      specTex.dispose();
      lightsTex.dispose();
      cloudsTex.dispose();
      cloudsAlphaTex.dispose();
      earthMaterial.dispose();
      cloudsGeo.dispose();
      cloudsMat.dispose();
      atmosphereGeo.dispose();
      atmosphereMat.dispose();
      pinGeo.dispose();
      hitGeo.dispose();
      hitMat.dispose();
      touristMat.dispose();
      stayMat.dispose();
      selectedMat.dispose();
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`${className} touch-none select-none cursor-grab active:cursor-grabbing bg-black`}
    >
      {hoveredPlace && (
        <div
          role="tooltip"
          style={{
            left: `${hoveredPlace.x + 12}px`,
            top: `${Math.max(12, hoveredPlace.y - 44)}px`,
          }}
          className="maps-panel pointer-events-none absolute z-20 max-w-60 rounded-xl px-3 py-2 text-left shadow-xl"
        >
          <p className="text-xs font-semibold text-[#f5f5f4]">
            {hoveredPlace.place.name}
          </p>
          <p className="text-[11px] text-[#d6d3d1]">
            {hoveredPlace.place.category === "accommodation"
              ? "Accommodation"
              : "Tourist Place"}{" "}
            · {hoveredPlace.place.city}, {hoveredPlace.place.country}
          </p>
        </div>
      )}
    </div>
  );
}
