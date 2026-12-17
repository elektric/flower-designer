import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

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
}

function fitCameraToGeometry(
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
  geo: THREE.BufferGeometry,
  preset: CameraPreset = 'iso'
) {
  geo.computeBoundingBox();
  const bbox = geo.boundingBox;
  // CAD geometry is Z-up; rotated -90° around X -> Y-up in Three.js
  const spanX = bbox ? bbox.max.x - bbox.min.x : 60;
  const spanY = bbox ? bbox.max.z - bbox.min.z : 40;
  const spanZ = bbox ? bbox.max.y - bbox.min.y : 60;
  const maxSpan = Math.max(spanX, spanY, spanZ, 30);
  const dist = Math.max(75, maxSpan * 1.65);
  const midY = bbox ? (bbox.min.z + bbox.max.z) * 0.5 : 18;

  if (preset === 'bottom') {
    controls.target.set(0, Math.min(8, midY * 0.35), 0);
    camera.position.set(0, -dist * 0.9, dist * 0.28);
  } else if (preset === 'front') {
    controls.target.set(0, midY, 0);
    camera.position.set(0, midY + dist * 0.08, dist * 1.12);
  } else if (preset === 'top') {
    controls.target.set(0, midY, 0);
    camera.position.set(0, midY + dist * 1.2, 0.01);
  } else {
    controls.target.set(0, midY, 0);
    camera.position.set(dist * 0.68, midY + dist * 0.52, dist * 0.78);
  }
  controls.update();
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
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);
  const wireMeshRef = useRef<THREE.Mesh | null>(null);
  const buildPlateGroupRef = useRef<THREE.Group | null>(null);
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

    // 3D Printer Build Plate (220mm x 220mm)
    const plateGroup = new THREE.Group();
    const plateMat = new THREE.MeshStandardMaterial({
      color: '#1b1f26',
      roughness: 0.88,
      metalness: 0.12,
      transparent: true,
      opacity: 1,
    });
    const plateMesh = new THREE.Mesh(new THREE.BoxGeometry(220, 2, 220), plateMat);
    plateMesh.position.y = -1.05;
    plateMesh.receiveShadow = true;
    plateGroup.add(plateMesh);

    const majorGrid = new THREE.GridHelper(220, 22, '#3a4250', '#252b35');
    majorGrid.position.y = 0.02;
    plateGroup.add(majorGrid);

    // Subtle front-edge axis accent bar so user knows printer orientation
    const frontEdgeGeo = new THREE.BoxGeometry(220, 0.4, 1.2);
    const frontEdgeMat = new THREE.MeshBasicMaterial({ color: '#d97b66', transparent: true, opacity: 0.5 });
    const frontEdge = new THREE.Mesh(frontEdgeGeo, frontEdgeMat);
    frontEdge.position.set(0, 0.05, 110);
    plateGroup.add(frontEdge);

    // Soft shadow catcher on build plate surface
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(220, 220),
      new THREE.ShadowMaterial({ opacity: 0.34 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.03;
    shadowPlane.receiveShadow = true;
    plateGroup.add(shadowPlane);

    scene.add(plateGroup);
    buildPlateGroupRef.current = plateGroup;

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
      plateMat.dispose();
      frontEdgeGeo.dispose();
      frontEdgeMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update geometry when parametric flower regenerates
  useEffect(() => {
    if (meshRef.current) {
      meshRef.current.geometry = geometry;
    }
    if (wireMeshRef.current) {
      wireMeshRef.current.geometry = geometry;
    }
  }, [geometry]);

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

  // Update build plate visibility
  useEffect(() => {
    if (buildPlateGroupRef.current) {
      buildPlateGroupRef.current.visible = showBuildPlate;
    }
  }, [showBuildPlate]);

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
