import * as THREE from 'three';

export interface SimTarget {
  id: string;
  name: string;
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  critMesh: THREE.Mesh;
  shieldRing: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  chargeLaser: THREE.Mesh;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  orbitPhase: number;
  orbitSpeed: number;
  orbitAmpX: number;
  orbitAmpY: number;
  fireCooldown: number;
  telegraphTime: number;
  hitFlashTimer: number;
  isElite: boolean;
  teamColor: number;
}

const TARGET_NAMES = ['VIPER-01', 'SPECTRE', 'NOVA-7', 'KRAKEN', 'ONYX-X', 'SOLARIS', 'ECHO-9'];

export function createHoloDrone(id: string, teamColor: number, isElite = false): SimTarget {
  const group = new THREE.Group();
  const scale = isElite ? 1.24 : 1.0;

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x1e2536,
    roughness: 0.34,
    metalness: 0.8,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: teamColor,
    emissive: teamColor,
    emissiveIntensity: 1.9,
    roughness: 0.22,
    metalness: 0.25,
  });

  // Armored outer hull (composite octagonal chassis)
  const bodyGeo = new THREE.DodecahedronGeometry(0.46 * scale, 1);
  bodyGeo.scale(1.15, 0.92, 0.72);
  const bodyMesh = new THREE.Mesh(bodyGeo, hullMat);
  bodyMesh.userData = { targetId: id, isCrit: false };
  group.add(bodyMesh);

  // Side armored wing pods
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.24 * scale, 0.56 * scale, 0.3 * scale), hullMat);
    wing.position.set(side * 0.6 * scale, -0.02, 0.04);
    wing.rotation.z = side * 0.18;
    wing.userData = { targetId: id, isCrit: false };
    group.add(wing);

    const thruster = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * scale, 0.11 * scale, 0.18 * scale, 12), accentMat);
    thruster.position.set(side * 0.6 * scale, -0.32 * scale, 0.04);
    group.add(thruster);
  }

  // Team visor armor trim
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.49 * scale, 0.032 * scale, 8, 28), accentMat);
  trim.rotation.x = Math.PI * 0.5;
  trim.position.y = 0.06;
  group.add(trim);

  // Center glowing Crit Core (head/eye lock zone)
  const critMat = new THREE.MeshStandardMaterial({
    color: 0xffd54f,
    emissive: teamColor,
    emissiveIntensity: 2.5,
    roughness: 0.1,
    metalness: 0.4,
  });
  const critMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.18 * scale, 1), critMat);
  critMesh.position.set(0, 0.06, 0.34 * scale);
  critMesh.userData = { targetId: id, isCrit: true };
  group.add(critMesh);

  // Floating cyan shield ring
  const shieldRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.84 * scale, 0.022, 8, 36),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  group.add(shieldRing);

  // World-space diegetic health bar floating above drone
  const barBg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95 * scale, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x050814, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
  );
  barBg.position.set(0, 0.88 * scale, 0);
  group.add(barBg);

  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.89 * scale, 0.06),
    new THREE.MeshBasicMaterial({ color: teamColor, side: THREE.DoubleSide })
  );
  hpBarFill.position.set(0, 0.88 * scale, 0.01);
  group.add(hpBarFill);

  // Telegraph laser sight (warns before shooting at player)
  const chargeLaser = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 9, 8),
    new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  chargeLaser.rotation.x = Math.PI / 2;
  chargeLaser.position.set(0, 0.06, 4.7);
  group.add(chargeLaser);

  const maxHp = isElite ? 120 : 80;
  const maxShield = isElite ? 50 : 25;
  const baseZ = -(7.5 + Math.random() * 6.5);
  const baseX = (Math.random() - 0.5) * 6.8;
  const baseY = 0.25 + (Math.random() - 0.5) * 1.4;

  group.position.set(baseX, baseY, baseZ);

  return {
    id,
    name: TARGET_NAMES[Math.floor(Math.random() * TARGET_NAMES.length)],
    group,
    bodyMesh,
    critMesh,
    shieldRing,
    hpBarFill,
    chargeLaser,
    hp: maxHp,
    maxHp,
    shield: maxShield,
    maxShield,
    baseX,
    baseY,
    baseZ,
    orbitPhase: Math.random() * Math.PI * 2,
    orbitSpeed: (isElite ? 1.15 : 0.82) + Math.random() * 0.45,
    orbitAmpX: 1.5 + Math.random() * 1.9,
    orbitAmpY: 0.45 + Math.random() * 0.5,
    fireCooldown: 3.0 + Math.random() * 3.5,
    telegraphTime: 0,
    hitFlashTimer: 0,
    isElite,
    teamColor,
  };
}

export function disposeObjectTree(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}
