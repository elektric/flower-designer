import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BouquetPlacement, PrintPlatePart } from '../geometry/bouquetComposer';
import { BouquetViewMode } from '../types/studio';
import { CameraPreset } from './FlowerViewport';
import { buildHeightRuler } from '../utils/viewportGuides';
import { useThreeViewport } from '../hooks/useThreeViewport';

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
  const groupRef = useRef<THREE.Group | null>(null);
  const lastViewModeRef = useRef<BouquetViewMode | null>(null);
  const initialCamSeqRef = useRef<number | null>(cameraRequest?.seq ?? null);
  const userInteractedRef = useRef(false);

  const {
    containerRef,
    cameraRef,
    controlsRef,
    rulerGroupRef,
    requestRender,
  } = useThreeViewport({
    backgroundColor: '#0f1216',
    camera: {
      fov: 40,
      near: 1,
      far: 3000,
      initialPosition: [190, 175, 230],
    },
    controls: {
      dampingFactor: 0.07,
      minDistance: 40,
      maxDistance: 1200,
      maxPolarAngle: Math.PI * 0.92,
      target: [0, 100, 0],
    },
    lighting: {
      hemisphere: { skyColor: '#f8fafc', groundColor: '#1e293b', intensity: 0.85 },
      key: {
        color: '#fff7ed',
        intensity: 1.75,
        position: [160, 320, 140],
        shadowFrustum: 220,
        shadowNear: 20,
        shadowFar: 800,
      },
      fill: null,
      rim: { color: '#bae6fd', intensity: 0.75, position: [-160, 180, -150] },
    },
    bedSizeMm,
    showBuildPlate,
    autoRotate,
    useShadowPlane: false,
    isCameraBelow: (camera) => camera.position.y < -0.5,
    onControlsStart: () => {
      userInteractedRef.current = true;
    },
    onResize: ({ camera, controls }) => {
      if (!userInteractedRef.current && groupRef.current && groupRef.current.children.length > 0) {
        fitBouquetCamera(camera, controls, groupRef.current, 'iso');
      }
    },
    onInit: ({ scene }) => {
      const bouquetGroup = new THREE.Group();
      bouquetGroup.rotation.x = -Math.PI / 2;
      scene.add(bouquetGroup);
      groupRef.current = bouquetGroup;

      return () => {
        clearBouquetGroup(bouquetGroup);
      };
    },
  });

  useEffect(() => {
    const group = groupRef.current;
    if (!group) return;

    clearBouquetGroup(group);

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

    if (rulerGroupRef.current) {
      const box = new THREE.Box3().setFromObject(group);
      if (!box.isEmpty()) {
        buildHeightRuler(rulerGroupRef.current, box.max.y, box.min.x - 16, {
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

    requestRender();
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
    cameraRef,
    containerRef,
    controlsRef,
    rulerGroupRef,
    requestRender,
  ]);

  useEffect(() => {
    if (!cameraRequest || !cameraRef.current || !controlsRef.current || !groupRef.current) return;
    if (initialCamSeqRef.current !== null && cameraRequest.seq === initialCamSeqRef.current) {
      initialCamSeqRef.current = null;
      return;
    }
    initialCamSeqRef.current = null;
    fitBouquetCamera(cameraRef.current, controlsRef.current, groupRef.current, cameraRequest.preset);
    requestRender();
  }, [cameraRequest, cameraRef, controlsRef, requestRender]);

  return <div ref={containerRef} className="viewport-canvas-host" />;
};

function clearBouquetGroup(group: THREE.Group): void {
  const disposedMaterials = new Set<THREE.Material>();
  while (group.children.length > 0) {
    const child = group.children[0] as THREE.Mesh;
    if (child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of materials) {
        if (!disposedMaterials.has(mat)) {
          disposedMaterials.add(mat);
          mat.dispose();
        }
      }
    }
    group.remove(child);
  }
}
