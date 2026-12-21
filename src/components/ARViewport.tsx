import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GameSettings, TeamId, WeaponId } from '../types/game';
import { WEAPONS } from '../types/game';
import { buildAllWeapons, type WeaponRig } from '../lib/weapons3d';
import { createHoloDrone, disposeObjectTree, type SimTarget } from '../lib/targets3d';

export interface ARShotResult {
  hitType: 'none' | 'drone' | 'color_target';
  isCrit: boolean;
  damage: number;
  shieldBroken: boolean;
  eliminated: boolean;
  targetName?: string;
  screenX: number;
  screenY: number;
  isElite?: boolean;
}

export interface ARViewportHandle {
  fire: (weapon: WeaponId, damageBoostActive: boolean) => ARShotResult;
  triggerReload: (durationMs: number) => void;
  triggerInspect: () => void;
  triggerEmpVisual: () => number;
  nudgeAim: (dx: number, dy: number) => void;
  getColorLock: () => { locked: boolean; isCrit: boolean; color: 'red' | 'blue' | null; strength: number };
}

interface ARViewportProps {
  activeWeapon: WeaponId;
  myTeam: TeamId;
  simulatorMode: boolean;
  isPlaying: boolean;
  isShowcase: boolean;
  isWalking: boolean;
  isAds: boolean;
  settings: GameSettings;
  headingDeg: number;
  onDroneAttack: (damage: number, sourceName: string) => void;
  onHeadingDelta?: (deltaDeg: number) => void;
  onAbsoluteHeading?: (deg: number) => void;
  onCameraStatus?: (status: 'live' | 'fallback') => void;
}

interface LaserBeam {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface ShellCasing {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
}

interface TracerBullet {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _raycaster = new THREE.Raycaster();
const _centerNdc = new THREE.Vector2(0, 0);

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) return true;
    const ext = probe.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
    const gpu = String(probe.getParameter(param));
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const ARViewport = forwardRef<ARViewportHandle, ARViewportProps>(function ARViewport(
  {
    activeWeapon,
    myTeam,
    simulatorMode,
    isPlaying,
    isShowcase,
    isWalking,
    isAds,
    settings,
    onDroneAttack,
    onHeadingDelta,
    onAbsoluteHeading,
    onCameraStatus,
  },
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  // Store latest props in refs so the 60fps loop never tears down
  const propsRef = useRef({
    activeWeapon,
    myTeam,
    simulatorMode,
    isPlaying,
    isShowcase,
    isWalking,
    isAds,
    settings,
    onDroneAttack,
    onHeadingDelta,
    onAbsoluteHeading,
  });
  propsRef.current = {
    activeWeapon,
    myTeam,
    simulatorMode,
    isPlaying,
    isShowcase,
    isWalking,
    isAds,
    settings,
    onDroneAttack,
    onHeadingDelta,
    onAbsoluteHeading,
  };

  // Mutable animation & combat state shared between imperative handle and rAF
  const simRef = useRef<{
    scene: THREE.Scene | null;
    camera: THREE.PerspectiveCamera | null;
    weapons: Record<WeaponId, WeaponRig> | null;
    drones: SimTarget[];
    beams: LaserBeam[];
    particles: SparkParticle[];
    shells: ShellCasing[];
    bullets: TracerBullet[];
    particleGeo: THREE.OctahedronGeometry | null;
    beamGeo: THREE.CylinderGeometry | null;
    shellGeo: THREE.CylinderGeometry | null;
    bulletGeo: THREE.CapsuleGeometry | null;
    recoil: number;
    slideKick: number;
    adsBlend: number;
    muzzleTimer: number;
    reloadRemaining: number;
    reloadDuration: number;
    inspectRemaining: number;
    pumpProgress: number;
    spinSpeed: number;
    tiltX: number;
    tiltY: number;
    targetTiltX: number;
    targetTiltY: number;
    walkPhase: number;
    switchAnim: number;
    lastWeapon: WeaponId;
    droneSpawnTimer: number;
    droneIdSeq: number;
    empFlash: number;
    colorLock: { locked: boolean; isCrit: boolean; color: 'red' | 'blue' | null; strength: number };
    lastSampleAt: number;
    hitstopTimer: number;
  }>({
    scene: null,
    camera: null,
    weapons: null,
    drones: [],
    beams: [],
    particles: [],
    shells: [],
    bullets: [],
    particleGeo: null,
    beamGeo: null,
    shellGeo: null,
    bulletGeo: null,
    recoil: 0,
    slideKick: 0,
    adsBlend: 0,
    muzzleTimer: 0,
    reloadRemaining: 0,
    reloadDuration: 1,
    inspectRemaining: 0,
    pumpProgress: 0,
    spinSpeed: 0,
    tiltX: 0,
    tiltY: 0,
    targetTiltX: 0,
    targetTiltY: 0,
    walkPhase: 0,
    switchAnim: 0,
    lastWeapon: activeWeapon,
    droneSpawnTimer: 0,
    droneIdSeq: 1,
    empFlash: 0,
    colorLock: { locked: false, isCrit: false, color: null, strength: 0 },
    lastSampleAt: 0,
    hitstopTimer: 0,
  });

  // Start rear AR camera feed
  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        onCameraStatus?.('fallback');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }
        setCameraActive(true);
        onCameraStatus?.('live');
      } catch {
        setCameraActive(false);
        onCameraStatus?.('fallback');
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [onCameraStatus]);

