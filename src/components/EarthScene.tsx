"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

interface EarthSceneProps {
  isRotating: boolean;
}

export default function EarthScene({ isRotating }: EarthSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const isRotatingRef = useRef(isRotating);

  useEffect(() => {
    isRotatingRef.current = isRotating;
  }, [isRotating]);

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

    // Natural sunlight & soft space fill
    const sunDirection = new THREE.Vector3(5, 2.2, 4).normalize();
    const sunLight = new THREE.DirectionalLight(0xfff7eb, 2.6);
    sunLight.position.copy(sunDirection).multiplyScalar(10);
    scene.add(sunLight);

    const ambientLight = new THREE.AmbientLight(0x161d29, 0.55);
    scene.add(ambientLight);

    const globeGroup = new THREE.Group();
    // Slight axial tilt matching Earth's 23.4° obliquity
    globeGroup.rotation.z = THREE.MathUtils.degToRad(23.4);
    globeGroup.rotation.y = -1.1;
    scene.add(globeGroup);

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

    // Realistic Earth material matching 10k Planet Earth.blend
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

    let earthMesh: THREE.Object3D | null = null;
    const gltfLoader = new GLTFLoader();
    gltfLoader.load(
      "/models/earth.glb",
      (gltf) => {
        const target = gltf.scene.getObjectByName("Earth") ?? gltf.scene;
        earthMesh = target;
        earthMesh.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.material = earthMaterial;
          }
        });
        globeGroup.add(earthMesh);
      },
      undefined,
      () => {
        // Fallback sphere if GLB fails to load
        const fallbackGeo = new THREE.SphereGeometry(1, 64, 64);
        earthMesh = new THREE.Mesh(fallbackGeo, earthMaterial);
        globeGroup.add(earthMesh);
      }
    );

    // Cloud layer from Blender textures
    const cloudsGeo = new THREE.SphereGeometry(1.016, 64, 64);
    const cloudsMat = new THREE.MeshPhongMaterial({
      map: cloudsTex,
      alphaMap: cloudsAlphaTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const cloudsMesh = new THREE.Mesh(cloudsGeo, cloudsMat);
    globeGroup.add(cloudsMesh);

    // Subtle natural Rayleigh atmosphere rim (no neon)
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

    // Subtle drag-to-spin interaction
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let velX = 0;
    let velY = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      prevX = e.clientX;
      prevY = e.clientY;
      velX = dx * 0.0035;
      velY = dy * 0.0025;
      globeGroup.rotation.y += velX;
      globeGroup.rotation.x = THREE.MathUtils.clamp(
        globeGroup.rotation.x + velY,
        -0.5,
        0.5
      );
    };

    const onPointerUp = () => {
      isDragging = false;
    };

    const domEl = renderer.domElement;
    domEl.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!isDragging) {
        if (isRotatingRef.current) {
          globeGroup.rotation.y += 0.00065;
          cloudsMesh.rotation.y += 0.00018;
        }
        if (Math.abs(velX) > 0.00005 || Math.abs(velY) > 0.00005) {
          globeGroup.rotation.y += velX;
          globeGroup.rotation.x = THREE.MathUtils.clamp(
            globeGroup.rotation.x + velY,
            -0.5,
            0.5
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
      domEl.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("resize", onResize);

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
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 h-full w-full cursor-grab active:cursor-grabbing bg-black"
    />
  );
}
