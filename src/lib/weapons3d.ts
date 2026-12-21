import * as THREE from 'three';
import type { WeaponId } from '../types/game';

export interface WeaponRig {
  id: WeaponId;
  group: THREE.Group;
  muzzleLocal: THREE.Vector3;
  ejectionLocal: THREE.Vector3;
  muzzleLight: THREE.PointLight;
  muzzleFlashMesh: THREE.Mesh;
  emissiveMaterials: THREE.MeshStandardMaterial[];
  spinGroup?: THREE.Object3D;
  pumpGroup?: THREE.Object3D;
  slideGroup?: THREE.Object3D;
  restPosition: THREE.Vector3;
  restRotation: THREE.Euler;
  adsPosition: THREE.Vector3;
  adsRotation: THREE.Euler;
}

function createBrushedMetalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#8b95a5';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y++) {
      const shade = 128 + Math.round((Math.random() - 0.5) * 32);
      ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
      ctx.fillRect(0, y, 512, 1);
    }
    // Machined bevel panel seams & rivet ticks
    ctx.strokeStyle = 'rgba(20,28,44,0.38)';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, 476, 476);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(48, 48, 416, 416);
    for (let x = 64; x < 480; x += 64) {
      ctx.fillStyle = 'rgba(15,23,42,0.45)';
      ctx.beginPath();
      ctx.arc(x, 34, 4, 0, Math.PI * 2);
      ctx.arc(x, 478, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createGripBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#383838';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#cfcfcf';
    for (let y = 4; y < 256; y += 10) {
      for (let x = 4; x < 256; x += 10) {
        const offset = (Math.floor(y / 10) % 2) * 5;
        ctx.beginPath();
        ctx.moveTo(x + offset, y - 3.5);
        ctx.lineTo(x + offset + 3.5, y);
        ctx.lineTo(x + offset, y + 3.5);
        ctx.lineTo(x + offset - 3.5, y);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createPicatinnyRail(length: number, width: number, y: number, zCenter: number, mat: THREE.Material): THREE.Group {
  const rail = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(width, 0.012, length), mat);
  base.position.set(0, y, zCenter);
  rail.add(base);
  const toothCount = Math.max(4, Math.floor(length / 0.032));
  const step = length / toothCount;
  for (let i = 0; i < toothCount; i++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(width * 1.12, 0.011, step * 0.52), mat);
    tooth.position.set(0, y + 0.009, zCenter - length / 2 + step * (i + 0.5));
    rail.add(tooth);
  }
  return rail;
}

function createReflexOptic(
  accentMat: THREE.Material,
  housingMat: THREE.Material,
  reticleColor: number,
  size = 1.0
): THREE.Group {
  const g = new THREE.Group();
  const mount = new THREE.Mesh(new THREE.BoxGeometry(0.052 * size, 0.02 * size, 0.095 * size), housingMat);
  g.add(mount);

  const hoodTop = new THREE.Mesh(new THREE.BoxGeometry(0.054 * size, 0.009 * size, 0.072 * size), housingMat);
  hoodTop.position.set(0, 0.056 * size, 0);
  g.add(hoodTop);

  for (const sx of [-0.025 * size, 0.025 * size]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.008 * size, 0.052 * size, 0.072 * size), housingMat);
    side.position.set(sx, 0.031 * size, 0);
    g.add(side);
  }

  // Tinted anti-reflective optic glass
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.042 * size, 0.042 * size),
    new THREE.MeshBasicMaterial({
      color: reticleColor,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  glass.position.set(0, 0.033 * size, -0.005 * size);
  g.add(glass);

  // Crisp glowing dot reticle inside glass
  const dot = new THREE.Mesh(
    new THREE.CircleGeometry(0.0038 * size, 12),
    new THREE.MeshBasicMaterial({ color: reticleColor, side: THREE.DoubleSide })
  );
  dot.position.set(0, 0.033 * size, -0.004 * size);
  g.add(dot);

  // Accent adjustment turret
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.007 * size, 0.007 * size, 0.012 * size, 12), accentMat);
  dial.position.set(0.03 * size, 0.031 * size, 0);
  dial.rotation.z = Math.PI / 2;
  g.add(dial);

  return g;
}

