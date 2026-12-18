import * as THREE from 'three';

function makeLabelSprite(text: string, color = '#cbd5e1', bg = 'rgba(15, 18, 22, 0.72)'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 56;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (bg) {
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(10, 8, canvas.width - 20, canvas.height - 16, 10);
    ctx.fill();
  }

  ctx.font = '600 24px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(28, 8.2, 1);
  return sprite;
}

export function disposeGroupResources(group: THREE.Group) {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = (obj as THREE.Mesh | THREE.Line | THREE.Sprite).material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => {
        if ((m as THREE.SpriteMaterial).map) (m as THREE.SpriteMaterial).map?.dispose();
        m.dispose();
      });
    } else if (mat) {
      if ((mat as THREE.SpriteMaterial).map) (mat as THREE.SpriteMaterial).map?.dispose();
      mat.dispose();
    }
  });
  while (group.children.length > 0) {
    group.remove(group.children[0]);
  }
}

/**
 * Populates a build plate group with exact 10mm grid lines and Width/Length markings.
 */
export function buildPlateWithMarkings(
  group: THREE.Group,
  bedSizeMm: number,
  plateMat: THREE.MeshStandardMaterial,
  shadowPlane?: THREE.Mesh
) {
  // Dispose previous children except shared plateMat / shadowPlane
  for (let i = group.children.length - 1; i >= 0; i--) {
    const child = group.children[i];
    if (child === shadowPlane) {
      group.remove(child);
      continue;
    }
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = (child as THREE.Mesh | THREE.Line | THREE.Sprite).material;
    if (mat && mat !== plateMat && !Array.isArray(mat)) {
      if ((mat as THREE.SpriteMaterial).map) (mat as THREE.SpriteMaterial).map?.dispose();
      mat.dispose();
    }
    group.remove(child);
  }

  const half = bedSizeMm * 0.5;
  const plateMesh = new THREE.Mesh(new THREE.BoxGeometry(bedSizeMm, 2, bedSizeMm), plateMat);
  plateMesh.position.y = -1.05;
  plateMesh.receiveShadow = true;
  group.add(plateMesh);

  const divisions = Math.max(10, Math.round(bedSizeMm / 10));
  const majorGrid = new THREE.GridHelper(bedSizeMm, divisions, '#3a4250', '#252b35');
  majorGrid.position.y = 0.02;
  group.add(majorGrid);

  // Front edge accent bar (Width)
  const frontEdge = new THREE.Mesh(
    new THREE.BoxGeometry(bedSizeMm, 0.4, 1.2),
    new THREE.MeshBasicMaterial({ color: '#d97b66', transparent: true, opacity: 0.55 })
  );
  frontEdge.position.set(0, 0.05, half);
  group.add(frontEdge);

  // Right edge accent bar (Length / Depth)
  const sideEdge = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.4, bedSizeMm),
    new THREE.MeshBasicMaterial({ color: '#7fa18b', transparent: true, opacity: 0.55 })
  );
  sideEdge.position.set(half, 0.05, 0);
  group.add(sideEdge);

  // Width & Length dimension labels
  const widthLabel = makeLabelSprite(`W: ${bedSizeMm} mm`, '#fca5a5');
  widthLabel.position.set(0, 1.5, half + 11);
  group.add(widthLabel);

  const lengthLabel = makeLabelSprite(`L: ${bedSizeMm} mm`, '#86efac');
  lengthLabel.position.set(half + 15, 1.5, 0);
  group.add(lengthLabel);

  // Tick marks along front (Width) & right (Length) edges every 50mm
  const step = bedSizeMm <= 200 ? 50 : 50;
  const tickPoints: THREE.Vector3[] = [];
  for (let d = 0; d <= bedSizeMm; d += step) {
    const pos = -half + d;
    // Front X ticks
    tickPoints.push(new THREE.Vector3(pos, 0.08, half), new THREE.Vector3(pos, 0.08, half + 3.5));
    // Side Z ticks
    tickPoints.push(new THREE.Vector3(half, 0.08, pos), new THREE.Vector3(half + 3.5, 0.08, pos));

    if (d > 0 && d < bedSizeMm) {
      const xt = makeLabelSprite(`${d}`, '#94a3b8', '');
      xt.scale.set(20, 6, 1);
      xt.position.set(pos, 0.8, half + 6.5);
      group.add(xt);

      const zt = makeLabelSprite(`${d}`, '#94a3b8', '');
      zt.scale.set(20, 6, 1);
      zt.position.set(half + 7.5, 0.8, pos);
      group.add(zt);
    }
  }
  const tickGeo = new THREE.BufferGeometry().setFromPoints(tickPoints);
  const tickLines = new THREE.LineSegments(
    tickGeo,
    new THREE.LineBasicMaterial({ color: '#64748b' })
  );
  group.add(tickLines);

  if (shadowPlane) {
    shadowPlane.geometry.dispose();
    shadowPlane.geometry = new THREE.PlaneGeometry(bedSizeMm, bedSizeMm);
    group.add(shadowPlane);
  }
}

