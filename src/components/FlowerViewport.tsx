import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  buildHeightRuler,
  buildPlateWithMarkings,
  disposeGroupResources,
} from '../utils/viewportGuides';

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
  const fitDist = (radius / (Math.sin(halfFovRad) * aspectFactor)) * 1.22;
  const dist = Math.max(95, fitDist);
  const midY = bbox ? (bbox.min.z + bbox.max.z) * 0.5 : 18;

  if (preset === 'bottom') {
    controls.target.set(0, Math.min(8, midY * 0.35), 0);
    camera.position.set(0, -dist * 0.85, dist * 0.32);
  } else if (preset === 'front') {
    controls.target.set(0, midY, 0);
    camera.position.set(0, midY + dist * 0.08, dist);
  } else if (preset === 'top') {
    controls.target.set(0, midY, 0);
    camera.position.set(0, midY + dist * 1.05, 0.01);
  } else {
    controls.target.set(0, midY, 0);
    camera.position.set(dist * 0.62, midY + dist * 0.45, dist * 0.72);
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
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);
  const wireMeshRef = useRef<THREE.Mesh | null>(null);
  const previewMeshRef = useRef<THREE.Mesh | null>(null);
  const previewMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const buildPlateGroupRef = useRef<THREE.Group | null>(null);
  const plateMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const shadowPlaneRef = useRef<THREE.Mesh | null>(null);
  const rulerGroupRef = useRef<THREE.Group | null>(null);
  const shadedMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const overhangMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const autoRotateRef = useRef(autoRotate);
  const geometryRef = useRef(geometry);
  geometryRef.current = geometry;

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  // Initialize Three.js scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#13161b');
    sceneRef.current = scene;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 1200);
    camera.position.set(78, 66, 86);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 24;
    controls.maxDistance = 900;
    controls.target.set(0, 18, 0);
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 1.1;
    fitCameraToGeometry(camera, controls, geometryRef.current, 'iso');
    controlsRef.current = controls;

    // Studio lighting rig
    const hemiLight = new THREE.HemisphereLight('#eef4ff', '#2b303a', 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff8ee', 1.65);
    keyLight.position.set(75, 130, 85);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 20;
    keyLight.shadow.camera.far = 360;
    const d = 110;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#b7d2f2', 0.65);
    fillLight.position.set(-90, 55, -60);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#ffd7b5', 0.45);
    rimLight.position.set(0, 40, -110);
    scene.add(rimLight);

    // 3D Printer Build Plate with Width & Length Markings
    const plateGroup = new THREE.Group();
    const plateMat = new THREE.MeshStandardMaterial({
      color: '#1b1f26',
      roughness: 0.88,
      metalness: 0.12,
      transparent: true,
      opacity: 1,
    });
    plateMatRef.current = plateMat;

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(bedSizeMm, bedSizeMm),
      new THREE.ShadowMaterial({ opacity: 0.34 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.03;
    shadowPlane.receiveShadow = true;
    shadowPlaneRef.current = shadowPlane;

    buildPlateWithMarkings(plateGroup, bedSizeMm, plateMat, shadowPlane);
    scene.add(plateGroup);
    buildPlateGroupRef.current = plateGroup;

    // 3D Vertical Height Ruler
    const rulerGroup = new THREE.Group();
    scene.add(rulerGroup);
    rulerGroupRef.current = rulerGroup;

    // Materials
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

    // Flower Mesh (Z-up geometry rotated -90° around X so Z-up maps to Y-up on build plate!)
    const flowerMesh = new THREE.Mesh(geometry, shadedMat);
    flowerMesh.rotation.x = -Math.PI / 2;
    flowerMesh.castShadow = true;
    flowerMesh.receiveShadow = true;
    scene.add(flowerMesh);
    meshRef.current = flowerMesh;

    // Optional wireframe overlay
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

    // Optional ghost/preview mesh (e.g., flower preview on stem view) in CAD Z-up space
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

    // Resize observer
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      // Make build plate transparent when viewing from below so bottom sockets are visible
      const fromBelow = camera.position.y < -0.5;
      plateMat.opacity = fromBelow ? 0.08 : 1;
      plateMat.depthWrite = !fromBelow;
      shadowPlane.visible = !fromBelow;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.dispose();
      shadedMat.dispose();
      overhangMat.dispose();
      wireMat.dispose();
      previewMat.dispose();
      plateMat.dispose();
      disposeGroupResources(plateGroup);
      disposeGroupResources(rulerGroup);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
  }, [geometry]);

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
  }, [previewGeometry, previewColor, previewPosition, previewRotation]);

  // Update filament color
  useEffect(() => {
    if (shadedMatRef.current) {
      shadedMatRef.current.color.set(filamentColor);
    }
  }, [filamentColor]);

  // Update shaded vs overhang heatmap mode
  useEffect(() => {
    if (meshRef.current && shadedMatRef.current && overhangMatRef.current) {
      meshRef.current.material = viewMode === 'overhang' ? overhangMatRef.current : shadedMatRef.current;
    }
  }, [viewMode]);

  // Update wireframe visibility
  useEffect(() => {
    if (wireMeshRef.current) {
      wireMeshRef.current.visible = showWireframe;
    }
  }, [showWireframe]);

  // Update build plate visibility and bed size markings
  useEffect(() => {
    if (buildPlateGroupRef.current && plateMatRef.current && shadowPlaneRef.current) {
      buildPlateGroupRef.current.visible = showBuildPlate;
      buildPlateWithMarkings(
        buildPlateGroupRef.current,
        bedSizeMm,
        plateMatRef.current,
        shadowPlaneRef.current
      );
    }
    if (rulerGroupRef.current) {
      rulerGroupRef.current.visible = showBuildPlate;
    }
  }, [showBuildPlate, bedSizeMm]);

  // Re-fit camera only when switching between designers (not when editing sliders)
  useEffect(() => {
    if (cameraRef.current && controlsRef.current) {
      fitCameraToGeometry(cameraRef.current, controlsRef.current, geometryRef.current, 'iso');
    }
  }, [designerKey]);

  // Handle camera preset requests (does not re-run when geometry changes)
  useEffect(() => {
    if (!cameraRequest || !cameraRef.current || !controlsRef.current) return;
    fitCameraToGeometry(
      cameraRef.current,
      controlsRef.current,
      geometryRef.current,
      cameraRequest.preset
    );
  }, [cameraRequest]);

  return <div ref={containerRef} className="viewport-canvas-host" />;
};
