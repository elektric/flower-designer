import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BouquetPlacement } from '../geometry/bouquetComposer';

interface BouquetViewportProps {
  flowerGeometry: THREE.BufferGeometry;
  uprightStemGeometry: THREE.BufferGeometry;
  vaseGeometry: THREE.BufferGeometry;
  flowerColor: string;
  stemColor: string;
  vaseColor: string;
  placements: BouquetPlacement[];
  showBuildPlate: boolean;
  autoRotate: boolean;
}

export const BouquetViewport: React.FC<BouquetViewportProps> = ({
  flowerGeometry,
  uprightStemGeometry,
  vaseGeometry,
  flowerColor,
  stemColor,
  vaseColor,
  placements,
  showBuildPlate,
  autoRotate,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const groupRef = useRef<THREE.Group | null>(null);
  const gridRef = useRef<THREE.Group | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const hasFittedRef = useRef(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0f1216');

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const camera = new THREE.PerspectiveCamera(40, width / height, 1, 2500);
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
    controls.minDistance = 60;
    controls.maxDistance = 1000;
    controls.maxPolarAngle = Math.PI * 0.92;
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
    const plateMesh = new THREE.Mesh(new THREE.BoxGeometry(260, 2, 260), plateMat);
    plateMesh.position.y = -1.05;
    plateMesh.receiveShadow = true;
    plateGroup.add(plateMesh);
    const grid = new THREE.GridHelper(260, 26, '#334155', '#1e293b');
    grid.position.y = 0.02;
    plateGroup.add(grid);
    scene.add(plateGroup);
    gridRef.current = plateGroup;

    const bouquetGroup = new THREE.Group();
    // Convert Z-up CAD coordinates to Three.js Y-up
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
      camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      controls.dispose();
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
    const flowerMat = new THREE.MeshStandardMaterial({
      color: flowerColor,
      roughness: 0.44,
      metalness: 0.04,
    });

    for (const p of placements) {
      const stemMesh = new THREE.Mesh(uprightStemGeometry, stemMat);
      stemMesh.applyMatrix4(p.stemMatrix);
      stemMesh.castShadow = true;
      stemMesh.receiveShadow = true;
      group.add(stemMesh);

      const flowerMesh = new THREE.Mesh(flowerGeometry, flowerMat);
      flowerMesh.applyMatrix4(p.flowerMatrix);
      flowerMesh.castShadow = true;
      flowerMesh.receiveShadow = true;
      group.add(flowerMesh);
    }

    if (!hasFittedRef.current && controlsRef.current && cameraRef.current) {
      const box = new THREE.Box3().setFromObject(group);
      if (!box.isEmpty()) {
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z, 80);
        const dist = maxDim * 1.55;
        controlsRef.current.target.copy(center);
        cameraRef.current.position.set(
          center.x + dist * 0.65,
          center.y + dist * 0.45,
          center.z + dist * 0.78
        );
        controlsRef.current.update();
        hasFittedRef.current = true;
      }
    }
  }, [
    flowerGeometry,
    uprightStemGeometry,
    vaseGeometry,
    flowerColor,
    stemColor,
    vaseColor,
    placements,
  ]);

  useEffect(() => {
    if (gridRef.current) gridRef.current.visible = showBuildPlate;
  }, [showBuildPlate]);

  useEffect(() => {
    if (controlsRef.current) controlsRef.current.autoRotate = autoRotate;
  }, [autoRotate]);

  return <div ref={containerRef} className="viewport-canvas-host" />;
};