export interface ObjectDimensionBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Builds a vertical height ruler next to the object showing 10mm ticks and current top height,
 * plus current Width (X) and Length (Z) dimension guides on the build plate when bounds are provided.
 */
export function buildHeightRuler(
  group: THREE.Group,
  objectHeightMm: number,
  offsetX: number,
  bounds?: ObjectDimensionBounds
) {
  disposeGroupResources(group);

  const safeObjH = Math.max(10, objectHeightMm);
  const maxTickH = Math.max(60, Math.ceil((safeObjH + 10) / 20) * 20);
  const majorStep = maxTickH > 160 ? 50 : 20;

  const linePts: THREE.Vector3[] = [];
  // Main vertical spine
  linePts.push(new THREE.Vector3(offsetX, 0, 0), new THREE.Vector3(offsetX, maxTickH, 0));

  for (let h = 0; h <= maxTickH; h += 10) {
    const isMajor = h % majorStep === 0;
    const tickLen = isMajor ? 5.5 : 2.8;
    linePts.push(
      new THREE.Vector3(offsetX, h, 0),
      new THREE.Vector3(offsetX - tickLen, h, 0)
    );
    if (isMajor) {
      const lbl = makeLabelSprite(`${h} mm`, '#94a3b8');
      lbl.scale.set(24, 7, 1);
      lbl.position.set(offsetX - 18, h, 0);
      group.add(lbl);
    }
  }

  const rulerGeo = new THREE.BufferGeometry().setFromPoints(linePts);
  group.add(
    new THREE.LineSegments(rulerGeo, new THREE.LineBasicMaterial({ color: '#64748b' }))
  );

  // Highlighted marker at the object's exact top height
  const topMarkerPts = [
    new THREE.Vector3(offsetX + 10, safeObjH, 0),
    new THREE.Vector3(offsetX - 7, safeObjH, 0),
  ];
  const topGeo = new THREE.BufferGeometry().setFromPoints(topMarkerPts);
  group.add(
    new THREE.LineSegments(topGeo, new THREE.LineBasicMaterial({ color: '#e3a84f' }))
  );
  const topLbl = makeLabelSprite(`H: ${Math.round(safeObjH)} mm`, '#f3c478', 'rgba(227, 168, 79, 0.18)');
  topLbl.scale.set(28, 7.6, 1);
  topLbl.position.set(offsetX - 20, safeObjH, 0);
  group.add(topLbl);

  if (bounds) {
    const widthMm = Math.max(1, bounds.maxX - bounds.minX);
    const lengthMm = Math.max(1, bounds.maxZ - bounds.minZ);
    const midX = (bounds.minX + bounds.maxX) * 0.5;
    const midZ = (bounds.minZ + bounds.maxZ) * 0.5;

    // Width (X) dimension bar along front of object
    const wZ = bounds.maxZ + 8;
    const wPts = [
      new THREE.Vector3(bounds.minX, 0.3, wZ),
      new THREE.Vector3(bounds.maxX, 0.3, wZ),
      new THREE.Vector3(bounds.minX, 0.3, bounds.maxZ + 2),
      new THREE.Vector3(bounds.minX, 0.3, wZ + 3),
      new THREE.Vector3(bounds.maxX, 0.3, bounds.maxZ + 2),
      new THREE.Vector3(bounds.maxX, 0.3, wZ + 3),
    ];
    group.add(
      new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(wPts),
        new THREE.LineBasicMaterial({ color: '#d97b66' })
      )
    );
    const wLbl = makeLabelSprite(
      `W: ${Math.round(widthMm)} mm`,
      '#fca5a5',
      'rgba(217, 123, 102, 0.2)'
    );
    wLbl.scale.set(28, 7.6, 1);
    wLbl.position.set(midX, 2.2, wZ + 8);
    group.add(wLbl);

    // Length (Z) dimension bar along right side of object
    const lX = bounds.maxX + 8;
    const lPts = [
      new THREE.Vector3(lX, 0.3, bounds.minZ),
      new THREE.Vector3(lX, 0.3, bounds.maxZ),
      new THREE.Vector3(bounds.maxX + 2, 0.3, bounds.minZ),
      new THREE.Vector3(lX + 3, 0.3, bounds.minZ),
      new THREE.Vector3(bounds.maxX + 2, 0.3, bounds.maxZ),
      new THREE.Vector3(lX + 3, 0.3, bounds.maxZ),
    ];
    group.add(
      new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(lPts),
        new THREE.LineBasicMaterial({ color: '#7fa18b' })
      )
    );
    const lLbl = makeLabelSprite(
      `L: ${Math.round(lengthMm)} mm`,
      '#86efac',
      'rgba(127, 161, 139, 0.2)'
    );
    lLbl.scale.set(28, 7.6, 1);
    lLbl.position.set(lX + 14, 2.2, midZ);
    group.add(lLbl);
  }
}
