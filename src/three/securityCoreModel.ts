import * as THREE from 'three';
import type { ScanHistoryRecord } from '../types/scanner';
import type { CoreMaterialLibrary } from './materials';

export interface CorePartMetadata {
  id: string;
  title: string;
  subtitle: string;
  detail: string;
  record?: ScanHistoryRecord;
}

interface ExplodablePart {
  object: THREE.Object3D;
  restPos: THREE.Vector3;
  explodeDelta: THREE.Vector3;
}

export interface SecurityCoreRig {
  rootGroup: THREE.Group;
  outerGimbal: THREE.Group;
  innerGimbal: THREE.Group;
  crystalShell: THREE.Mesh;
  neuralKernel: THREE.Mesh;
  sensorCrown: THREE.Group;
  telemetryParticles: THREE.InstancedMesh;
  beaconGroup: THREE.Group;
  interactiveRoots: THREE.Object3D[];
  updateExplode: (amount: number) => void;
  updateAnimation: (elapsed: number, delta: number, paused: boolean, riskRatio: number) => void;
  syncScanRecords: (records: ScanHistoryRecord[]) => void;
  dispose: () => void;
}

const _tmpVec = new THREE.Vector3();
const _tmpMat = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpScale = new THREE.Vector3();
const _tmpEuler = new THREE.Euler();
const _tmpColor = new THREE.Color();

function tagInteractive(obj: THREE.Object3D, meta: CorePartMetadata) {
  obj.userData.partMeta = meta;
  obj.traverse((child) => {
    child.layers.enable(1);
    child.userData.partMeta = meta;
  });
}

function getClassificationColor(classification: string): number {
  switch (classification) {
    case 'SAFE':
      return 0x10b981;
    case 'SUSPICIOUS':
      return 0xfacc15;
    case 'MALICIOUS':
    case 'PHISHING':
      return 0xef4444;
    default:
      return 0x94a3b8;
  }
}

