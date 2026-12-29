import * as THREE from 'three';

const textureCache = new Map<string, THREE.CanvasTexture>();

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeRepeatTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createStudTexture(baseHex: string, repeatX = 1, repeatY = 1, maxAniso = 4): THREE.CanvasTexture {
  const key = `stud:${baseHex}:${repeatX}:${repeatY}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = seededRand(baseHex.split('').reduce((a, c) => a + c.charCodeAt(0) * 31, 7));

  // Base plastic fill
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle micro-grain variation so large surfaces never look flat
  for (let i = 0; i < 420; i++) {
    const gx = rand() * 256;
    const gy = rand() * 256;
    const gs = 2 + rand() * 5;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(gx, gy, gs, gs);
  }

  // Crisp recessed bevel border + inner top-left highlight
  ctx.strokeStyle = 'rgba(0,0,0,0.11)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 250);

  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(6, 250);
  ctx.lineTo(6, 6);
  ctx.lineTo(250, 6);
  ctx.stroke();

  // Subtle cross seam dividing the 2x2 stud tile
  ctx.strokeStyle = 'rgba(0,0,0,0.045)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.moveTo(0, 128);
  ctx.lineTo(256, 128);
  ctx.stroke();

  // Classic 2x2 raised toy studs with richer depth & specular rim
  const centers = [
    [64, 64],
    [192, 64],
    [64, 192],
    [192, 192],
  ];
  for (const [cx, cy] of centers) {
    // Grounded contact shadow beneath stud
    const shGrad = ctx.createRadialGradient(cx + 4, cy + 6, 18, cx + 4, cy + 6, 41);
    shGrad.addColorStop(0, 'rgba(0,0,0,0.22)');
    shGrad.addColorStop(0.75, 'rgba(0,0,0,0.11)');
    shGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.arc(cx + 4, cy + 6, 41, 0, Math.PI * 2);
    ctx.fill();

    // Raised cylinder wall shading
    ctx.beginPath();
    ctx.arc(cx, cy, 35, 0, Math.PI * 2);
    ctx.fillStyle = baseHex;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.14)';
    ctx.stroke();

    // Top bevel rim highlight
    ctx.beginPath();
    ctx.arc(cx, cy, 31, Math.PI * 0.85, Math.PI * 1.92);
    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Inner bottom-right rim shade
    ctx.beginPath();
    ctx.arc(cx, cy, 31, -Math.PI * 0.1, Math.PI * 0.85);
    ctx.strokeStyle = 'rgba(0,0,0,0.1)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Soft glossy top sheen
    const sheen = ctx.createRadialGradient(cx - 10, cy - 10, 2, cx - 4, cy - 4, 28);
    sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
    sheen.addColorStop(0.6, 'rgba(255,255,255,0.06)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.arc(cx, cy, 29, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = finalizeRepeatTexture(canvas, repeatX, repeatY, maxAniso, true);
  textureCache.set(key, tex);
  return tex;
}

export function createStudBumpTexture(repeatX = 1, repeatY = 1, maxAniso = 4): THREE.CanvasTexture {
  const key = `studbump:${repeatX}:${repeatY}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#555555';
  ctx.fillRect(0, 0, 256, 256);

  // Recessed tile border groove
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 250);

  const centers = [
    [64, 64],
    [192, 64],
    [64, 192],
    [192, 192],
  ];
  for (const [cx, cy] of centers) {
    const grad = ctx.createRadialGradient(cx, cy, 26, cx, cy, 38);
    grad.addColorStop(0, '#f0f0f0');
    grad.addColorStop(0.7, '#d8d8d8');
    grad.addColorStop(1, '#555555');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = finalizeRepeatTexture(canvas, repeatX, repeatY, maxAniso, false);
  textureCache.set(key, tex);
  return tex;
}

