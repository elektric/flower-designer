import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BouquetPlacement, PrintPlatePart } from '../geometry/bouquetComposer';
import { BouquetViewMode } from '../types/studio';
import { CameraPreset } from './FlowerViewport';
import {
  buildHeightRuler,
  buildPlateWithMarkings,
  disposeGroupResources,
} from '../utils/viewportGuides';

interface BouquetViewportProps {
  flowerGeometries: THREE.BufferGeometry[];
  flowerColors: string[];
  uprightStemGeometry: THREE.BufferGeometry;
  vaseGeometry: THREE.BufferGeometry;
  stemColor: string;
  vaseColor: string;
  placements: BouquetPlacement[];
  bouquetViewMode: BouquetViewMode;
  printPlateParts: PrintPlatePart[];
  showBuildPlate: boolean;
  bedSizeMm: number;
  autoRotate: boolean;
  cameraRequest: { preset: CameraPreset; seq: number } | null;
}

function fitBouquetCamera(
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
  group: THREE.Group,
  preset: CameraPreset = 'iso'
) {
  const box = new THREE.Box3().setFromObject(group);
  if (box.isEmpty()) return;
  const center = box.getCenter(new THREE.Vector3());
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const halfFovRad = (camera.fov * 0.5 * Math.PI) / 180;
  const aspectFactor = Math.min(1, camera.aspect || 1);
  const dist = Math.max(140, (sphere.radius / (Math.sin(halfFovRad) * aspectFactor)) * 1.22);

  if (preset === 'bottom') {
    controls.target.set(center.x, Math.min(12, center.y * 0.25), center.z);
    camera.position.set(center.x, -dist * 0.82, center.z + dist * 0.34);
  } else if (preset === 'front') {
    controls.target.copy(center);
    camera.position.set(center.x, center.y + dist * 0.08, center.z + dist);
  } else if (preset === 'top') {
    controls.target.copy(center);
    camera.position.set(center.x, center.y + dist * 1.08, center.z + 0.01);
  } else {
    controls.target.copy(center);
    camera.position.set(center.x + dist * 0.62, center.y + dist * 0.42, center.z + dist * 0.72);
  }
  camera.updateProjectionMatrix();
  const prevDamp = controls.enableDamping;
  controls.enableDamping = false;
  controls.update();
  controls.enableDamping = prevDamp;
}