  const spawnBeam = (origin: THREE.Vector3, target: THREE.Vector3, colorHex: number, width: number) => {
    const sim = simRef.current;
    if (!sim.scene || !sim.beamGeo) return;

    const dir = _vec3C.subVectors(target, origin);
    const length = Math.max(0.5, dir.length());
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(sim.beamGeo, mat);
    mesh.scale.set(width, length, width);
    mesh.position.copy(origin).addScaledVector(dir, 0.5);
    const up = _vec3B.set(0, 1, 0);
    _quat.setFromUnitVectors(up, dir.normalize());
    mesh.quaternion.copy(_quat);
    sim.scene.add(mesh);
    sim.beams.push({ mesh, life: 0.13, maxLife: 0.13 });
  };

  const spawnBulletTracer = (origin: THREE.Vector3, target: THREE.Vector3, colorHex: number, isHeavy: boolean) => {
    const sim = simRef.current;
    if (!sim.scene || !sim.bulletGeo) return;
    const dir = _vec3C.subVectors(target, origin).normalize();
    const mat = new THREE.MeshBasicMaterial({
      color: isHeavy ? colorHex : 0xffe89e,
      transparent: true,
      opacity: 1,
    });
    const mesh = new THREE.Mesh(sim.bulletGeo, mat);
    mesh.position.copy(origin);
    mesh.scale.set(isHeavy ? 1.5 : 1.0, isHeavy ? 2.4 : 1.8, isHeavy ? 1.5 : 1.0);
    const up = _vec3B.set(0, 1, 0);
    _quat.setFromUnitVectors(up, dir);
    mesh.quaternion.copy(_quat);
    sim.scene.add(mesh);
    const speed = isHeavy ? 52 : 42;
    sim.bullets.push({
      mesh,
      vel: dir.clone().multiplyScalar(speed),
      life: 0.42,
    });
  };

