import * as THREE from 'three';
import type { AvatarConfig, EmoteKey, HatId } from './protocol';
import { createContactShadowTexture, createFaceTexture, createNameSprite } from './bloxTextures';

export interface AvatarRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  hatGroup: THREE.Group;
  tagRing: THREE.Mesh;
  contactShadow: THREE.Mesh;
  nameSprite: THREE.Sprite;
  configKey: string;
  currentName: string;
  currentIsIt: boolean;
  phase: number;
  skinMat: THREE.MeshStandardMaterial;
  shirtMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function buildHat(hat: HatId, color: string, castShadow = true): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.14 });
  const gold = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.16, metalness: 0.92 });
  const dark = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.58, metalness: 0.15 });

  if (hat === 'cap') {
    const dome = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 0.92), mat);
    dome.position.y = 0.44;
    dome.castShadow = castShadow;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.1, 0.56), mat);
    brim.position.set(0, 0.31, -0.58);
    brim.castShadow = castShadow;
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 8), dark);
    btn.position.y = 0.63;
    g.add(dome, brim, btn);
  } else if (hat === 'crown') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 0.26, 8), gold);
    base.position.y = 0.46;
    base.castShadow = castShadow;
    g.add(base);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 4), gold);
      spike.position.set(Math.cos(a) * 0.35, 0.66, Math.sin(a) * 0.35);
      g.add(spike);
    }
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.1, 0),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.15, emissive: '#991b1b', emissiveIntensity: 0.4 })
    );
    gem.position.set(0, 0.48, -0.45);
    g.add(gem);
  } else if (hat === 'headphones') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.075, 8, 20, Math.PI), mat);
    band.position.y = 0.2;
    const cupL = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 12), mat);
    cupL.rotation.z = Math.PI / 2;
    cupL.position.set(-0.48, 0.05, 0);
    const cupR = cupL.clone();
    cupR.position.x = 0.48;
    const padL = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.19, 12), dark);
    padL.rotation.z = Math.PI / 2;
    padL.position.set(-0.46, 0.05, 0);
    const padR = padL.clone();
    padR.position.x = 0.46;
    g.add(band, cupL, cupR, padL, padR);
  } else if (hat === 'tophat') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 16), dark);
    brim.position.y = 0.36;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.4, 0.72, 16), dark);
    cyl.position.y = 0.74;
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.425, 0.415, 0.14, 16), mat);
    ribbon.position.y = 0.48;
    g.add(brim, cyl, ribbon);
  } else if (hat === 'horns') {
    const hMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.3,
      emissive: color,
      emissiveIntensity: 0.28,
    });
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.56, 8), hMat);
    hornL.position.set(-0.34, 0.56, -0.05);
    hornL.rotation.z = 0.42;
    const hornR = hornL.clone();
    hornR.position.x = 0.34;
    hornR.rotation.z = -0.42;
    g.add(hornL, hornR);
  } else if (hat === 'halo') {
    const haloMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#facc15',
      emissiveIntensity: 0.7,
      roughness: 0.2,
      metalness: 0.8,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.065, 10, 24), haloMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.68;
    g.add(ring);
  }

  return g;
}