export function buildSecurityCoreRig(
  materials: CoreMaterialLibrary,
  isSoftwareGl: boolean,
): SecurityCoreRig {
  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeometries.push(g);
    return g;
  };

  const rootGroup = new THREE.Group();
  const explodableParts: ExplodablePart[] = [];
  const interactiveRoots: THREE.Object3D[] = [];

  const registerExplodable = (
    object: THREE.Object3D,
    explodeDelta: THREE.Vector3,
  ) => {
    explodableParts.push({
      object,
      restPos: object.position.clone(),
      explodeDelta,
    });
  };

  // =========================================================================
  // 0. Grounded Precision Telemetry Deck & Radial Contact Shadow (y = 0)
  // =========================================================================
  const deckGeo = trackGeo(new THREE.CircleGeometry(18, 64));
  deckGeo.rotateX(-Math.PI / 2);
  const deckMesh = new THREE.Mesh(deckGeo, materials.floorDeckMat);
  deckMesh.position.y = 0;
  deckMesh.receiveShadow = true;
  rootGroup.add(deckMesh);

  // Soft radial contact shadow directly beneath hero plinth (offset y >= 0.015)
  const contactGeo = trackGeo(new THREE.PlaneGeometry(5.6, 5.6));
  contactGeo.rotateX(-Math.PI / 2);
  const contactMesh = new THREE.Mesh(contactGeo, materials.contactShadowMat);
  contactMesh.position.y = 0.016;
  rootGroup.add(contactMesh);

  // Coplanar calibration ring decal (polygonOffset + y offset 0.025)
  const decalRingGeo = trackGeo(new THREE.RingGeometry(2.35, 2.42, 72));
  decalRingGeo.rotateX(-Math.PI / 2);
  const decalRingMesh = new THREE.Mesh(decalRingGeo, materials.ringDecalMat);
  decalRingMesh.position.y = 0.025;
  rootGroup.add(decalRingMesh);

  // =========================================================================
  // 1. Primary Silhouette: Stepped Lathe Base Plinth (bottom-center flush y=0)
  // =========================================================================
  const plinthGroup = new THREE.Group();
  const plinthPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(2.15, 0.0),
    new THREE.Vector2(2.15, 0.14),
    new THREE.Vector2(1.92, 0.26),
    new THREE.Vector2(1.78, 0.34),
    new THREE.Vector2(1.66, 0.56),
    new THREE.Vector2(1.38, 0.68),
    new THREE.Vector2(0.0, 0.68),
  ];
  const plinthGeo = trackGeo(new THREE.LatheGeometry(plinthPoints, 32));
  plinthGeo.computeVertexNormals();
  const plinthMesh = new THREE.Mesh(plinthGeo, materials.chassisMat);
  plinthMesh.castShadow = !isSoftwareGl;
  plinthMesh.receiveShadow = true;
  plinthGroup.add(plinthMesh);

  // Brushed machined collar ring seated on plinth shoulder
  const collarPoints = [
    new THREE.Vector2(1.34, 0.66),
    new THREE.Vector2(1.52, 0.66),
    new THREE.Vector2(1.58, 0.76),
    new THREE.Vector2(1.48, 0.84),
    new THREE.Vector2(1.22, 0.84),
    new THREE.Vector2(1.22, 0.66),
  ];
  const collarGeo = trackGeo(new THREE.LatheGeometry(collarPoints, 36));
  collarGeo.computeVertexNormals();
  const collarMesh = new THREE.Mesh(collarGeo, materials.brushedMetalMat);
  collarMesh.castShadow = !isSoftwareGl;
  collarMesh.receiveShadow = true;
  plinthGroup.add(collarMesh);

  tagInteractive(plinthGroup, {
    id: 'base-plinth',
    title: 'Telemetry Plinth & Chassis',
    subtitle: 'Grounded Titanium Deck Assembly',
    detail:
      'Houses the VirusTotal v3 ingestion bus and isolated PostgreSQL persistence bridge.',
  });
  rootGroup.add(plinthGroup);
  interactiveRoots.push(plinthGroup);
  registerExplodable(plinthGroup, new THREE.Vector3(0, -0.25, 0));

  // =========================================================================
  // 2. Instanced Perimeter Fastener Studs (24 repeated items -> InstancedMesh)
  // =========================================================================
  const studGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.055, 0.09, 10));
  const studCount = 24;
  const studsInstanced = new THREE.InstancedMesh(
    studGeo,
    materials.emitterNodeMat,
    studCount,
  );
  for (let i = 0; i < studCount; i++) {
    const angle = (i / studCount) * Math.PI * 2;
    const radius = 1.96;
    _tmpVec.set(Math.cos(angle) * radius, 0.24, Math.sin(angle) * radius);
    _tmpEuler.set(0, -angle, 0);
    _tmpQuat.setFromEuler(_tmpEuler);
    const scaleJitter = 0.92 + ((i * 7) % 5) * 0.04;
    _tmpScale.set(scaleJitter, scaleJitter, scaleJitter);
    _tmpMat.compose(_tmpVec, _tmpQuat, _tmpScale);
    studsInstanced.setMatrixAt(i, _tmpMat);
    _tmpColor.setHex(i % 3 === 0 ? 0xe5e5e5 : 0x3f3f46);
    studsInstanced.setColorAt(i, _tmpColor);
  }
  studsInstanced.instanceMatrix.needsUpdate = true;
  if (studsInstanced.instanceColor) studsInstanced.instanceColor.needsUpdate = true;
  studsInstanced.computeBoundingSphere();
  rootGroup.add(studsInstanced);

  // =========================================================================
  // 3. Primary/Secondary: Hexagonal Beveled Containment Core
  // =========================================================================
  const containmentGroup = new THREE.Group();
  containmentGroup.position.set(0, 0.84, 0);

  const hexShape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(angle) * 0.98;
    const y = Math.sin(angle) * 0.98;
    if (i === 0) hexShape.moveTo(x, y);
    else hexShape.lineTo(x, y);
  }
  hexShape.closePath();

  const hexHole = new THREE.Path();
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(angle) * 0.62;
    const y = Math.sin(angle) * 0.62;
    if (i === 0) hexHole.moveTo(x, y);
    else hexHole.lineTo(x, y);
  }
  hexHole.closePath();
  hexShape.holes.push(hexHole);

  const hexGeo = trackGeo(
    new THREE.ExtrudeGeometry(hexShape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 3,
    }),
  );
  hexGeo.rotateX(-Math.PI / 2);
  hexGeo.computeVertexNormals();
  const hexMesh = new THREE.Mesh(hexGeo, materials.darkCeramicMat);
  hexMesh.castShadow = !isSoftwareGl;
  hexMesh.receiveShadow = true;
  containmentGroup.add(hexMesh);

  // Accent luminous collar inside hexagonal throat
  const throatRingGeo = trackGeo(new THREE.TorusGeometry(0.68, 0.038, 14, 48));
  throatRingGeo.rotateX(Math.PI / 2);
  const throatRingMesh = new THREE.Mesh(throatRingGeo, materials.accentTrimMat);
  throatRingMesh.position.y = 0.46;
  containmentGroup.add(throatRingMesh);

  tagInteractive(containmentGroup, {
    id: 'containment-housing',
    title: 'Hexagonal Containment Core',
    subtitle: 'Prompt & Payload Isolation Manifold',
    detail:
      'Enforces strict untrusted-data boundaries before Gemini phishing analysis and schema validation.',
  });
  rootGroup.add(containmentGroup);
  interactiveRoots.push(containmentGroup);
  registerExplodable(containmentGroup, new THREE.Vector3(0, 0.35, 0));

  // =========================================================================
  // 4. Secondary Read: 3 Beveled Defense Pylons + TubeGeometry Conduit Buses
  // =========================================================================
  const pylonShape = new THREE.Shape();
  pylonShape.moveTo(0, 0);
  pylonShape.lineTo(0.42, 0);
  pylonShape.lineTo(0.32, 0.72);
  pylonShape.lineTo(0.08, 1.38);
  pylonShape.lineTo(-0.08, 1.38);
  pylonShape.lineTo(-0.04, 0.45);
  pylonShape.closePath();

  const pylonGeo = trackGeo(
    new THREE.ExtrudeGeometry(pylonShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
    }),
  );
  pylonGeo.translate(0, 0, -0.08);
  pylonGeo.computeVertexNormals();

  const conduitCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.12, 0.32, 0),
    new THREE.Vector3(1.42, 0.62, 0),
    new THREE.Vector3(1.36, 1.25, 0),
    new THREE.Vector3(1.06, 1.72, 0),
  ]);
  const conduitGeo = trackGeo(new THREE.TubeGeometry(conduitCurve, 24, 0.035, 10, false));
  const finAccentGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.56, 0.04));

  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const pylonGroup = new THREE.Group();
    pylonGroup.rotation.y = angle;

    const armMesh = new THREE.Mesh(pylonGeo, materials.chassisMat);
    armMesh.position.set(1.18, 0.34, 0);
    armMesh.castShadow = !isSoftwareGl;
    armMesh.receiveShadow = true;
    pylonGroup.add(armMesh);

    const conduitMesh = new THREE.Mesh(conduitGeo, materials.conduitMat);
    pylonGroup.add(conduitMesh);

    const finAccent = new THREE.Mesh(finAccentGeo, materials.accentTrimMat);
    finAccent.position.set(1.38, 1.05, 0);
    pylonGroup.add(finAccent);

    tagInteractive(pylonGroup, {
      id: `defense-pylon-${i}`,
      title: `Defense Stabilizer Pylon 0${i + 1}`,
      subtitle: 'Multi-Engine Verification Bus',
      detail:
        'Routes normalized URL hashes and threat telemetry across security scoring pipelines.',
    });
    rootGroup.add(pylonGroup);
    interactiveRoots.push(pylonGroup);
    registerExplodable(
      pylonGroup,
      new THREE.Vector3(Math.cos(-angle) * 0.95, 0.2, Math.sin(-angle) * 0.95),
    );
  }

  // =========================================================================
  // 5. Hero Centerpiece: Dual-Layer Crystal Shield & Neural Defense Kernel
  // =========================================================================
  const corePivot = new THREE.Group();
  corePivot.position.set(0, 2.38, 0);

  const kernelGeo = trackGeo(new THREE.OctahedronGeometry(0.48, 1));
  const neuralKernel = new THREE.Mesh(kernelGeo, materials.neuralKernelMat);
  neuralKernel.renderOrder = 2;
  corePivot.add(neuralKernel);

  const crystalGeo = trackGeo(new THREE.IcosahedronGeometry(0.86, 1));
  const crystalShell = new THREE.Mesh(crystalGeo, materials.crystalShellMat);
  crystalShell.renderOrder = 4;
  crystalShell.castShadow = !isSoftwareGl;
  corePivot.add(crystalShell);

  // Machined equatorial trim band wrapping the crystal
  const bandGeo = trackGeo(new THREE.TorusGeometry(0.92, 0.025, 12, 64));
  bandGeo.rotateX(Math.PI / 2);
  const bandMesh = new THREE.Mesh(bandGeo, materials.brushedMetalMat);
  corePivot.add(bandMesh);

  tagInteractive(corePivot, {
    id: 'threat-core',
    title: 'SecureScan Optical Shield Core',
    subtitle: 'AI & Multi-Engine Threat Nucleus',
    detail:
      'Aggregates VirusTotal engine detections and Gemini phishing verdicts into a 0–100 security score.',
  });
  rootGroup.add(corePivot);
  interactiveRoots.push(corePivot);
  registerExplodable(corePivot, new THREE.Vector3(0, 0.95, 0));

  // =========================================================================
  // 6. Secondary Read: Counter-Rotating Gyroscopic Shield Gimbal Rings
  // =========================================================================
  const outerGimbal = new THREE.Group();
  outerGimbal.position.set(0, 2.38, 0);

  const outerRingGeo = trackGeo(new THREE.TorusGeometry(1.52, 0.055, 16, 72));
  const outerRingMesh = new THREE.Mesh(outerRingGeo, materials.brushedMetalMat);
  outerRingMesh.castShadow = !isSoftwareGl;
  outerGimbal.add(outerRingMesh);

  // Gimbal accent brackets
  const bracketGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.14, 0.14));
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    const bMesh = new THREE.Mesh(bracketGeo, materials.accentTrimMat);
    bMesh.position.set(Math.cos(a) * 1.52, Math.sin(a) * 1.52, 0);
    bMesh.rotation.z = a;
    outerGimbal.add(bMesh);
  }

  tagInteractive(outerGimbal, {
    id: 'outer-gimbal',
    title: 'Outer URL Reputation Gimbal',
    subtitle: 'Perimeter Link Telemetry Ring',
    detail:
      'Continuously tracks scanned URLs, domain reputation, and malicious vendor ratios.',
  });
  rootGroup.add(outerGimbal);
  interactiveRoots.push(outerGimbal);
  registerExplodable(outerGimbal, new THREE.Vector3(-0.75, 1.35, 0.45));

  const innerGimbal = new THREE.Group();
  innerGimbal.position.set(0, 2.38, 0);

  const innerRingGeo = trackGeo(new THREE.TorusGeometry(1.22, 0.04, 16, 64));
  const innerRingMesh = new THREE.Mesh(innerRingGeo, materials.chassisMat);
  innerRingMesh.castShadow = !isSoftwareGl;
  innerGimbal.add(innerRingMesh);

  const innerArcGeo = trackGeo(
    new THREE.TorusGeometry(1.22, 0.024, 10, 32, Math.PI * 0.7),
  );
  const innerArcA = new THREE.Mesh(innerArcGeo, materials.accentTrimMat);
  const innerArcB = new THREE.Mesh(innerArcGeo, materials.accentTrimMat);
  innerArcB.rotation.z = Math.PI;
  innerGimbal.add(innerArcA, innerArcB);

  tagInteractive(innerGimbal, {
    id: 'inner-gimbal',
    title: 'Inner Email Phishing Scanner Ring',
    subtitle: 'Linguistic & Social Engineering Analyzer',
    detail:
      'Inspects urgency tactics, impersonation domains, and credential-harvesting language.',
  });
  rootGroup.add(innerGimbal);
  interactiveRoots.push(innerGimbal);
  registerExplodable(innerGimbal, new THREE.Vector3(0.75, 1.05, -0.45));

  // =========================================================================
  // 7. Accent Detail: Upper Sensor Crown Spire
  // =========================================================================
  const sensorCrown = new THREE.Group();
  sensorCrown.position.set(0, 3.62, 0);

  const crownPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.38, 0.0),
    new THREE.Vector2(0.28, 0.14),
    new THREE.Vector2(0.14, 0.34),
    new THREE.Vector2(0.05, 0.62),
    new THREE.Vector2(0.0, 0.72),
  ];
  const crownGeo = trackGeo(new THREE.LatheGeometry(crownPoints, 24));
  crownGeo.computeVertexNormals();
  const crownMesh = new THREE.Mesh(crownGeo, materials.brushedMetalMat);
  crownMesh.castShadow = !isSoftwareGl;
  sensorCrown.add(crownMesh);

  const crownHaloGeo = trackGeo(new THREE.TorusGeometry(0.46, 0.02, 10, 48));
  crownHaloGeo.rotateX(Math.PI / 2);
  const crownHalo = new THREE.Mesh(crownHaloGeo, materials.accentTrimMat);
  crownHalo.position.y = 0.08;
  sensorCrown.add(crownHalo);

  tagInteractive(sensorCrown, {
    id: 'sensor-crown',
    title: 'Calibration Sensor Crown',
    subtitle: 'Upper Telemetry Spire',
    detail:
      'Aligns live Supabase session metrics and risk distribution weights.',
  });
  rootGroup.add(sensorCrown);
  interactiveRoots.push(sensorCrown);
  registerExplodable(sensorCrown, new THREE.Vector3(0, 1.95, 0));

  // =========================================================================
  // 8. Instanced Orbital Telemetry Particles (64 nodes -> InstancedMesh)
  // =========================================================================
  const particleCount = 64;
  const particleGeo = trackGeo(new THREE.OctahedronGeometry(0.045, 0));
  const telemetryParticles = new THREE.InstancedMesh(
    particleGeo,
    materials.emitterNodeMat,
    particleCount,
  );
  telemetryParticles.frustumCulled = false;

  const particleOrbits = Array.from({ length: particleCount }, (_, idx) => ({
    radius: 2.3 + ((idx * 17) % 29) * 0.11,
    angle: (idx / particleCount) * Math.PI * 2,
    speed: 0.14 + ((idx * 11) % 7) * 0.035,
    height: 0.45 + ((idx * 13) % 19) * 0.17,
    phase: idx * 0.61,
    scale: 0.7 + ((idx * 5) % 6) * 0.12,
  }));

  for (let i = 0; i < particleCount; i++) {
    _tmpColor.setHex(i % 4 === 0 ? 0xe5e5e5 : i % 3 === 0 ? 0x737373 : 0x3f3f46);
    telemetryParticles.setColorAt(i, _tmpColor);
  }
  if (telemetryParticles.instanceColor) {
    telemetryParticles.instanceColor.needsUpdate = true;
  }
  rootGroup.add(telemetryParticles);

  // =========================================================================
  // 9. Live Scan Record Beacons (Synced from Supabase ScanHistoryRecord[])
  // =========================================================================
  const beaconGroup = new THREE.Group();
  rootGroup.add(beaconGroup);

  // Shared geometries for scan record beacons
  const beaconBaseGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 0.08, 12));
  const beaconPrismGeo = trackGeo(new THREE.OctahedronGeometry(0.19, 0));
  const beaconHaloGeo = trackGeo(new THREE.TorusGeometry(0.26, 0.018, 8, 28));
  beaconHaloGeo.rotateX(Math.PI / 2);

  interface ActiveBeacon {
    group: THREE.Group;
    prism: THREE.Mesh;
    baseAngle: number;
    radius: number;
    baseY: number;
    phase: number;
    ownMaterials: THREE.Material[];
  }
  let activeBeacons: ActiveBeacon[] = [];

  const clearBeacons = () => {
    for (const b of activeBeacons) {
      beaconGroup.remove(b.group);
      const idx = interactiveRoots.indexOf(b.group);
      if (idx !== -1) interactiveRoots.splice(idx, 1);
      b.ownMaterials.forEach((m) => m.dispose());
    }
    activeBeacons = [];
  };

  const syncScanRecords = (records: ScanHistoryRecord[]) => {
    clearBeacons();
    const visibleRecords = records.slice(0, 14);
    const total = visibleRecords.length;
    if (total === 0) return;

    visibleRecords.forEach((rec, i) => {
      const colorHex = getClassificationColor(rec.classification);
      const prismMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.8,
        roughness: 0.2,
        metalness: 0.65,
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.65,
      });
      disposableMaterials.push(prismMat, haloMat);

      const node = new THREE.Group();
      const baseAngle = (i / total) * Math.PI * 2;
      const radius = rec.scan_type === 'URL' ? 3.25 : 3.95;
      const baseY = rec.scan_type === 'URL' ? 1.45 : 2.15;

      node.position.set(
        Math.cos(baseAngle) * radius,
        baseY,
        Math.sin(baseAngle) * radius,
      );

      const baseCollar = new THREE.Mesh(beaconBaseGeo, materials.brushedMetalMat);
      baseCollar.position.y = -0.22;
      node.add(baseCollar);

      const prism = new THREE.Mesh(beaconPrismGeo, prismMat);
      node.add(prism);

      const halo = new THREE.Mesh(beaconHaloGeo, haloMat);
      halo.position.y = -0.1;
      node.add(halo);

      const displayTarget =
        rec.scan_type === 'EMAIL' && rec.subject ? rec.subject : rec.target;

      tagInteractive(node, {
        id: `scan-record-${rec.id}`,
        title: displayTarget,
        subtitle: `${rec.scan_type} · ${rec.classification} · Score ${rec.security_score}/100`,
        detail: 'Click beacon to open full Saved Scan Report',
        record: rec,
      });

      beaconGroup.add(node);
      interactiveRoots.push(node);
      activeBeacons.push({
        group: node,
        prism,
        baseAngle,
        radius,
        baseY,
        phase: i * 0.9,
        ownMaterials: [prismMat, haloMat],
      });
    });
  };

  let currentExplode = 0;

  const updateExplode = (amount: number) => {
    currentExplode = amount;
    for (const part of explodableParts) {
      part.object.position
        .copy(part.restPos)
        .addScaledVector(part.explodeDelta, amount);
    }
  };

  let simTime = 0;

  const updateAnimation = (
    _elapsed: number,
    delta: number,
    paused: boolean,
    riskRatio: number,
  ) => {
    if (!paused) {
      simTime += delta;
    }

    const speedFactor = 1 + riskRatio * 0.85;

    // Crystal & neural kernel counter-rotation
    crystalShell.rotation.y = simTime * 0.35 * speedFactor;
    crystalShell.rotation.x = Math.sin(simTime * 0.4) * 0.14;
    neuralKernel.rotation.y = -simTime * 0.72 * speedFactor;
    neuralKernel.rotation.z = simTime * 0.25;

    // Gimbal rings
    outerGimbal.rotation.x = Math.PI * 0.32 + Math.sin(simTime * 0.38) * 0.16;
    outerGimbal.rotation.y = simTime * 0.42 * speedFactor;
    innerGimbal.rotation.z = Math.PI * 0.22 + simTime * 0.55 * speedFactor;
    innerGimbal.rotation.x = Math.cos(simTime * 0.45) * 0.3;

    // Sensor crown hover & rotation
    sensorCrown.rotation.y = -simTime * 0.3;
    sensorCrown.position.y =
      3.62 + currentExplode * 1.95 + Math.sin(simTime * 1.6) * 0.04;

    // Instanced telemetry particles
    for (let i = 0; i < particleCount; i++) {
      const p = particleOrbits[i];
      const a = p.angle + simTime * p.speed * speedFactor;
      const r = p.radius + currentExplode * 0.7;
      _tmpVec.set(
        Math.cos(a) * r,
        p.height + Math.sin(simTime * 1.4 + p.phase) * 0.22,
        Math.sin(a) * r,
      );
      _tmpEuler.set(simTime * 0.8 + p.phase, a, 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      _tmpScale.setScalar(p.scale);
      _tmpMat.compose(_tmpVec, _tmpQuat, _tmpScale);
      telemetryParticles.setMatrixAt(i, _tmpMat);
    }
    telemetryParticles.instanceMatrix.needsUpdate = true;

    // Live Scan Record Beacons gently orbiting
    for (const b of activeBeacons) {
      const angle = b.baseAngle + simTime * 0.16;
      const r = b.radius + currentExplode * 0.65;
      b.group.position.set(
        Math.cos(angle) * r,
        b.baseY + Math.sin(simTime * 1.7 + b.phase) * 0.1,
        Math.sin(angle) * r,
      );
      b.prism.rotation.y = simTime * 1.1 + b.phase;
    }
  };

  const dispose = () => {
    clearBeacons();
    disposableGeometries.forEach((g) => g.dispose());
    disposableMaterials.forEach((m) => m.dispose());
  };

  return {
    rootGroup,
    outerGimbal,
    innerGimbal,
    crystalShell,
    neuralKernel,
    sensorCrown,
    telemetryParticles,
    beaconGroup,
    interactiveRoots,
    updateExplode,
    updateAnimation,
    syncScanRecords,
    dispose,
  };
}