export function createMarbleTexture(repeatX = 4, repeatY = 4, maxAniso = 4): THREE.CanvasTexture {
  const key = `marble:${repeatX}:${repeatY}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = seededRand(918273);

  // Alternating warm ivory and soft cool dove-grey plaza tiles
  const half = 128;
  for (let ty = 0; ty < 2; ty++) {
    for (let tx = 0; tx < 2; tx++) {
      const light = (tx + ty) % 2 === 0;
      ctx.fillStyle = light ? '#f4f6f8' : '#dde4ec';
      ctx.fillRect(tx * half, ty * half, half, half);

      // Subtle diagonal veining
      ctx.strokeStyle = light ? 'rgba(148, 163, 184, 0.2)' : 'rgba(100, 116, 139, 0.22)';
      ctx.lineWidth = 1.6;
      for (let v = 0; v < 4; v++) {
        ctx.beginPath();
        const sx = tx * half + rand() * half;
        const sy = ty * half + rand() * half * 0.5;
        ctx.moveTo(sx, sy);
        ctx.bezierCurveTo(
          sx + (rand() - 0.5) * 60,
          sy + 30,
          sx + (rand() - 0.5) * 70,
          sy + 65,
          sx + (rand() - 0.5) * 80,
          sy + 95
        );
        ctx.stroke();
      }

      // Tile border highlight & grout
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.26)';
      ctx.lineWidth = 4;
      ctx.strokeRect(tx * half + 2, ty * half + 2, half - 4, half - 4);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(tx * half + 5, ty * half + 5, half - 10, half - 10);
    }
  }

  const tex = finalizeRepeatTexture(canvas, repeatX, repeatY, maxAniso, true);
  textureCache.set(key, tex);
  return tex;
}

export function createWoodPlankTexture(repeatX = 3, repeatY = 3, maxAniso = 4): THREE.CanvasTexture {
  const key = `wood:${repeatX}:${repeatY}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = seededRand(445566);
  const planks = 6;
  const ph = 256 / planks;

  for (let i = 0; i < planks; i++) {
    const shade = Math.floor(rand() * 18) - 9;
    ctx.fillStyle = `rgb(${168 + shade}, ${114 + shade}, ${62 + Math.floor(shade * 0.6)})`;
    ctx.fillRect(0, i * ph, 256, ph);

    // Wood grain lines
    ctx.strokeStyle = 'rgba(84, 48, 20, 0.16)';
    ctx.lineWidth = 1.5;
    for (let g = 0; g < 6; g++) {
      const gy = i * ph + 4 + rand() * (ph - 8);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(85, gy + (rand() - 0.5) * 6, 170, gy + (rand() - 0.5) * 6, 256, gy);
      ctx.stroke();
    }

    // Plank seam
    ctx.fillStyle = 'rgba(54, 29, 12, 0.45)';
    ctx.fillRect(0, i * ph + ph - 3, 256, 3);
    ctx.fillStyle = 'rgba(255, 224, 180, 0.16)';
    ctx.fillRect(0, i * ph, 256, 2);

    // Vertical end joint + nails
    const jx = Math.floor(((i * 97 + 40) % 210) + 20);
    ctx.fillStyle = 'rgba(54, 29, 12, 0.42)';
    ctx.fillRect(jx, i * ph, 3, ph);
    ctx.fillStyle = 'rgba(30, 20, 12, 0.55)';
    ctx.beginPath();
    ctx.arc(jx - 6, i * ph + ph * 0.3, 2, 0, Math.PI * 2);
    ctx.arc(jx - 6, i * ph + ph * 0.72, 2, 0, Math.PI * 2);
    ctx.arc(jx + 9, i * ph + ph * 0.3, 2, 0, Math.PI * 2);
    ctx.arc(jx + 9, i * ph + ph * 0.72, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = finalizeRepeatTexture(canvas, repeatX, repeatY, maxAniso, true);
  textureCache.set(key, tex);
  return tex;
}

export function createStoneCurbTexture(repeatX = 4, repeatY = 1, maxAniso = 4): THREE.CanvasTexture {
  const key = `stone:${repeatX}:${repeatY}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(256, 128);
  const rand = seededRand(772211);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 256, 128);

  const rows = 2;
  const cols = 4;
  const rh = 128 / rows;
  const cw = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 1 ? cw / 2 : 0;
    for (let c = -1; c <= cols; c++) {
      const shade = Math.floor(rand() * 20) - 10;
      const x = c * cw + offset;
      const y = r * rh;
      ctx.fillStyle = `rgb(${205 + shade}, ${213 + shade}, ${225 + shade})`;
      ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + rh - 4);
      ctx.lineTo(x + 4, y + 4);
      ctx.lineTo(x + cw - 4, y + 4);
      ctx.stroke();
    }
  }

  const tex = finalizeRepeatTexture(canvas, repeatX, repeatY, maxAniso, true);
  textureCache.set(key, tex);
  return tex;
}

export function createWaterTexture(repeatX = 12, repeatY = 12, maxAniso = 4): THREE.CanvasTexture {
  const key = `water:${repeatX}:${repeatY}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = seededRand(334499);
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#0ea5e9');
  grad.addColorStop(0.5, '#0284c7');
  grad.addColorStop(1, '#06b6d4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Soft stylized wave crests & caustics
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.34)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < 36; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const w = 18 + rand() * 32;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.quadraticCurveTo(x, y - 5 - rand() * 5, x + w / 2, y);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  for (let i = 0; i < 24; i++) {
    ctx.beginPath();
    ctx.ellipse(rand() * 256, rand() * 256, 8 + rand() * 14, 3 + rand() * 4, rand() * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = finalizeRepeatTexture(canvas, repeatX, repeatY, maxAniso, true);
  textureCache.set(key, tex);
  return tex;
}

export function createSkyDomeTexture(
  topHex: string,
  midHex: string,
  horizonHex: string,
  isNight = false,
  isSunset = false
): THREE.CanvasTexture {
  const key = `sky:${topHex}:${midHex}:${horizonHex}:${isNight}:${isSunset}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, topHex);
  grad.addColorStop(0.38, midHex);
  grad.addColorStop(0.56, horizonHex);
  grad.addColorStop(0.76, horizonHex);
  grad.addColorStop(1.0, topHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Soft glowing sun or moon disc sitting nicely above the horizon
  const sunX = 165;
  const sunY = isSunset ? 124 : 92;
  const glowRadius = isSunset ? 74 : isNight ? 42 : 60;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, glowRadius);
  if (isNight) {
    glow.addColorStop(0, 'rgba(241, 245, 249, 0.95)');
    glow.addColorStop(0.24, 'rgba(196, 181, 253, 0.45)');
    glow.addColorStop(1, 'rgba(196, 181, 253, 0)');
  } else if (isSunset) {
    glow.addColorStop(0, 'rgba(255, 247, 214, 0.98)');
    glow.addColorStop(0.25, 'rgba(253, 186, 116, 0.65)');
    glow.addColorStop(0.6, 'rgba(251, 113, 133, 0.25)');
    glow.addColorStop(1, 'rgba(251, 146, 60, 0)');
  } else {
    glow.addColorStop(0, 'rgba(255, 253, 240, 0.95)');
    glow.addColorStop(0.22, 'rgba(254, 243, 199, 0.55)');
    glow.addColorStop(0.6, 'rgba(224, 242, 254, 0.2)');
    glow.addColorStop(1, 'rgba(224, 242, 254, 0)');
  }
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, glowRadius, 0, Math.PI * 2);
  ctx.fill();

  // Subtle painted cirrus cloud wisps along mid-sky
  if (!isNight) {
    ctx.fillStyle = isSunset ? 'rgba(255, 237, 213, 0.22)' : 'rgba(255, 255, 255, 0.24)';
    const bands: [number, number, number, number][] = [
      [80, 108, 70, 9],
      [250, 96, 95, 11],
      [410, 114, 80, 9],
      [340, 126, 64, 7],
      [140, 132, 58, 7],
    ];
    for (const [bx, by, rx, ry] of bands) {
      ctx.beginPath();
      ctx.ellipse(bx, by, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const key = 'avatar:shadow';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.65)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.28)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

export function createCheckerTexture(maxAniso = 4): THREE.CanvasTexture {
  const key = 'checker:finish';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(128, 128);
  const size = 16;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#0f172a';
      ctx.fillRect(x * size, y * size, size, size);
    }
  }
  const tex = finalizeRepeatTexture(canvas, 3, 1, maxAniso, true);
  textureCache.set(key, tex);
  return tex;
}

export function createFaceTexture(): THREE.CanvasTexture {
  const key = 'avatar:face';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);

  // Friendly blocky eyes
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(42, 52, 9, 12, 0, 0, Math.PI * 2);
  ctx.ellipse(86, 52, 9, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Crisp eye sparkles
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(45, 48, 3.2, 0, Math.PI * 2);
  ctx.arc(89, 48, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Rosy cheeks
  ctx.fillStyle = 'rgba(244, 114, 182, 0.35)';
  ctx.beginPath();
  ctx.ellipse(28, 70, 9, 5, 0, 0, Math.PI * 2);
  ctx.ellipse(100, 70, 9, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Classic happy smile
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(64, 62, 26, Math.PI * 0.18, Math.PI * 0.82);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function createNameSprite(name: string, isIt = false): THREE.Sprite {
  const [canvas, ctx] = makeCanvas(256, 64);
  ctx.clearRect(0, 0, 256, 64);

  const label = isIt ? `È! ${name}` : name;
  ctx.font = '700 26px "Oxanium", "Bahnschrift", sans-serif';
  const w = Math.min(246, Math.max(88, ctx.measureText(label).width + 34));
  const x = (256 - w) / 2;

  ctx.fillStyle = isIt ? 'rgba(220, 38, 38, 0.94)' : 'rgba(15, 23, 42, 0.82)';
  drawRoundRect(ctx, x, 12, w, 40, 12);
  ctx.fill();

  ctx.strokeStyle = isIt ? '#fde047' : 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 18), 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.55, 0.64, 1);
  sprite.position.y = 3.28;
  sprite.renderOrder = 10;
  return sprite;
}

export function createPortalLabelSprite(title: string, subtitle: string, accent: string): THREE.Sprite {
  const [canvas, ctx] = makeCanvas(384, 112);
  ctx.clearRect(0, 0, 384, 112);

  // Subtle drop shadow card
  ctx.fillStyle = 'rgba(2, 6, 23, 0.52)';
  drawRoundRect(ctx, 18, 16, 352, 86, 18);
  ctx.fill();

  // Main dark badge
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  drawRoundRect(ctx, 12, 10, 360, 86, 18);
  ctx.fill();

  // Top accent bar inside card
  ctx.fillStyle = accent;
  drawRoundRect(ctx, 28, 10, 328, 6, 3);
  ctx.fill();

  // Crisp accent border
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  drawRoundRect(ctx, 12, 10, 360, 86, 18);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 32px "Oxanium", "Bahnschrift", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title.toUpperCase(), 192, 46);

  ctx.fillStyle = accent;
  ctx.font = '700 20px "Manrope", "Segoe UI", sans-serif';
  ctx.fillText(subtitle, 192, 76);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(5.4, 1.58, 1);
  return sprite;
}

export function disposeAllTextures(): void {
  for (const t of textureCache.values()) t.dispose();
  textureCache.clear();
}
