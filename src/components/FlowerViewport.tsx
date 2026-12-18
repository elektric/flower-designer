import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildHeightRuler } from '../utils/viewportGuides';
import { useThreeViewport } from '../hooks/useThreeViewport';

export type ViewMode = 'shaded' | 'overhang';
export type CameraPreset = 'iso' | 'front' | 'top' | 'bottom';

interface FlowerViewportProps {
  geometry: THREE.BufferGeometry;
  filamentColor: string;
  viewMode: ViewMode;
  showWireframe: boolean;
  autoRotate: boolean;
  showBuildPlate: boolean;
  cameraRequest: { preset: CameraPreset; seq: number } | null;
  designerKey?: string;
  bedSizeMm?: number;
  previewGeometry?: THREE.BufferGeometry;
  previewColor?: string;
  previewPosition?: [number, number, number];
  previewRotation?: [number, number, number];
}

function hasNonEmptyBounds(geo: THREE.BufferGeometry): boolean {
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  if (!b) return false;
  return b.max.x - b.min.x > 0.1 || b.max.y - b.min.y > 0.1 || b.max.z - b.min.z > 0.1;
}

function fitCameraToGeometry(
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
  geo: THREE.BufferGeometry,
  preset: CameraPreset = 'iso'
) {
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  const bbox = geo.boundingBox;
  const sphere = geo.boundingSphere;
  // CAD geometry is Z-up; rotated -90° around X -> Y-up in Three.js
  const spanX = bbox ? bbox.max.x - bbox.min.x : 60;
  const spanY = bbox ? bbox.max.z - bbox.min.z : 40;
  const spanZ = bbox ? bbox.max.y - bbox.min.y : 60;
  const radius = sphere ? sphere.radius : Math.max(spanX, spanY, spanZ) * 0.55;
  const halfFovRad = (camera.fov * 0.5 * Math.PI) / 180;
  const aspectFactor = Math.min(1, camera.aspect || 1);
  const fitDist = (radius / (Math.sin(halfFovRad) * aspectFactor)) * 1.4;
  const dist = Math.max(115, fitDist);
  const midX = bbox ? (bbox.min.x + bbox.max.x) * 0.5 : 0;
  const midY = bbox ? (bbox.min.z + bbox.max.z) * 0.5 : 18;
  const midZ = bbox ? -(bbox.min.y + bbox.max.y) * 0.5 : 0;

  if (preset === 'bottom') {
    controls.target.set(midX, Math.min(8, midY * 0.35), midZ);
    camera.position.set(midX, -dist * 0.85, midZ + dist * 0.32);
  } else if (preset === 'front') {
    controls.target.set(midX, midY, midZ);
    camera.position.set(midX, midY + dist * 0.08, midZ + dist);
  } else if (preset === 'top') {
    controls.target.set(midX, midY, midZ);
    camera.position.set(midX, midY + dist * 1.05, midZ + 0.01);
  } else {
    controls.target.set(midX, midY, midZ);
    camera.position.set(midX + dist * 0.62, midY + dist * 0.45, midZ + dist * 0.72);
  }
  camera.updateProjectionMatrix();
  const prevDamp = controls.enableDamping;
  controls.enableDamping = false;
  controls.update();
  controls.enableDamping = prevDamp;
}