export const BouquetViewport: React.FC<BouquetViewportProps> = ({
  flowerGeometries,
  flowerColors,
  uprightStemGeometry,
  vaseGeometry,
  stemColor,
  vaseColor,
  placements,
  bouquetViewMode,
  printPlateParts,
  showBuildPlate,
  bedSizeMm,
  autoRotate,
  cameraRequest,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const groupRef = useRef<THREE.Group | null>(null);
  const gridRef = useRef<THREE.Group | null>(null);
  const plateMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const rulerRef = useRef<THREE.Group | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const lastViewModeRef = useRef<BouquetViewMode | null>(null);
  const initialCamSeqRef = useRef<number | null>(cameraRequest?.seq ?? null);
  const userInteractedRef = useRef(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0f1216');

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const camera = new THREE.PerspectiveCamera(40, width / height, 1, 3000);
    camera.position.set(190, 175, 230);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.target.set(0, 100, 0);
    controls.minDistance = 40;
    controls.maxDistance = 1200;
    controls.maxPolarAngle = Math.PI * 0.92;
    controls.addEventListener('start', () => {
      userInteractedRef.current = true;
    });
    controls.update();
    controlsRef.current = controls;

    scene.add(new THREE.HemisphereLight('#f8fafc', '#1e293b', 0.85));
    const keyLight = new THREE.DirectionalLight('#fff7ed', 1.75);
    keyLight.position.set(160, 320, 140);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#bae6fd', 0.75);
    rimLight.position.set(-160, 180, -150);
    scene.add(rimLight);

    const plateGroup = new THREE.Group();
    const plateMat = new THREE.MeshStandardMaterial({
      color: '#1b1f26',
      roughness: 0.88,
      metalness: 0.12,
      transparent: true,
      opacity: 1,
    });
    plateMatRef.current = plateMat;
    buildPlateWithMarkings(plateGroup, bedSizeMm, plateMat);
    scene.add(plateGroup);
    gridRef.current = plateGroup;

    const rulerGroup = new THREE.Group();
    scene.add(rulerGroup);
    rulerRef.current = rulerGroup;

    const bouquetGroup = new THREE.Group();
    bouquetGroup.rotation.x = -Math.PI / 2;
    scene.add(bouquetGroup);
    groupRef.current = bouquetGroup;

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      const fromBelow = camera.position.y < -0.5;
      plateMat.opacity = fromBelow ? 0.08 : 1;
      plateMat.depthWrite = !fromBelow;
      renderer.render(scene, camera);
    };
    animate();

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        if (!userInteractedRef.current && groupRef.current && groupRef.current.children.length > 0) {
          fitBouquetCamera(camera, controls, groupRef.current, 'iso');
        }
      }
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      controls.dispose();
      plateMat.dispose();
      disposeGroupResources(plateGroup);
      disposeGroupResources(rulerGroup);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    const group = groupRef.current;
    if (!group) return;

    while (group.children.length > 0) {
      const child = group.children[0] as THREE.Mesh;
      if (child.material && !Array.isArray(child.material)) {
        child.material.dispose();
      }
      group.remove(child);
    }

    if (bouquetViewMode === 'print_plate') {
      for (const part of printPlateParts) {
        const mat = new THREE.MeshStandardMaterial({
          color: part.colorHex,
          roughness: 0.45,
          metalness: 0.04,
        });
        const mesh = new THREE.Mesh(part.geometry, mat);
        mesh.applyMatrix4(part.matrix);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
    } else {
      const vaseMat = new THREE.MeshStandardMaterial({
        color: vaseColor,
        roughness: 0.44,
        metalness: 0.04,
      });
      const vaseMesh = new THREE.Mesh(vaseGeometry, vaseMat);
      vaseMesh.castShadow = true;
      vaseMesh.receiveShadow = true;
      group.add(vaseMesh);

      const stemMat = new THREE.MeshStandardMaterial({
        color: stemColor,
        roughness: 0.5,
        metalness: 0.02,
      });

      placements.forEach((p, idx) => {
        const stemMesh = new THREE.Mesh(uprightStemGeometry, stemMat);
        stemMesh.applyMatrix4(p.stemMatrix);
        stemMesh.castShadow = true;
        stemMesh.receiveShadow = true;
        group.add(stemMesh);

        const flowerGeo = flowerGeometries[idx] ?? flowerGeometries[0];
        const flowerColor = flowerColors[idx] ?? flowerColors[0];
        const flowerMat = new THREE.MeshStandardMaterial({
          color: flowerColor,
          roughness: 0.44,
          metalness: 0.04,
        });
        const flowerMesh = new THREE.Mesh(flowerGeo, flowerMat);
        flowerMesh.applyMatrix4(p.flowerMatrix);
        flowerMesh.castShadow = true;
        flowerMesh.receiveShadow = true;
        group.add(flowerMesh);
      });
    }

    if (rulerRef.current) {
      const box = new THREE.Box3().setFromObject(group);
      if (!box.isEmpty()) {
        buildHeightRuler(rulerRef.current, box.max.y, box.min.x - 16, {
          minX: box.min.x,
          maxX: box.max.x,
          minZ: box.min.z,
          maxZ: box.max.z,
        });
      }
    }

    if (lastViewModeRef.current !== bouquetViewMode && controlsRef.current && cameraRef.current) {
      if (containerRef.current && containerRef.current.clientWidth > 0 && containerRef.current.clientHeight > 0) {
        cameraRef.current.aspect =
          containerRef.current.clientWidth / containerRef.current.clientHeight;
        cameraRef.current.updateProjectionMatrix();
      }
      fitBouquetCamera(cameraRef.current, controlsRef.current, group, 'iso');
      lastViewModeRef.current = bouquetViewMode;
    }
  }, [
    flowerGeometries,
    flowerColors,
    uprightStemGeometry,
    vaseGeometry,
    stemColor,
    vaseColor,
    placements,
    bouquetViewMode,
    printPlateParts,
  ]);

  useEffect(() => {
    if (gridRef.current && plateMatRef.current) {
      gridRef.current.visible = showBuildPlate;
      buildPlateWithMarkings(gridRef.current, bedSizeMm, plateMatRef.current);
    }
    if (rulerRef.current) {
      rulerRef.current.visible = showBuildPlate;
    }
  }, [showBuildPlate, bedSizeMm]);

  useEffect(() => {
    if (controlsRef.current) controlsRef.current.autoRotate = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    if (!cameraRequest || !cameraRef.current || !controlsRef.current || !groupRef.current) return;
    if (initialCamSeqRef.current !== null && cameraRequest.seq === initialCamSeqRef.current) {
      initialCamSeqRef.current = null;
      return;
    }
    initialCamSeqRef.current = null;
    fitBouquetCamera(cameraRef.current, controlsRef.current, groupRef.current, cameraRequest.preset);
  }, [cameraRequest]);

  return <div ref={containerRef} className="viewport-canvas-host" />;
};