export function createAvatarRig(
  config: AvatarConfig,
  name: string,
  showTag = true,
  lightweight = false
): AvatarRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const castSh = !lightweight;

  const skinMat = new THREE.MeshStandardMaterial({ color: config.skin, roughness: 0.54, metalness: 0.02 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: config.shirt, roughness: 0.36, metalness: 0.06 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: config.pants, roughness: 0.78, metalness: 0.02 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45, metalness: 0.08 });

  // Legs (pivot at hip y=0.92)
  const legGeo = new THREE.BoxGeometry(0.44, 0.82, 0.44);
  const shoeGeo = new THREE.BoxGeometry(0.46, 0.16, 0.52);

  const legL = new THREE.Group();
  legL.position.set(-0.24, 0.92, 0);
  const legLMesh = new THREE.Mesh(legGeo, pantsMat);
  legLMesh.position.y = -0.41;
  legLMesh.castShadow = castSh;
  const shoeL = new THREE.Mesh(shoeGeo, shoeMat);
  shoeL.position.set(0, -0.84, -0.04);
  legL.add(legLMesh, shoeL);

  const legR = new THREE.Group();
  legR.position.set(0.24, 0.92, 0);
  const legRMesh = new THREE.Mesh(legGeo, pantsMat);
  legRMesh.position.y = -0.41;
  legRMesh.castShadow = castSh;
  const shoeR = new THREE.Mesh(shoeGeo, shoeMat);
  shoeR.position.set(0, -0.84, -0.04);
  legR.add(legRMesh, shoeR);

  // Torso (y=0.92..1.92)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.0, 0.5), shirtMat);
  torso.position.y = 1.42;
  torso.castShadow = castSh;
  torso.receiveShadow = castSh;

  // Belt & collar trim accent details
  const belt = new THREE.Mesh(
    new THREE.BoxGeometry(0.99, 0.14, 0.53),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.38, metalness: 0.3 })
  );
  belt.position.y = 0.98;
  const collar = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.1, 0.46),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.42, metalness: 0.08 })
  );
  collar.position.y = 1.91;

  // Arms (pivot at shoulder y=1.82)
  const armGeo = new THREE.BoxGeometry(0.38, 0.62, 0.38);
  const handGeo = new THREE.BoxGeometry(0.36, 0.3, 0.36);

  const armL = new THREE.Group();
  armL.position.set(-0.69, 1.82, 0);
  const armLMesh = new THREE.Mesh(armGeo, shirtMat);
  armLMesh.position.y = -0.31;
  armLMesh.castShadow = castSh;
  const handL = new THREE.Mesh(handGeo, skinMat);
  handL.position.y = -0.74;
  handL.castShadow = castSh;
  armL.add(armLMesh, handL);

  const armR = new THREE.Group();
  armR.position.set(0.69, 1.82, 0);
  const armRMesh = new THREE.Mesh(armGeo, shirtMat);
  armRMesh.position.y = -0.31;
  armRMesh.castShadow = castSh;
  const handR = new THREE.Mesh(handGeo, skinMat);
  handR.position.y = -0.74;
  handR.castShadow = castSh;
  armR.add(armRMesh, handR);

  // Head (y=1.95..2.72)
  const head = new THREE.Group();
  head.position.set(0, 2.34, 0);
  const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.76, 0.82), skinMat);
  headMesh.castShadow = castSh;
  const facePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 0.7),
    new THREE.MeshBasicMaterial({ map: createFaceTexture(), transparent: true })
  );
  facePlane.position.set(0, 0, -0.415);
  facePlane.rotation.y = Math.PI;
  const hatGroup = buildHat(config.hat, config.hatColor, castSh);
  head.add(headMesh, facePlane, hatGroup);

  body.add(legL, legR, torso, belt, collar, armL, armR, head);

  // Soft radial contact shadow disc for grounded clarity
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.75), contactShadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.035;
  contactShadow.renderOrder = 1;
  root.add(contactShadow);

  // Red glowing ground ring for Tag ("È!")
  const tagRing = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.18, 24),
    new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
  );
  tagRing.rotation.x = -Math.PI / 2;
  tagRing.position.y = 0.08;
  tagRing.visible = false;
  root.add(tagRing);

  const nameSprite = createNameSprite(name, false);
  nameSprite.visible = showTag;
  root.add(nameSprite);

  const rig: AvatarRig = {
    root,
    body,
    head,
    armL,
    armR,
    legL,
    legR,
    hatGroup,
    tagRing,
    contactShadow,
    nameSprite,
    configKey: JSON.stringify(config),
    currentName: name,
    currentIsIt: false,
    phase: Math.random() * Math.PI * 2,
    skinMat,
    shirtMat,
    pantsMat,
    dispose: () => {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const m = (obj as THREE.Mesh).material;
        if (m) {
          const arr = Array.isArray(m) ? m : [m];
          for (const mat of arr) {
            const isSharedMap = mat === facePlane.material || mat === contactShadowMat;
            if ((mat as THREE.SpriteMaterial).map && !isSharedMap) {
              (mat as THREE.SpriteMaterial).map?.dispose();
            }
            if (mat !== facePlane.material) mat.dispose();
          }
        }
      });
    },
  };

  return rig;
}

export function updateAvatarAppearance(rig: AvatarRig, config: AvatarConfig, name: string, isIt: boolean): void {
  const key = JSON.stringify(config);
  if (key !== rig.configKey) {
    rig.configKey = key;
    rig.skinMat.color.set(config.skin);
    rig.shirtMat.color.set(config.shirt);
    rig.pantsMat.color.set(config.pants);
    while (rig.hatGroup.children.length > 0) {
      const child = rig.hatGroup.children.pop()!;
      child.traverse((o) => {
        if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose();
        const m = (o as THREE.Mesh).material;
        if (m && !Array.isArray(m)) m.dispose();
      });
    }
    const nextHat = buildHat(config.hat, config.hatColor);
    while (nextHat.children.length > 0) {
      rig.hatGroup.add(nextHat.children[0]);
    }
  }

  rig.tagRing.visible = isIt;
  if (name !== rig.currentName || isIt !== rig.currentIsIt) {
    rig.currentName = name;
    rig.currentIsIt = isIt;
    const oldMat = rig.nameSprite.material as THREE.SpriteMaterial;
    oldMat.map?.dispose();
    oldMat.dispose();
    const fresh = createNameSprite(name, isIt);
    rig.nameSprite.material = fresh.material;
    fresh.scale.copy(rig.nameSprite.scale);
  }
}