  const spawnParticles = (pos: THREE.Vector3, colorHex: number, count: number, speed = 4.5) => {
    const sim = simRef.current;
    if (!sim.scene || !sim.particleGeo) return;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(sim.particleGeo, mat);
      mesh.position.copy(pos);
      const scale = 0.65 + Math.random() * 0.9;
      mesh.scale.setScalar(scale);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * speed * 2,
        (Math.random() - 0.3) * speed * 2,
        (Math.random() - 0.5) * speed * 1.4
      );
      sim.scene.add(mesh);
      sim.particles.push({ mesh, vel, life: 0.32 + Math.random() * 0.25, maxLife: 0.57 });
    }
  };

  const ejectShell = (rig: WeaponRig, colorHex: number) => {
    const sim = simRef.current;
    if (!sim.scene || !sim.shellGeo) return;
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.28,
      metalness: 0.85,
    });
    const mesh = new THREE.Mesh(sim.shellGeo, mat);
    const worldPos = _vec3A.copy(rig.ejectionLocal);
    rig.group.localToWorld(worldPos);
    mesh.position.copy(worldPos);
    const sideDir = propsRef.current.settings.leftHanded ? -1 : 1;
    const vel = new THREE.Vector3(
      sideDir * (1.2 + Math.random() * 0.9),
      1.35 + Math.random() * 0.65,
      -0.3 + Math.random() * 0.5
    );
    const rotVel = new THREE.Vector3(
      (Math.random() - 0.5) * 18,
      (Math.random() - 0.5) * 18,
      (Math.random() - 0.5) * 18
    );
    sim.scene.add(mesh);
    sim.shells.push({ mesh, vel, rotVel, life: 0.85 });
  };

  const sampleCrosshairColor = () => {
    const video = videoRef.current;
    const canvas = sampleCanvasRef.current;
    const sim = simRef.current;
    if (!cameraActive || !video || !canvas || video.readyState < 2) {
      sim.colorLock = { locked: false, isCrit: false, color: null, strength: 0 };
      return;
    }
    const now = performance.now();
    if (now - sim.lastSampleAt < 110) return;
    sim.lastSampleAt = now;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const size = 24;
    ctx.drawImage(video, Math.max(0, video.videoWidth / 2 - size), Math.max(0, video.videoHeight / 2 - size), size * 2, size * 2, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data;

    let redHits = 0;
    let blueHits = 0;
    let centerRed = 0;
    let centerBlue = 0;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const isCenter = x >= 8 && x <= 15 && y >= 8 && y <= 15;

        if (r > 135 && r > g * 1.45 && r > b * 1.45) {
          redHits++;
          if (isCenter) centerRed++;
        } else if (b > 130 && b > r * 1.45 && b > g * 1.15) {
          blueHits++;
          if (isCenter) centerBlue++;
        }
      }
    }

    const total = size * size;
    const enemyColor: 'red' | 'blue' | 'either' =
      propsRef.current.myTeam === 'red' ? 'blue' : propsRef.current.myTeam === 'blue' ? 'red' : 'either';

    const redRatio = redHits / total;
    const blueRatio = blueHits / total;

    if ((enemyColor === 'red' || enemyColor === 'either') && redRatio > 0.14) {
      sim.colorLock = { locked: true, isCrit: centerRed > 18, color: 'red', strength: Math.min(1, redRatio * 2.5) };
    } else if ((enemyColor === 'blue' || enemyColor === 'either') && blueRatio > 0.14) {
      sim.colorLock = { locked: true, isCrit: centerBlue > 18, color: 'blue', strength: Math.min(1, blueRatio * 2.5) };
    } else {
      sim.colorLock = { locked: false, isCrit: false, color: null, strength: 0 };
    }
  };

  useImperativeHandle(ref, () => ({
    fire: (weaponId: WeaponId, damageBoostActive: boolean): ARShotResult => {
      const sim = simRef.current;
      const w = WEAPONS[weaponId];
      const rig = sim.weapons?.[weaponId];
      const boost = damageBoostActive ? 1.5 : 1;
      const adsScale = propsRef.current.isAds ? 0.52 : 1.0;

      sim.recoil = Math.min(1.25, sim.recoil + w.recoil * 2.9 * adsScale);
      sim.slideKick = 1.0;
      sim.inspectRemaining = 0;
      sim.muzzleTimer = weaponId === 'rail_sniper' ? 0.14 : 0.08;
      if (weaponId === 'scatter_shotgun') sim.pumpProgress = 1.0;
      if (weaponId === 'plasma_cannon') sim.spinSpeed = 26;

      if (rig && sim.camera && sim.scene) {
        const muzzleWorld = _vec3A.copy(rig.muzzleLocal);
        rig.group.localToWorld(muzzleWorld);
        rig.muzzleLight.intensity = weaponId === 'rail_sniper' ? 9.5 : 5.8;
        rig.muzzleFlashMesh.visible = true;
        rig.muzzleFlashMesh.rotation.z = Math.random() * Math.PI;
        (rig.muzzleFlashMesh.material as THREE.MeshBasicMaterial).opacity = 1;

        if (w.ejectsShell) {
          ejectShell(rig, w.shellColorHex);
        }

        // Laser tracer(s) + physical 3D glowing bullet projectiles
        const pelletCount = w.pellets;
        for (let p = 0; p < pelletCount; p++) {
          const spreadFactor = propsRef.current.isAds ? 0.065 : 0.14;
          const spreadX = pelletCount > 1 ? (Math.random() - 0.5) * spreadFactor : 0;
          const spreadY = pelletCount > 1 ? (Math.random() - 0.5) * spreadFactor : 0;
          _raycaster.setFromCamera(new THREE.Vector2(spreadX, spreadY), sim.camera);
          const endPoint = _vec3B.copy(_raycaster.ray.origin).addScaledVector(_raycaster.ray.direction, 28);
          if (propsRef.current.settings.bulletTracers) {
            spawnBulletTracer(muzzleWorld, endPoint, w.colorHex, weaponId === 'rail_sniper' || weaponId === 'plasma_cannon');
          }
          spawnBeam(muzzleWorld, endPoint, w.colorHex, w.beamWidth);
        }
        if (propsRef.current.settings.bulletTracers) {
          spawnParticles(muzzleWorld, 0xffdca0, 4, 2.2);
        }

        // Raycast against 3D Simulator Holo-Drones
        if (propsRef.current.simulatorMode && sim.drones.length > 0) {
          _raycaster.setFromCamera(_centerNdc, sim.camera);
          const hitMeshes: THREE.Object3D[] = [];
          sim.drones.forEach((d) => {
            hitMeshes.push(d.critMesh, d.bodyMesh);
            d.group.children.forEach((c) => {
              if (c.userData?.targetId) hitMeshes.push(c);
            });
          });
          const hits = _raycaster.intersectObjects(hitMeshes, false);

          let targetDrone: SimTarget | undefined;
          let isCrit = false;
          let hitPoint = new THREE.Vector3();

          if (hits.length > 0) {
            const first = hits[0];
            const tid = first.object.userData?.targetId as string | undefined;
            targetDrone = sim.drones.find((d) => d.id === tid);
            isCrit = Boolean(first.object.userData?.isCrit);
            hitPoint.copy(first.point);
          } else if (propsRef.current.settings.aimAssist || weaponId === 'scatter_shotgun') {
            const assistCone = weaponId === 'scatter_shotgun' ? 0.26 : propsRef.current.isAds ? 0.18 : 0.14;
            let bestDist = assistCone;
            for (const d of sim.drones) {
              const projected = _vec3C.copy(d.group.position).project(sim.camera);
              const screenDist = Math.hypot(projected.x, projected.y);
              if (projected.z < 1 && screenDist < bestDist) {
                bestDist = screenDist;
                targetDrone = d;
                isCrit = screenDist < 0.055;
                hitPoint.copy(d.group.position);
              }
            }
          }

          if (targetDrone) {
            const rawDmg = w.pellets > 1 ? w.damage * w.pellets : w.damage;
            const totalDmg = Math.round(rawDmg * boost * (isCrit ? w.critMultiplier : 1));
            let remaining = totalDmg;
            let shieldBroken = false;
            if (targetDrone.shield > 0) {
              const absorbed = Math.min(targetDrone.shield, remaining);
              targetDrone.shield -= absorbed;
              remaining -= absorbed;
              if (targetDrone.shield === 0 && absorbed > 0) shieldBroken = true;
            }
            if (remaining > 0) {
              targetDrone.hp = Math.max(0, targetDrone.hp - remaining);
            }
            targetDrone.hitFlashTimer = 0.14;
            if (weaponId === 'rail_sniper' || isCrit) {
              sim.hitstopTimer = 0.036;
            }

            const proj = _vec3C.copy(hitPoint).project(sim.camera);
            const sx = (proj.x * 0.5 + 0.5) * 100;
            const sy = (-proj.y * 0.5 + 0.5) * 100;

            spawnParticles(hitPoint, isCrit ? 0xfacc15 : w.colorHex, isCrit ? 16 : 9, 4.2);

            let eliminated = false;
            if (targetDrone.hp <= 0) {
              eliminated = true;
              spawnParticles(targetDrone.group.position, targetDrone.teamColor, 26, 6.4);
              sim.scene.remove(targetDrone.group);
              disposeObjectTree(targetDrone.group);
              sim.drones = sim.drones.filter((d) => d.id !== targetDrone!.id);
            }

            return {
              hitType: 'drone',
              isCrit,
              damage: totalDmg,
              shieldBroken,
              eliminated,
              targetName: targetDrone.name,
              screenX: Math.min(82, Math.max(18, sx)),
              screenY: Math.min(72, Math.max(22, sy)),
              isElite: targetDrone.isElite,
            };
          }
        }
      }

      if (sim.colorLock.locked) {
        const rawDmg = w.pellets > 1 ? w.damage * Math.max(3, Math.round(w.pellets * 0.8)) : w.damage;
        const totalDmg = Math.round(rawDmg * boost * (sim.colorLock.isCrit ? w.critMultiplier : 1));
        return {
          hitType: 'color_target',
          isCrit: sim.colorLock.isCrit,
          damage: totalDmg,
          shieldBroken: false,
          eliminated: false,
          targetName: sim.colorLock.color === 'red' ? 'RED TARGET' : 'BLUE TARGET',
          screenX: 50,
          screenY: 46,
        };
      }

      return {
        hitType: 'none',
        isCrit: false,
        damage: 0,
        shieldBroken: false,
        eliminated: false,
        screenX: 50,
        screenY: 50,
      };
    },

    triggerReload: (durationMs: number) => {
      const sim = simRef.current;
      sim.reloadDuration = durationMs / 1000;
      sim.reloadRemaining = sim.reloadDuration;
      sim.inspectRemaining = 0;
    },

    triggerInspect: () => {
      simRef.current.inspectRemaining = 2.0;
    },

    triggerEmpVisual: () => {
      const sim = simRef.current;
      sim.empFlash = 1.0;
      let hitCount = 0;
      if (sim.scene) {
        for (const d of sim.drones) {
          d.shield = 0;
          d.hp = Math.max(1, d.hp - 35);
          d.telegraphTime = 0;
          d.fireCooldown = 3.5;
          d.hitFlashTimer = 0.25;
          spawnParticles(d.group.position, 0x38bdf8, 12, 5);
          hitCount++;
        }
      }
      return hitCount;
    },

    nudgeAim: (dx: number, dy: number) => {
      const sim = simRef.current;
      const s = propsRef.current.settings;
      const isScopedSniper = propsRef.current.isAds && propsRef.current.activeWeapon === 'rail_sniper';
      const zoomMult = isScopedSniper ? s.scopeSensitivity : propsRef.current.isAds ? s.adsSensitivity : 1;
      const sens = s.touchSensitivity * zoomMult;
      const ySign = s.invertY ? -1 : 1;
      sim.targetTiltX = THREE.MathUtils.clamp(sim.targetTiltX + dx * 0.008 * sens, -1, 1);
      sim.targetTiltY = THREE.MathUtils.clamp(sim.targetTiltY + dy * 0.008 * sens * ySign, -1, 1);
      if (propsRef.current.isPlaying) {
        propsRef.current.onHeadingDelta?.(dx * 0.28 * sens);
        for (const d of sim.drones) {
          d.baseX = THREE.MathUtils.clamp(d.baseX - dx * 0.022 * sens, -6.5, 6.5);
          d.baseY = THREE.MathUtils.clamp(d.baseY - dy * 0.012 * sens * ySign, -1.6, 2.2);
        }
      }
    },

    getColorLock: () => simRef.current.colorLock,
  }));

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      propsRef.current.settings.fov,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.05,
      100
    );
    camera.position.set(0, 0, 0);
    scene.add(camera);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0x9bd7ff, 0x1a1c36, 1.45);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.35);
    keyLight.position.set(3.5, 5.5, 4.5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.75);
    rimLight.position.set(-4, 2, -5);
    scene.add(rimLight);

    const weapons = buildAllWeapons(renderer);
    const weaponPivot = new THREE.Group();
    camera.add(weaponPivot);
    Object.values(weapons).forEach((w) => {
      w.group.visible = w.id === propsRef.current.activeWeapon;
      weaponPivot.add(w.group);
    });

    const sim = simRef.current;
    sim.scene = scene;
    sim.camera = camera;
    sim.weapons = weapons;
    sim.particleGeo = new THREE.OctahedronGeometry(0.065, 0);
    sim.beamGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
    sim.shellGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.048, 8);
    sim.shellGeo.rotateZ(Math.PI / 2);
    sim.bulletGeo = new THREE.CapsuleGeometry(0.018, 0.14, 4, 8);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onOrientation = (e: DeviceOrientationEvent) => {
      const s = propsRef.current.settings;
      if (propsRef.current.isPlaying) {
        const iosHeading = (e as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading;
        if (typeof iosHeading === 'number' && Number.isFinite(iosHeading)) {
          propsRef.current.onAbsoluteHeading?.((iosHeading + 360) % 360);
        } else if (typeof e.alpha === 'number' && Number.isFinite(e.alpha) && e.absolute) {
          propsRef.current.onAbsoluteHeading?.((360 - e.alpha + 360) % 360);
        }
      }
      if (!s.gyroEnabled) return;
      const adsMult = propsRef.current.isAds ? s.adsSensitivity : 1;
      const gamma = (e.gamma ?? 0) * s.gyroSensitivity * adsMult;
      const beta = ((e.beta ?? 60) - 60) * s.gyroSensitivity * adsMult;
      const ySign = s.invertY ? -1 : 1;
      sim.targetTiltX = THREE.MathUtils.clamp(gamma / 40, -1, 1);
      sim.targetTiltY = THREE.MathUtils.clamp((beta / 45) * ySign, -1, 1);
    };
    window.addEventListener('deviceorientation', onOrientation);
    window.addEventListener('deviceorientationabsolute', onOrientation as EventListener);

    let activePointerId: number | null = null;
    let lastX = 0;
    let lastY = 0;
    const onPointerDown = (e: PointerEvent) => {
      if (activePointerId !== null) return;
      activePointerId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (activePointerId === null || e.pointerId !== activePointerId) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      const s = propsRef.current.settings;
      const isScopedSniper = propsRef.current.isAds && propsRef.current.activeWeapon === 'rail_sniper';
      const adsMult = isScopedSniper ? s.scopeSensitivity : propsRef.current.isAds ? s.adsSensitivity : 1;
      const sens = s.touchSensitivity * adsMult;
      const ySign = s.invertY ? -1 : 1;

      sim.targetTiltX = THREE.MathUtils.clamp(sim.targetTiltX + dx * 0.008 * sens, -1, 1);
      sim.targetTiltY = THREE.MathUtils.clamp(sim.targetTiltY + dy * 0.008 * sens * ySign, -1, 1);
      if (propsRef.current.isPlaying) {
        propsRef.current.onHeadingDelta?.(dx * 0.28 * sens);
        for (const d of sim.drones) {
          d.baseX = THREE.MathUtils.clamp(d.baseX - dx * 0.022 * sens, -6.5, 6.5);
          d.baseY = THREE.MathUtils.clamp(d.baseY - dy * 0.012 * sens * ySign, -1.6, 2.2);
        }
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId === activePointerId) activePointerId = null;
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const onContextLost = (e: Event) => e.preventDefault();
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function clearDrones() {
      for (const d of sim.drones) {
        scene.remove(d.group);
        disposeObjectTree(d.group);
      }
      sim.drones = [];
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      if (sim.hitstopTimer > 0) {
        sim.hitstopTimer = Math.max(0, sim.hitstopTimer - dt);
        renderer.render(scene, camera);
        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
        return;
      }

      elapsed += dt;
      const p = propsRef.current;

      if (p.isPlaying) {
        sampleCrosshairColor();
      }

      if (sim.lastWeapon !== p.activeWeapon) {
        sim.lastWeapon = p.activeWeapon;
        sim.switchAnim = 1.0;
        sim.reloadRemaining = 0;
        sim.inspectRemaining = 0;
        Object.values(weapons).forEach((rig) => {
          rig.group.visible = rig.id === p.activeWeapon;
        });
      }

      const activeRig = weapons[p.activeWeapon];
      const wDef = WEAPONS[p.activeWeapon];
      sim.recoil = THREE.MathUtils.damp(sim.recoil, 0, 14, dt);
      sim.slideKick = THREE.MathUtils.damp(sim.slideKick, 0, 18, dt);
      sim.switchAnim = THREE.MathUtils.damp(sim.switchAnim, 0, 10, dt);
      sim.adsBlend = THREE.MathUtils.damp(sim.adsBlend, p.isAds && !p.isShowcase ? 1 : 0, 13, dt);
      sim.tiltX = THREE.MathUtils.damp(sim.tiltX, sim.targetTiltX, 7, dt);
      sim.tiltY = THREE.MathUtils.damp(sim.tiltY, sim.targetTiltY, 7, dt);

      // Smooth FOV zoom during ADS
      const targetFov = p.settings.fov - (p.isAds && !p.isShowcase ? wDef.adsFovDelta : 0);
      if (Math.abs(camera.fov - targetFov) > 0.08) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 12, dt);
        camera.updateProjectionMatrix();
      }

      if (activePointerId === null) {
        sim.targetTiltX = THREE.MathUtils.damp(sim.targetTiltX, 0, 2.0, dt);
        sim.targetTiltY = THREE.MathUtils.damp(sim.targetTiltY, 0, 2.0, dt);
      }

      // Hide 3D sniper mesh cleanly when looking through the telescopic lens overlay
      const sniperScoped = p.isAds && !p.isShowcase && p.activeWeapon === 'rail_sniper' && p.settings.scopeOverlay && sim.adsBlend > 0.65;
      activeRig.group.visible = !sniperScoped;

      if (p.isShowcase) {
        activeRig.group.position.set(
          Math.sin(elapsed * 0.7) * 0.03,
          0.07 + Math.sin(elapsed * 1.35) * 0.032,
          -0.96
        );
        activeRig.group.rotation.set(
          0.11 + Math.sin(elapsed * 0.65) * 0.05,
          -Math.PI * 0.36 + Math.sin(elapsed * 0.5) * 0.38,
          0.05
        );
        activeRig.group.scale.setScalar(1.22);
      } else {
        const handSign = p.settings.leftHanded ? -1 : 1;
        const bobScale = 1 - sim.adsBlend * 0.72;
        const bobSpeed = p.isWalking ? 9.5 : 1.9;
        const bobAmp = (p.isWalking ? 0.02 : 0.007) * bobScale;
        sim.walkPhase += dt * bobSpeed;
        const bobX = Math.cos(sim.walkPhase * 0.5) * bobAmp;
        const bobY = Math.sin(sim.walkPhase) * bobAmp;

        let reloadDip = 0;
        let reloadSpin = 0;
        if (sim.reloadRemaining > 0) {
          sim.reloadRemaining = Math.max(0, sim.reloadRemaining - dt);
          const progress = 1 - sim.reloadRemaining / Math.max(0.01, sim.reloadDuration);
          reloadDip = Math.sin(progress * Math.PI) * 0.28;
          reloadSpin = progress * Math.PI * 2;
        }

        let inspectYaw = 0;
        let inspectRoll = 0;
        let inspectX = 0;
        if (sim.inspectRemaining > 0) {
          sim.inspectRemaining = Math.max(0, sim.inspectRemaining - dt);
          const progress = 1 - sim.inspectRemaining / 2.0;
          const wave = Math.sin(progress * Math.PI);
          inspectYaw = wave * 0.95 * handSign;
          inspectRoll = wave * 0.45 * handSign;
          inspectX = -wave * 0.14 * handSign;
        }

        const restX = activeRig.restPosition.x * handSign;
        const restRotY = activeRig.restRotation.y * handSign;
        const posX = THREE.MathUtils.lerp(restX, activeRig.adsPosition.x, sim.adsBlend);
        const posY = THREE.MathUtils.lerp(activeRig.restPosition.y, activeRig.adsPosition.y, sim.adsBlend);
        const posZ = THREE.MathUtils.lerp(activeRig.restPosition.z, activeRig.adsPosition.z, sim.adsBlend);
        const rotX = THREE.MathUtils.lerp(activeRig.restRotation.x, activeRig.adsRotation.x, sim.adsBlend);
        const rotY = THREE.MathUtils.lerp(restRotY, activeRig.adsRotation.y, sim.adsBlend);

        const recoilZ = sim.recoil * 0.13;
        const recoilPitch = sim.recoil * 0.2;

        activeRig.group.scale.setScalar(1.0);
        activeRig.group.position.set(
          posX + inspectX + bobX - sim.tiltX * 0.036 * bobScale,
          posY + bobY - reloadDip - sim.switchAnim * 0.25 + sim.tiltY * 0.028 * bobScale,
          posZ + recoilZ
        );
        activeRig.group.rotation.set(
          rotX + recoilPitch - sim.switchAnim * 0.55 + reloadSpin * 0.14,
          rotY + inspectYaw - sim.tiltX * 0.08 * bobScale,
          activeRig.restRotation.z * handSign + inspectRoll + sim.tiltX * 0.05 * bobScale + reloadSpin
        );
      }

      // Blowback slide/bolt kickback animation
      if (activeRig.slideGroup) {
        activeRig.slideGroup.position.z = sim.slideKick * 0.052;
      }

      // Muzzle flash decay
      if (sim.muzzleTimer > 0) {
        sim.muzzleTimer = Math.max(0, sim.muzzleTimer - dt);
        const factor = sim.muzzleTimer / 0.1;
        activeRig.muzzleLight.intensity = factor * 6;
        (activeRig.muzzleFlashMesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, factor);
      } else {
        activeRig.muzzleLight.intensity = 0;
        activeRig.muzzleFlashMesh.visible = false;
      }

      if (activeRig.spinGroup) {
        sim.spinSpeed = THREE.MathUtils.damp(sim.spinSpeed, p.isShowcase ? 1.8 : 0.8, 4.2, dt);
        activeRig.spinGroup.rotation.z += sim.spinSpeed * dt;
      }
      if (activeRig.pumpGroup) {
        sim.pumpProgress = Math.max(0, sim.pumpProgress - dt * 3.1);
        activeRig.pumpGroup.position.z = Math.sin(sim.pumpProgress * Math.PI) * 0.095;
      }
      const corePulse = 1.85 + Math.sin(elapsed * 5.0) * 0.5 + sim.empFlash * 1.6;
      activeRig.emissiveMaterials.forEach((m) => {
        m.emissiveIntensity = corePulse;
      });
      sim.empFlash = Math.max(0, sim.empFlash - dt * 2.4);

      // Update Simulator 3D Holo-Drones
      if (p.isPlaying && p.simulatorMode) {
        const desiredCount = 3;
        sim.droneSpawnTimer -= dt;
        if (sim.drones.length < desiredCount && sim.droneSpawnTimer <= 0) {
          const enemyColor = p.myTeam === 'red' ? 0x38bdf8 : p.myTeam === 'blue' ? 0xf43f5e : Math.random() > 0.5 ? 0xf43f5e : 0x38bdf8;
          const isElite = Math.random() < 0.25;
          const drone = createHoloDrone(`drone_${sim.droneIdSeq++}`, enemyColor, isElite);
          scene.add(drone.group);
          sim.drones.push(drone);
          sim.droneSpawnTimer = 1.3;
        }

        for (const d of sim.drones) {
          d.orbitPhase += dt * d.orbitSpeed;
          d.group.position.x = d.baseX + Math.sin(d.orbitPhase) * d.orbitAmpX;
          d.group.position.y = d.baseY + Math.cos(d.orbitPhase * 1.3) * d.orbitAmpY;
          d.group.position.z = d.baseZ + Math.sin(d.orbitPhase * 0.6) * 1.4;
          d.group.lookAt(camera.position);

          d.shieldRing.visible = d.shield > 0;
          d.shieldRing.rotation.z += dt * 1.8;
          d.shieldRing.rotation.x = Math.sin(elapsed * 2 + d.orbitPhase) * 0.4;
          d.critMesh.rotation.y += dt * 2.8;

          const hpFrac = THREE.MathUtils.clamp(d.hp / d.maxHp, 0.01, 1);
          d.hpBarFill.scale.x = hpFrac;
          d.hpBarFill.position.x = -(1 - hpFrac) * 0.44 * (d.isElite ? 1.24 : 1);

          const bodyMat = d.bodyMesh.material as THREE.MeshStandardMaterial;
          if (d.hitFlashTimer > 0) {
            d.hitFlashTimer = Math.max(0, d.hitFlashTimer - dt);
            bodyMat.emissive.setHex(0xffffff);
            bodyMat.emissiveIntensity = 1.6;
          } else {
            bodyMat.emissive.setHex(0x000000);
            bodyMat.emissiveIntensity = 0;
          }

          d.fireCooldown -= dt;
          const laserMat = d.chargeLaser.material as THREE.MeshBasicMaterial;
          if (d.fireCooldown <= 0.85 && d.fireCooldown > 0) {
            d.telegraphTime += dt;
            laserMat.opacity = 0.3 + Math.sin(elapsed * 32) * 0.28;
          } else if (d.fireCooldown <= 0) {
            laserMat.opacity = 0;
            d.fireCooldown = 4.2 + Math.random() * 2.8;
            d.telegraphTime = 0;
            p.onDroneAttack(d.isElite ? 16 : 10, d.name);
          } else {
            laserMat.opacity = 0;
          }
        }
      } else if (sim.drones.length > 0) {
        clearDrones();
      }

      // Beams
      for (let i = sim.beams.length - 1; i >= 0; i--) {
        const b = sim.beams[i];
        b.life -= dt;
        if (b.life <= 0) {
          scene.remove(b.mesh);
          (b.mesh.material as THREE.Material).dispose();
          sim.beams.splice(i, 1);
        } else {
          (b.mesh.material as THREE.MeshBasicMaterial).opacity = b.life / b.maxLife;
        }
      }

      // Shell casings physics
      for (let i = sim.shells.length - 1; i >= 0; i--) {
        const s = sim.shells[i];
        s.life -= dt;
        if (s.life <= 0) {
          scene.remove(s.mesh);
          (s.mesh.material as THREE.Material).dispose();
          sim.shells.splice(i, 1);
        } else {
          s.mesh.position.addScaledVector(s.vel, dt);
          s.vel.y -= 9.2 * dt;
          s.mesh.rotation.x += s.rotVel.x * dt;
          s.mesh.rotation.y += s.rotVel.y * dt;
          s.mesh.rotation.z += s.rotVel.z * dt;
        }
      }

      // Tracer bullets flying downrange
      for (let i = sim.bullets.length - 1; i >= 0; i--) {
        const bl = sim.bullets[i];
        bl.life -= dt;
        if (bl.life <= 0) {
          scene.remove(bl.mesh);
          (bl.mesh.material as THREE.Material).dispose();
          sim.bullets.splice(i, 1);
        } else {
          bl.mesh.position.addScaledVector(bl.vel, dt);
          (bl.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, bl.life / 0.16);
        }
      }

      // Sparks
      for (let i = sim.particles.length - 1; i >= 0; i--) {
        const pt = sim.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          scene.remove(pt.mesh);
          (pt.mesh.material as THREE.Material).dispose();
          sim.particles.splice(i, 1);
        } else {
          pt.mesh.position.addScaledVector(pt.vel, dt);
          pt.vel.y -= 5.8 * dt;
          pt.mesh.rotation.x += dt * 7;
          pt.mesh.rotation.y += dt * 6;
          (pt.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, pt.life / 0.3);
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('deviceorientation', onOrientation);
      window.removeEventListener('deviceorientationabsolute', onOrientation as EventListener);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      clearDrones();
      Object.values(weapons).forEach((w) => disposeObjectTree(w.group));
      sim.particleGeo?.dispose();
      sim.beamGeo?.dispose();
      sim.shellGeo?.dispose();
      sim.bulletGeo?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="fixed inset-0 z-0 overflow-hidden bg-[#050814]">
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${cameraActive && !isShowcase ? 'opacity-0' : 'opacity-100'}`}
        style={{
          background:
            'radial-gradient(ellipse at 50% 25%, rgba(14, 165, 233, 0.24) 0%, rgba(15, 23, 42, 0.85) 52%, #040712 100%)',
        }}
      >
        <div
          className="absolute inset-x-0 bottom-0 h-[54%] opacity-35"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(34,211,238,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.28) 1px, transparent 1px)',
            backgroundSize: '42px 42px',
            transform: 'perspective(380px) rotateX(68deg)',
            transformOrigin: 'bottom center',
            maskImage: 'linear-gradient(to top, rgba(0,0,0,1) 0%, rgba(0,0,0,0) 100%)',
            WebkitMaskImage: 'linear-gradient(to top, rgba(0,0,0,1) 0%, rgba(0,0,0,0) 100%)',
          }}
        />
        <div
          className="absolute inset-x-0 top-[44%] h-[2px]"
          style={{
            background: 'linear-gradient(90deg, transparent, rgba(34,211,238,0.7), rgba(168,85,247,0.6), transparent)',
            boxShadow: '0 0 28px 4px rgba(34,211,238,0.38)',
          }}
        />
      </div>

      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
          cameraActive && !isShowcase ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      <canvas ref={sampleCanvasRef} width={24} height={24} className="hidden" />

      <div ref={mountRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
});
