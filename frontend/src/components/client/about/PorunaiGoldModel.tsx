"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

interface PorunaiGoldModelProps {
  modelUrl: string;
  isHiddenByReveal: boolean;
  onReady: () => void;
  onError: () => void;
}

export default function PorunaiGoldModel({
  modelUrl,
  isHiddenByReveal,
  onReady,
  onError,
}: PorunaiGoldModelProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const pointerTarget = useRef({ x: 0, y: 0 });
  const hiddenRef = useRef(isHiddenByReveal);

  useEffect(() => {
    hiddenRef.current = isHiddenByReveal;
  }, [isHiddenByReveal]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !modelUrl) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let pmrem: THREE.PMREMGenerator | null = null;
    let envRT: THREE.WebGLRenderTarget | null = null;
    let rafId = 0;
    let disposed = false;
    let inView = true;

    try {
      const testCanvas = document.createElement("canvas");
      const gl = testCanvas.getContext("webgl2") || testCanvas.getContext("webgl");
      if (!gl) {
        onError();
        return;
      }

      const scene = new THREE.Scene();
      const width = host.clientWidth || 320;
      const height = host.clientHeight || 320;

      const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 50);
      camera.position.set(0, 0.12, 3.6);

      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setSize(width, height);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      host.innerHTML = "";
      host.appendChild(renderer.domElement);

      pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      roomEnv.dispose();

      const keyLight = new THREE.DirectionalLight(0xfff4d2, 1.15);
      keyLight.position.set(2.5, 3.2, 4);
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xf5c724, 0.45);
      rimLight.position.set(-2.5, 1.5, -2);
      scene.add(rimLight);

      const ambient = new THREE.AmbientLight(0xffffff, 0.35);
      scene.add(ambient);

      const rootGroup = new THREE.Group();
      scene.add(rootGroup);

      const loader = new GLTFLoader();
      loader.load(
        modelUrl,
        (gltf) => {
          if (disposed) return;
          const model = gltf.scene;
          const box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);

          const maxDim = Math.max(size.x, size.y, size.z) || 1;
          const scale = 1.85 / maxDim;
          model.scale.setScalar(scale);
          model.position.sub(center.multiplyScalar(scale));

          model.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh;
              const mat = mesh.material as THREE.MeshStandardMaterial | undefined;
              if (mat && mat.isMeshStandardMaterial) {
                mat.metalness = Math.min(0.92, Math.max(0.75, mat.metalness ?? 0.85));
                mat.roughness = Math.min(0.38, Math.max(0.18, mat.roughness ?? 0.25));
                mat.envMapIntensity = 0.85;
              }
            }
          });

          rootGroup.add(model);
          onReady();
        },
        undefined,
        () => {
          if (!disposed) onError();
        }
      );

      const observer = new IntersectionObserver(
        (entries) => {
          inView = entries[0]?.isIntersecting ?? true;
        },
        { threshold: 0.05 }
      );
      observer.observe(host);

      const handleResize = () => {
        if (!host || !renderer) return;
        const w = host.clientWidth || 320;
        const h = host.clientHeight || 320;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener("resize", handleResize);

      let t = 0;
      const tick = () => {
        if (disposed) return;
        rafId = window.requestAnimationFrame(tick);
        if (!inView || document.hidden || hiddenRef.current) return;

        t += 0.014;
        const idleY = Math.sin(t) * 0.08;
        const targetY = idleY + pointerTarget.current.x * 0.16;
        const targetX = pointerTarget.current.y * 0.1;

        rootGroup.rotation.y += (targetY - rootGroup.rotation.y) * 0.07;
        rootGroup.rotation.x += (targetX - rootGroup.rotation.x) * 0.07;
        renderer?.render(scene, camera);
      };
      rafId = window.requestAnimationFrame(tick);

      return () => {
        disposed = true;
        window.cancelAnimationFrame(rafId);
        window.removeEventListener("resize", handleResize);
        observer.disconnect();
        scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry) mesh.geometry.dispose();
          if (mesh.material) {
            if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
            else mesh.material.dispose();
          }
        });
        envRT?.dispose();
        pmrem?.dispose();
        renderer?.dispose();
      };
    } catch {
      onError();
    }
  }, [modelUrl, onReady, onError]);

  return (
    <div
      ref={hostRef}
      className="w-full h-full cursor-grab active:cursor-grabbing"
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        pointerTarget.current = {
          x: ((e.clientX - rect.left) / rect.width - 0.5) * 2,
          y: ((e.clientY - rect.top) / rect.height - 0.5) * 2,
        };
      }}
      onPointerLeave={() => {
        pointerTarget.current = { x: 0, y: 0 };
      }}
    />
  );
}