export const FlowerViewport: React.FC<FlowerViewportProps> = ({
  geometry,
  filamentColor,
  viewMode,
  showWireframe,
  autoRotate,
  showBuildPlate,
  cameraRequest,
  designerKey = 'default',
  bedSizeMm = 220,
  previewGeometry,
  previewColor = '#d66d84',
  previewPosition = [0, 0, 0],
  previewRotation = [0, 0, 0],
}) => {
  const meshRef = useRef<THREE.Mesh | null>(null);
  const wireMeshRef = useRef<THREE.Mesh | null>(null);
  const previewMeshRef = useRef<THREE.Mesh | null>(null);
  const previewMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const shadedMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const overhangMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const geometryRef = useRef(geometry);
  geometryRef.current = geometry;
  const userInteractedRef = useRef(false);
  const pendingFitRef = useRef(true);

  const {
    containerRef,
    cameraRef,
    controlsRef,
    rulerGroupRef,
    requestRender,
  } = useThreeViewport({
    backgroundColor: '#13161b',
    camera: {
      fov: 40,
      near: 0.5,
      far: 1200,
      initialPosition: [78, 66, 86],
    },
    controls: {
      dampingFactor: 0.06,
      minDistance: 24,
      maxDistance: 900,
      target: [0, 18, 0],
      autoRotateSpeed: 1.1,
    },
    lighting: {
      hemisphere: { skyColor: '#eef4ff', groundColor: '#2b303a', intensity: 0.9 },
      key: {
        color: '#fff8ee',
        intensity: 1.65,
        position: [75, 130, 85],
        shadowFrustum: 110,
        shadowNear: 20,
        shadowFar: 360,
      },
      fill: { color: '#b7d2f2', intensity: 0.65, position: [-90, 55, -60] },
      rim: { color: '#ffd7b5', intensity: 0.45, position: [0, 40, -110] },
    },
    bedSizeMm,
    showBuildPlate,
    autoRotate,
    useShadowPlane: true,
    isCameraBelow: (camera) => camera.position.y < -0.5,
    onInit: ({ scene, camera, controls }) => {
      controls.addEventListener('start', () => {
        userInteractedRef.current = true;
      });
      if (hasNonEmptyBounds(geometryRef.current)) {
        fitCameraToGeometry(camera, controls, geometryRef.current, 'iso');
        pendingFitRef.current = false;
      } else {
        pendingFitRef.current = true;
      }

      const shadedMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(filamentColor),
        roughness: 0.42,
        metalness: 0.06,
        side: THREE.FrontSide,
      });
      shadedMatRef.current = shadedMat;

      const overhangMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.5,
        metalness: 0.05,
        side: THREE.FrontSide,
      });
      overhangMatRef.current = overhangMat;

      // Flower Mesh (Z-up geometry rotated -90° around X so Z-up maps to Y-up on build plate)
      const flowerMesh = new THREE.Mesh(geometry, shadedMat);
      flowerMesh.rotation.x = -Math.PI / 2;
      flowerMesh.castShadow = true;
      flowerMesh.receiveShadow = true;
      scene.add(flowerMesh);
      meshRef.current = flowerMesh;

      const wireMat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        wireframe: true,
        transparent: true,
        opacity: 0.16,
        depthTest: true,
      });
      const wireMesh = new THREE.Mesh(geometry, wireMat);
      wireMesh.rotation.x = -Math.PI / 2;
      wireMesh.visible = false;
      scene.add(wireMesh);
      wireMeshRef.current = wireMesh;

      const previewRoot = new THREE.Group();
      previewRoot.rotation.x = -Math.PI / 2;
      scene.add(previewRoot);

      const previewMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(previewColor),
        roughness: 0.45,
        metalness: 0.04,
        transparent: true,
        opacity: 0.58,
        depthWrite: true,
      });
      previewMatRef.current = previewMat;

      const previewMesh = new THREE.Mesh(previewGeometry ?? geometry, previewMat);
      previewMesh.visible = Boolean(previewGeometry);
      previewMesh.position.set(...previewPosition);
      previewMesh.rotation.set(...previewRotation);
      previewRoot.add(previewMesh);
      previewMeshRef.current = previewMesh;

      return () => {
        shadedMat.dispose();
        overhangMat.dispose();
        wireMat.dispose();
        previewMat.dispose();
      };
    },
  });

  // Update geometry and height ruler when parametric model regenerates
  useEffect(() => {
    if (meshRef.current) {
      meshRef.current.geometry = geometry;
    }
    if (wireMeshRef.current) {
      wireMeshRef.current.geometry = geometry;
    }
    if (rulerGroupRef.current) {
      geometry.computeBoundingBox();
      const b = geometry.boundingBox;
      const objH = b ? b.max.z - b.min.z : 40;
      const minX = b ? b.min.x : -30;
      const bounds = b
        ? { minX: b.min.x, maxX: b.max.x, minZ: -b.max.y, maxZ: -b.min.y }
        : undefined;
      buildHeightRuler(rulerGroupRef.current, objH, minX - 16, bounds);
    }
    if (
      pendingFitRef.current &&
      !userInteractedRef.current &&
      cameraRef.current &&
      controlsRef.current &&
      hasNonEmptyBounds(geometry)
    ) {
      fitCameraToGeometry(cameraRef.current, controlsRef.current, geometry, 'iso');
      pendingFitRef.current = false;
    }
    requestRender();
  }, [geometry, cameraRef, controlsRef, rulerGroupRef, requestRender]);

  // Update optional preview mesh (e.g. flower preview on stem view)
  useEffect(() => {
    if (previewMeshRef.current) {
      if (previewGeometry) {
        previewMeshRef.current.geometry = previewGeometry;
        previewMeshRef.current.visible = true;
        previewMeshRef.current.position.set(...previewPosition);
        previewMeshRef.current.rotation.set(...previewRotation);
      } else {
        previewMeshRef.current.visible = false;
      }
    }
    if (previewMatRef.current && previewColor) {
      previewMatRef.current.color.set(previewColor);
    }
    requestRender();
  }, [previewGeometry, previewColor, previewPosition, previewRotation, requestRender]);

  // Update filament color
  useEffect(() => {
    if (shadedMatRef.current) {
      shadedMatRef.current.color.set(filamentColor);
      requestRender();
    }
  }, [filamentColor, requestRender]);

  // Update shaded vs overhang heatmap mode
  useEffect(() => {
    if (meshRef.current && shadedMatRef.current && overhangMatRef.current) {
      meshRef.current.material = viewMode === 'overhang' ? overhangMatRef.current : shadedMatRef.current;
      requestRender();
    }
  }, [viewMode, requestRender]);

  // Update wireframe visibility
  useEffect(() => {
    if (wireMeshRef.current) {
      wireMeshRef.current.visible = showWireframe;
      requestRender();
    }
  }, [showWireframe, requestRender]);

  // Re-fit camera only when switching between designers (not when editing sliders)
  useEffect(() => {
    userInteractedRef.current = false;
    if (cameraRef.current && controlsRef.current && hasNonEmptyBounds(geometryRef.current)) {
      fitCameraToGeometry(cameraRef.current, controlsRef.current, geometryRef.current, 'iso');
      pendingFitRef.current = false;
      requestRender();
    } else {
      pendingFitRef.current = true;
    }
  }, [designerKey, cameraRef, controlsRef, requestRender]);

  // Handle camera preset requests (does not re-run when geometry changes)
  useEffect(() => {
    if (!cameraRequest || !cameraRef.current || !controlsRef.current) return;
    fitCameraToGeometry(
      cameraRef.current,
      controlsRef.current,
      geometryRef.current,
      cameraRequest.preset
    );
    requestRender();
  }, [cameraRequest]);

  return <div ref={containerRef} className="viewport-canvas-host" />;
};