function makeMuzzleFlash(colorHex: number, radius = 0.09): THREE.Mesh {
  const geo = new THREE.OctahedronGeometry(radius, 0);
  geo.scale(1.1, 1.1, 2.5);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  return mesh;
}

function createExtrudedProfile(points: Array<[number, number]>, depth: number, bevel = 0.006): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(Math.PI / 2);
  return geo;
}

export function buildAllWeapons(renderer: THREE.WebGLRenderer): Record<WeaponId, WeaponRig> {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const brushedMap = createBrushedMetalTexture(maxAniso);
  const gripBump = createGripBumpTexture(maxAniso);

  const polymerBlack = new THREE.MeshStandardMaterial({
    color: 0x161b24,
    roughness: 0.84,
    metalness: 0.12,
    bumpMap: gripBump,
    bumpScale: 0.01,
  });

  const tacticalTan = new THREE.MeshStandardMaterial({
    color: 0x6b5b47,
    roughness: 0.68,
    metalness: 0.18,
    bumpMap: gripBump,
    bumpScale: 0.006,
  });

  const gunmetal = new THREE.MeshStandardMaterial({
    color: 0x262f3e,
    roughness: 0.36,
    metalness: 0.82,
    bumpMap: brushedMap,
    bumpScale: 0.005,
  });

  const darkAnodized = new THREE.MeshStandardMaterial({
    color: 0x151923,
    roughness: 0.32,
    metalness: 0.88,
    bumpMap: brushedMap,
    bumpScale: 0.004,
  });

  const brushedSteel = new THREE.MeshPhysicalMaterial({
    color: 0xc2cddb,
    roughness: 0.16,
    metalness: 0.96,
    clearcoat: 0.3,
    bumpMap: brushedMap,
    bumpScale: 0.003,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4a947,
    roughness: 0.24,
    metalness: 0.92,
  });

  const shellRedMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.48,
    metalness: 0.1,
  });

  // 1. MX-9 TACTICAL PISTOL (Realistic blowback slide, serrations, laser module, micro reflex)
  const buildPulseBlaster = (): WeaponRig => {
    const group = new THREE.Group();
    const cyanGlow = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 2.0,
      roughness: 0.2,
      metalness: 0.1,
    });

    // Lower chamfered polymer frame
    const frameGeo = createExtrudedProfile(
      [
        [-0.22, -0.015],
        [0.24, -0.015],
        [0.26, 0.032],
        [-0.22, 0.032],
      ],
      0.056,
      0.005
    );
    const frame = new THREE.Mesh(frameGeo, polymerBlack);
    group.add(frame);

    // Flared magwell & extended magazine baseplate
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.195, 0.084), polymerBlack);
    grip.position.set(0, -0.105, 0.145);
    grip.rotation.x = 0.28;
    group.add(grip);
    const magPlate = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.028, 0.092), darkAnodized);
    magPlate.position.set(0, -0.205, 0.174);
    magPlate.rotation.x = 0.28;
    group.add(magPlate);

    // Trigger guard & trigger blade
    const tgBottom = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.014, 0.105), polymerBlack);
    tgBottom.position.set(0, -0.064, 0.045);
    group.add(tgBottom);
    const tgFront = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.052, 0.014), polymerBlack);
    tgFront.position.set(0, -0.04, -0.005);
    group.add(tgFront);
    const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.036, 0.012), brushedSteel);
    trigger.position.set(0, -0.032, 0.06);
    trigger.rotation.x = 0.35;
    group.add(trigger);

    // Under-barrel Picatinny rail + tactical light/laser module
    group.add(createPicatinnyRail(0.14, 0.042, -0.024, -0.13, darkAnodized));
    const laserBox = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.038, 0.105), gunmetal);
    laserBox.position.set(0, -0.048, -0.145);
    group.add(laserBox);
    const laserLens = new THREE.Mesh(new THREE.CircleGeometry(0.01, 14), cyanGlow);
    laserLens.position.set(0, -0.048, -0.199);
    group.add(laserLens);

    // Inner steel barrel (stays stationary during blowback)
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.34, 16), brushedSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.064, -0.125);
    group.add(barrel);

    // Reciprocating blowback slide group
    const slideGroup = new THREE.Group();
    const slideGeo = createExtrudedProfile(
      [
        [-0.21, 0.032],
        [0.24, 0.032],
        [0.255, 0.098],
        [0.18, 0.112],
        [-0.19, 0.112],
        [-0.225, 0.088],
      ],
      0.06,
      0.006
    );
    const slide = new THREE.Mesh(slideGeo, gunmetal);
    slideGroup.add(slide);

    // Slide serration grooves (rear & front)
    for (let i = 0; i < 6; i++) {
      for (const sx of [-0.034, 0.034]) {
        const rearSerr = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.048, 0.009), darkAnodized);
        rearSerr.position.set(sx, 0.072, 0.14 - i * 0.016);
        slideGroup.add(rearSerr);
      }
    }

    // Ejection port cutout showing brass barrel hood
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.02, 0.062), brassMat);
    hood.position.set(0.012, 0.092, -0.02);
    slideGroup.add(hood);

    // Glowing tritium rail strips
    for (const sx of [-0.035, 0.035]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.01, 0.19), cyanGlow);
      strip.position.set(sx, 0.056, -0.1);
      slideGroup.add(strip);
    }

    // Micro reflex optic mounted on slide
    const optic = createReflexOptic(cyanGlow, darkAnodized, 0x22d3ee, 0.85);
    optic.position.set(0, 0.115, 0.08);
    slideGroup.add(optic);

    // Front fiber-optic sight post
    const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.018, 0.018), darkAnodized);
    frontPost.position.set(0, 0.121, -0.21);
    slideGroup.add(frontPost);
    const frontDot = new THREE.Mesh(new THREE.SphereGeometry(0.004, 8, 8), cyanGlow);
    frontDot.position.set(0, 0.124, -0.201);
    slideGroup.add(frontDot);

    group.add(slideGroup);

    // Threaded compensator muzzle brake
    const comp = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.058, 0.045), darkAnodized);
    comp.position.set(0, 0.066, -0.28);
    group.add(comp);

    const muzzleLocal = new THREE.Vector3(0, 0.064, -0.33);
    const muzzleFlashMesh = makeMuzzleFlash(0x22d3ee, 0.08);
    muzzleFlashMesh.position.copy(muzzleLocal);
    group.add(muzzleFlashMesh);

    const muzzleLight = new THREE.PointLight(0x22d3ee, 0, 3.8);
    muzzleLight.position.copy(muzzleLocal);
    group.add(muzzleLight);

    return {
      id: 'pulse_blaster',
      group,
      muzzleLocal,
      ejectionLocal: new THREE.Vector3(0.045, 0.09, 0.0),
      muzzleLight,
      muzzleFlashMesh,
      emissiveMaterials: [cyanGlow],
      slideGroup,
      restPosition: new THREE.Vector3(0.3, -0.26, -0.64),
      restRotation: new THREE.Euler(0.02, -0.1, -0.01),
      adsPosition: new THREE.Vector3(0, -0.145, -0.52),
      adsRotation: new THREE.Euler(0, 0, 0),
    };
  };

  // 2. VIPER-45 VECTOR SMG (NEW! Compact futuristic SMG with angled magwell, suppressor, holo sight)
  const buildBurstSmg = (): WeaponRig => {
    const group = new THREE.Group();
    const amberGlow = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 2.0,
      roughness: 0.2,
      metalness: 0.1,
    });

    // Main boxy receiver (Vector silhouette)
    const body = new THREE.Mesh(
      createExtrudedProfile(
        [
          [-0.24, -0.02],
          [0.24, -0.02],
          [0.26, 0.105],
          [-0.22, 0.105],
          [-0.25, 0.05],
        ],
        0.072,
        0.007
      ),
      darkAnodized
    );
    group.add(body);

    // Side tan accent chassis plates
    for (const sx of [-0.042, 0.042]) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.072, 0.28), tacticalTan);
      plate.position.set(sx, 0.048, 0.03);
      group.add(plate);
    }

    // Extended angled magwell + stick magazine
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.24, 0.06), polymerBlack);
    mag.position.set(0, -0.125, -0.13);
    mag.rotation.x = -0.22;
    group.add(mag);
    const magStrip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.09, 0.012), amberGlow);
    magStrip.position.set(0, -0.135, -0.11);
    magStrip.rotation.x = -0.22;
    group.add(magStrip);

    // Angled foregrip
    const foregrip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.11, 0.046), polymerBlack);
    foregrip.position.set(0, -0.065, -0.225);
    foregrip.rotation.x = 0.25;
    group.add(foregrip);

    // Thick tactical cylindrical suppressor
    const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.26, 20), gunmetal);
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, 0.055, -0.34);
    group.add(suppressor);
    const suppRing = new THREE.Mesh(new THREE.TorusGeometry(0.029, 0.004, 8, 20), amberGlow);
    suppRing.position.set(0, 0.055, -0.445);
    group.add(suppRing);

    // Full-length top Picatinny rail + holographic sight
    group.add(createPicatinnyRail(0.42, 0.048, 0.112, -0.01, darkAnodized));
    const optic = createReflexOptic(amberGlow, gunmetal, 0xfacc15, 1.08);
    optic.position.set(0, 0.126, 0.02);
    group.add(optic);

    // Reciprocating bolt charging handle
    const slideGroup = new THREE.Group();
    const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.018, 0.06), brushedSteel);
    bolt.position.set(-0.02, 0.072, -0.08);
    slideGroup.add(bolt);
    group.add(slideGroup);

    // Compact folding skeleton stock
    const stockBar = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.026, 0.26), darkAnodized);
    stockBar.position.set(0, 0.065, 0.34);
    group.add(stockBar);
    const stockPad = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.13, 0.032), polymerBlack);
    stockPad.position.set(0, 0.025, 0.47);
    group.add(stockPad);

    // Pistol grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.175, 0.076), polymerBlack);
    grip.position.set(0, -0.085, 0.165);
    grip.rotation.x = 0.28;
    group.add(grip);

    const muzzleLocal = new THREE.Vector3(0, 0.055, -0.5);
    const muzzleFlashMesh = makeMuzzleFlash(0xfacc15, 0.085);
    muzzleFlashMesh.position.copy(muzzleLocal);
    group.add(muzzleFlashMesh);

    const muzzleLight = new THREE.PointLight(0xfacc15, 0, 4);
    muzzleLight.position.copy(muzzleLocal);
    group.add(muzzleLight);

    return {
      id: 'burst_smg',
      group,
      muzzleLocal,
      ejectionLocal: new THREE.Vector3(0.05, 0.075, -0.02),
      muzzleLight,
      muzzleFlashMesh,
      emissiveMaterials: [amberGlow],
      slideGroup,
      restPosition: new THREE.Vector3(0.29, -0.27, -0.66),
      restRotation: new THREE.Euler(0.02, -0.1, -0.01),
      adsPosition: new THREE.Vector3(0, -0.16, -0.46),
      adsRotation: new THREE.Euler(0, 0, 0),
    };
  };

  // 3. BREACHER-12 TACTICAL SHOTGUN (Heat shield, tube mag, brass/red shell saddle, pump forend)
  const buildScatterShotgun = (): WeaponRig => {
    const group = new THREE.Group();
    const orangeGlow = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xf97316,
      emissiveIntensity: 2.1,
      roughness: 0.22,
      metalness: 0.12,
    });

    // Machined steel receiver
    const receiver = new THREE.Mesh(
      createExtrudedProfile(
        [
          [-0.17, -0.01],
          [0.19, -0.01],
          [0.21, 0.115],
          [-0.18, 0.115],
        ],
        0.086,
        0.008
      ),
      gunmetal
    );
    group.add(receiver);

    // Side saddle rack with 5 visible red/brass 12-gauge shells!
    const saddlePlate = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.058, 0.175), darkAnodized);
    saddlePlate.position.set(-0.052, 0.052, 0.02);
    group.add(saddlePlate);
    for (let i = 0; i < 5; i++) {
      const shellBody = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.056, 10), shellRedMat);
      shellBody.position.set(-0.06, 0.056, -0.058 + i * 0.03);
      group.add(shellBody);
      const shellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0115, 0.014, 10), brassMat);
      shellBase.position.set(-0.06, 0.026, -0.058 + i * 0.03);
      group.add(shellBase);
    }

    // Heavy upper barrel + lower magazine tube
    const upperBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.62, 18), brushedSteel);
    upperBarrel.rotation.x = Math.PI / 2;
    upperBarrel.position.set(0, 0.086, -0.42);
    group.add(upperBarrel);

    const magTube = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.56, 16), darkAnodized);
    magTube.rotation.x = Math.PI / 2;
    magTube.position.set(0, 0.024, -0.39);
    group.add(magTube);

    // Perforated heat shield with glowing orange cooling vents
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.032, 0.42), darkAnodized);
    shield.position.set(0, 0.105, -0.34);
    group.add(shield);
    for (let i = 0; i < 6; i++) {
      for (const sx of [-0.03, 0.03]) {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.012, 0.032), orangeGlow);
        slot.position.set(sx, 0.105, -0.18 - i * 0.062);
        group.add(slot);
      }
    }

    // Front barrel clamp & breach choke
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.105, 0.034), gunmetal);
    clamp.position.set(0, 0.054, -0.62);
    group.add(clamp);

    // Animated ribbed pump forend
    const pumpGroup = new THREE.Group();
    const pumpBody = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.21, 16), polymerBlack);
    pumpBody.rotation.x = Math.PI / 2;
    pumpBody.position.set(0, 0.022, -0.36);
    pumpGroup.add(pumpBody);
    for (let r = 0; r < 6; r++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.039, 0.005, 8, 16), darkAnodized);
      rib.position.set(0, 0.022, -0.28 - r * 0.03);
      pumpGroup.add(rib);
    }
    const pumpAccent = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.01, 0.12), orangeGlow);
    pumpAccent.position.set(0, 0.022, -0.36);
    pumpGroup.add(pumpAccent);
    group.add(pumpGroup);

    // Ghost-ring rear sight & top rail
    group.add(createPicatinnyRail(0.26, 0.046, 0.12, 0.01, darkAnodized));
    const rearRing = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.004, 8, 18), darkAnodized);
    rearRing.position.set(0, 0.15, 0.1);
    group.add(rearRing);
    const frontBlade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.028, 0.02), orangeGlow);
    frontBlade.position.set(0, 0.132, -0.69);
    group.add(frontBlade);

    // Pistol grip + tactical stock
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.18, 0.086), polymerBlack);
    grip.position.set(0, -0.09, 0.2);
    grip.rotation.x = 0.28;
    group.add(grip);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.105, 0.34), polymerBlack);
    stock.position.set(0, 0.025, 0.38);
    group.add(stock);

    const muzzleLocal = new THREE.Vector3(0, 0.086, -0.76);
    const muzzleFlashMesh = makeMuzzleFlash(0xfb923c, 0.16);
    muzzleFlashMesh.position.copy(muzzleLocal);
    group.add(muzzleFlashMesh);

    const muzzleLight = new THREE.PointLight(0xf97316, 0, 5);
    muzzleLight.position.copy(muzzleLocal);
    group.add(muzzleLight);

    return {
      id: 'scatter_shotgun',
      group,
      muzzleLocal,
      ejectionLocal: new THREE.Vector3(0.06, 0.065, -0.02),
      muzzleLight,
      muzzleFlashMesh,
      emissiveMaterials: [orangeGlow],
      pumpGroup,
      restPosition: new THREE.Vector3(0.3, -0.28, -0.68),
      restRotation: new THREE.Euler(0.02, -0.1, -0.01),
      adsPosition: new THREE.Vector3(0, -0.15, -0.52),
      adsRotation: new THREE.Euler(0, 0, 0),
    };
  };

  // 4. MK-18 RAIL CARBINE (NEW! Iconic modular tactical assault rifle)
  const buildAssaultRifle = (): WeaponRig => {
    const group = new THREE.Group();
    const blueGlow = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 2.0,
      roughness: 0.2,
      metalness: 0.12,
    });

    // Upper & lower receivers
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.068, 0.36), gunmetal);
    upper.position.set(0, 0.078, 0.02);
    group.add(upper);

    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.056, 0.28), darkAnodized);
    lower.position.set(0, 0.018, 0.05);
    group.add(lower);

    // M-LOK free-float quad handguard
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.064, 0.36), tacticalTan);
    handguard.position.set(0, 0.075, -0.34);
    group.add(handguard);

    // Glowing coolant rail slots along handguard
    for (let i = 0; i < 4; i++) {
      for (const sx of [-0.032, 0.032]) {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.014, 0.048), blueGlow);
        slot.position.set(sx, 0.075, -0.22 - i * 0.072);
        group.add(slot);
      }
    }

    // Precision fluted barrel + flash hider muzzle brake
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.24, 16), brushedSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.078, -0.58);
    group.add(barrel);

    const muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.068, 10), darkAnodized);
    muzzleBrake.rotation.x = Math.PI / 2;
    muzzleBrake.position.set(0, 0.078, -0.71);
    group.add(muzzleBrake);

    // Vertical tactical foregrip
    const vGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.125, 14), polymerBlack);
    vGrip.position.set(0, -0.02, -0.32);
    group.add(vGrip);

    // Curved 30-round tactical magazine with translucent window
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.2, 0.074), polymerBlack);
    mag.position.set(0, -0.105, -0.06);
    mag.rotation.x = -0.18;
    group.add(mag);
    const magWindow = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.088, 0.022), brassMat);
    magWindow.position.set(0, -0.1, -0.06);
    magWindow.rotation.x = -0.18;
    group.add(magWindow);

    // Reciprocating bolt carrier group
    const slideGroup = new THREE.Group();
    const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.024, 0.085), brushedSteel);
    bolt.position.set(0.032, 0.082, -0.02);
    slideGroup.add(bolt);
    group.add(slideGroup);

    // Full-length top Picatinny rail + holographic red-dot optic
    group.add(createPicatinnyRail(0.68, 0.046, 0.116, -0.16, darkAnodized));
    const optic = createReflexOptic(blueGlow, darkAnodized, 0x38bdf8, 1.12);
    optic.position.set(0, 0.13, 0.02);
    group.add(optic);

    // Adjustable crane stock + buffer tube
    const bufferTube = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.22, 16), darkAnodized);
    bufferTube.rotation.x = Math.PI / 2;
    bufferTube.position.set(0, 0.078, 0.3);
    group.add(bufferTube);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.12, 0.16), polymerBlack);
    stock.position.set(0, 0.056, 0.42);
    group.add(stock);

    // Pistol grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.17, 0.074), polymerBlack);
    grip.position.set(0, -0.072, 0.15);
    grip.rotation.x = 0.3;
    group.add(grip);

    const muzzleLocal = new THREE.Vector3(0, 0.078, -0.76);
    const muzzleFlashMesh = makeMuzzleFlash(0x38bdf8, 0.11);
    muzzleFlashMesh.position.copy(muzzleLocal);
    group.add(muzzleFlashMesh);

    const muzzleLight = new THREE.PointLight(0x38bdf8, 0, 4.5);
    muzzleLight.position.copy(muzzleLocal);
    group.add(muzzleLight);

    return {
      id: 'assault_rifle',
      group,
      muzzleLocal,
      ejectionLocal: new THREE.Vector3(0.048, 0.082, -0.02),
      muzzleLight,
      muzzleFlashMesh,
      emissiveMaterials: [blueGlow],
      slideGroup,
      restPosition: new THREE.Vector3(0.3, -0.27, -0.68),
      restRotation: new THREE.Euler(0.02, -0.09, -0.01),
      adsPosition: new THREE.Vector3(0, -0.168, -0.45),
      adsRotation: new THREE.Euler(0, 0, 0),
    };
  };

  // 5. LANCER-88 RAIL SNIPER (Long twin electromagnetic rails, 6 coils, precision telescopic scope)
  const buildRailSniper = (): WeaponRig => {
    const group = new THREE.Group();
    const purpleGlow = new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      emissive: 0xa855f7,
      emissiveIntensity: 2.3,
      roughness: 0.18,
      metalness: 0.18,
    });

    // Sleek armored bullpup chassis
    const body = new THREE.Mesh(
      createExtrudedProfile(
        [
          [-0.28, -0.01],
          [0.34, -0.01],
          [0.36, 0.098],
          [0.14, 0.112],
          [-0.26, 0.112],
          [-0.31, 0.058],
        ],
        0.072,
        0.008
      ),
      darkAnodized
    );
    group.add(body);

    // Split upper & lower electromagnetic steel rails
    const upperRail = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.022, 0.84), brushedSteel);
    upperRail.position.set(0, 0.09, -0.44);
    group.add(upperRail);
    const lowerRail = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.022, 0.84), brushedSteel);
    lowerRail.position.set(0, 0.032, -0.44);
    group.add(lowerRail);

    // Glowing plasma accelerator core rod
    const plasmaRod = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.8, 10), purpleGlow);
    plasmaRod.rotation.x = Math.PI / 2;
    plasmaRod.position.set(0, 0.061, -0.43);
    group.add(plasmaRod);

    // 6 Electromagnetic coils
    for (let i = 0; i < 6; i++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.008, 10, 22), purpleGlow);
      coil.position.set(0, 0.061, -0.14 - i * 0.13);
      group.add(coil);
    }

    // Folding bipod under handguard
    for (const sx of [-0.038, 0.038]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.24, 10), gunmetal);
      leg.rotation.x = Math.PI / 2 - 0.12;
      leg.position.set(sx, -0.02, -0.42);
      group.add(leg);
    }

    // Detailed telescopic optic with turret dials
    group.add(createPicatinnyRail(0.32, 0.048, 0.118, -0.02, darkAnodized));
    for (const z of [-0.1, 0.06]) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.024, 18), gunmetal);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.168, z);
      group.add(ring);
    }
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.34, 22), darkAnodized);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.168, -0.03);
    group.add(scopeTube);

    const turretTop = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.026, 14), purpleGlow);
    turretTop.position.set(0, 0.205, -0.02);
    group.add(turretTop);

    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.026, 22),
      new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    lens.position.set(0, 0.168, 0.141);
    group.add(lens);

    // Cheek-rest stock & grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.18, 0.082), polymerBlack);
    grip.position.set(0, -0.095, 0.17);
    grip.rotation.x = 0.25;
    group.add(grip);

    const cheekRest = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.036, 0.16), polymerBlack);
    cheekRest.position.set(0, 0.115, 0.25);
    group.add(cheekRest);

    const muzzleLocal = new THREE.Vector3(0, 0.061, -0.9);
    const muzzleFlashMesh = makeMuzzleFlash(0xc084fc, 0.125);
    muzzleFlashMesh.position.copy(muzzleLocal);
    group.add(muzzleFlashMesh);

    const muzzleLight = new THREE.PointLight(0xa855f7, 0, 5.5);
    muzzleLight.position.copy(muzzleLocal);
    group.add(muzzleLight);

    return {
      id: 'rail_sniper',
      group,
      muzzleLocal,
      ejectionLocal: new THREE.Vector3(0.05, 0.07, 0.04),
      muzzleLight,
      muzzleFlashMesh,
      emissiveMaterials: [purpleGlow],
      restPosition: new THREE.Vector3(0.32, -0.29, -0.68),
      restRotation: new THREE.Euler(0.02, -0.1, 0),
      adsPosition: new THREE.Vector3(0, -0.172, -0.34),
      adsRotation: new THREE.Euler(0, 0, 0),
    };
  };

  // 6. HYDRA-6 ROTARY CANNON (Heavy industrial minigun with 6 spinning fluted barrels & containment drum)
  const buildPlasmaCannon = (): WeaponRig => {
    const group = new THREE.Group();
    const greenGlow = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x22c55e,
      emissiveIntensity: 2.1,
      roughness: 0.2,
      metalness: 0.14,
    });

    // Armored heavy rear drive unit
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.148, 0.34), gunmetal);
    housing.position.set(0, 0.065, 0.04);
    group.add(housing);

    // Top steel carry handle
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.024, 0.34), brushedSteel);
    handle.position.set(0, 0.185, -0.02);
    group.add(handle);
    for (const sz of [-0.15, 0.11]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.036), darkAnodized);
      post.position.set(0, 0.155, sz);
      group.add(post);
    }

    // Spinning 6-barrel rotary cluster
    const spinGroup = new THREE.Group();
    spinGroup.position.set(0, 0.065, -0.36);

    const centralCore = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.56, 16), greenGlow);
    centralCore.rotation.x = Math.PI / 2;
    spinGroup.add(centralCore);

    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.016, 0.58, 12), brushedSteel);
      b.rotation.x = Math.PI / 2;
      b.position.set(Math.cos(angle) * 0.056, Math.sin(angle) * 0.056, 0);
      spinGroup.add(b);
    }

    for (const zOff of [-0.24, 0.0, 0.18]) {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.014, 10, 24), darkAnodized);
      collar.position.set(0, 0, zOff);
      spinGroup.add(collar);
    }
    group.add(spinGroup);

    // Side glowing plasma drum + feed chute
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.14, 22), greenGlow);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(-0.105, -0.02, 0.03);
    group.add(drum);
    const drumShell = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.028, 22), darkAnodized);
    drumShell.rotation.z = Math.PI / 2;
    drumShell.position.set(-0.175, -0.02, 0.03);
    group.add(drumShell);

    // Rear grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.09), polymerBlack);
    grip.position.set(0, -0.08, 0.16);
    grip.rotation.x = 0.25;
    group.add(grip);

    const muzzleLocal = new THREE.Vector3(0, 0.065, -0.68);
    const muzzleFlashMesh = makeMuzzleFlash(0x4ade80, 0.115);
    muzzleFlashMesh.position.copy(muzzleLocal);
    group.add(muzzleFlashMesh);

    const muzzleLight = new THREE.PointLight(0x22c55e, 0, 4.8);
    muzzleLight.position.copy(muzzleLocal);
    group.add(muzzleLight);

    return {
      id: 'plasma_cannon',
      group,
      muzzleLocal,
      ejectionLocal: new THREE.Vector3(0.09, 0.05, 0.0),
      muzzleLight,
      muzzleFlashMesh,
      emissiveMaterials: [greenGlow],
      spinGroup,
      restPosition: new THREE.Vector3(0.32, -0.32, -0.74),
      restRotation: new THREE.Euler(0.02, -0.11, -0.01),
      adsPosition: new THREE.Vector3(0.14, -0.22, -0.62),
      adsRotation: new THREE.Euler(0, -0.04, 0),
    };
  };

  return {
    pulse_blaster: buildPulseBlaster(),
    burst_smg: buildBurstSmg(),
    scatter_shotgun: buildScatterShotgun(),
    assault_rifle: buildAssaultRifle(),
    rail_sniper: buildRailSniper(),
    plasma_cannon: buildPlasmaCannon(),
  };
}