export function animateAvatarRig(
  rig: AvatarRig,
  dt: number,
  moving: boolean,
  grounded: boolean,
  emote: EmoteKey | null
): void {
  rig.phase += dt * (moving ? 12 : 2.6);
  rig.body.position.y = 0;
  rig.body.rotation.y = 0;
  rig.body.rotation.x = 0;
  rig.head.rotation.z = 0;

  if (emote === 'wave') {
    rig.armR.rotation.x = -2.6;
    rig.armR.rotation.z = -0.35 + Math.sin(rig.phase * 4.5) * 0.42;
    rig.armL.rotation.x = 0;
    rig.armL.rotation.z = 0.1;
    rig.legL.rotation.x = 0;
    rig.legR.rotation.x = 0;
    rig.head.rotation.z = Math.sin(rig.phase * 1.5) * 0.12;
  } else if (emote === 'dance') {
    const beat = rig.phase * 4;
    rig.body.position.y = Math.abs(Math.sin(beat)) * 0.3;
    rig.body.rotation.y = Math.sin(beat * 0.5) * 0.45;
    rig.armL.rotation.x = -1.6 + Math.sin(beat) * 0.7;
    rig.armR.rotation.x = -1.6 - Math.sin(beat) * 0.7;
    rig.armL.rotation.z = 0.35;
    rig.armR.rotation.z = -0.35;
    rig.legL.rotation.x = Math.sin(beat) * 0.45;
    rig.legR.rotation.x = -Math.sin(beat) * 0.45;
  } else if (emote === 'jump') {
    const hop = Math.abs(Math.sin(rig.phase * 3.8));
    rig.body.position.y = hop * 0.65;
    rig.armL.rotation.x = -2.7;
    rig.armR.rotation.x = -2.7;
    rig.armL.rotation.z = 0.25;
    rig.armR.rotation.z = -0.25;
    rig.legL.rotation.x = hop * 0.3;
    rig.legR.rotation.x = -hop * 0.3;
  } else if (emote === 'cheer') {
    rig.armL.rotation.x = -2.8 + Math.sin(rig.phase * 4) * 0.2;
    rig.armR.rotation.x = -2.8 + Math.sin(rig.phase * 4 + 1) * 0.2;
    rig.armL.rotation.z = 0.4;
    rig.armR.rotation.z = -0.4;
    rig.body.position.y = Math.abs(Math.sin(rig.phase * 3)) * 0.18;
    rig.legL.rotation.x = 0;
    rig.legR.rotation.x = 0;
  } else if (!grounded) {
    rig.armL.rotation.x = -0.6;
    rig.armR.rotation.x = -0.6;
    rig.armL.rotation.z = 0.25;
    rig.armR.rotation.z = -0.25;
    rig.legL.rotation.x = 0.35;
    rig.legR.rotation.x = -0.35;
  } else if (moving) {
    const swing = Math.sin(rig.phase) * 0.72;
    rig.armL.rotation.x = swing;
    rig.armR.rotation.x = -swing;
    rig.armL.rotation.z = 0.05;
    rig.armR.rotation.z = -0.05;
    rig.legL.rotation.x = -swing;
    rig.legR.rotation.x = swing;
    rig.body.position.y = Math.abs(Math.cos(rig.phase)) * 0.08;
  } else {
    const breath = Math.sin(rig.phase) * 0.04;
    rig.armL.rotation.x = breath;
    rig.armR.rotation.x = -breath;
    rig.armL.rotation.z = 0.06;
    rig.armR.rotation.z = -0.06;
    rig.legL.rotation.x = 0;
    rig.legR.rotation.x = 0;
  }

  if (rig.tagRing.visible) {
    const s = 1 + Math.sin(rig.phase * 4) * 0.12;
    rig.tagRing.scale.set(s, s, 1);
  }
  const shScale = grounded ? 1 - rig.body.position.y * 0.25 : 0.72;
  rig.contactShadow.scale.set(shScale, shScale, 1);
  (rig.contactShadow.material as THREE.MeshBasicMaterial).opacity = grounded ? 0.44 : 0.22;
}
