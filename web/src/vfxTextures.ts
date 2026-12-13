import { Texture } from 'pixi.js';

export interface StylisedVFXTextures {
  ember: Texture;
  shard: Texture;
  mist: Texture;
  slash: Texture;
  pillar: Texture;
  ring: Texture;
  contactShadow: Texture;
}

export function makeRadialCanvasTexture(size: number, stops: Array<[number, string]>): Texture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [offset, color] of stops) grad.addColorStop(offset, color);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return Texture.from(c);
}

/**
 * Studio Trigger x Hades inspired procedural VFX textures:
 * sharp angular silhouettes, hard cel-lit wedges, and dense comic-ink edge contrast.
 */
export function buildStylisedVFXTextures(): StylisedVFXTextures {
  // Crisp diamond spark (angular ember)
  const emberCanvas = document.createElement('canvas');
  emberCanvas.width = 64;
  emberCanvas.height = 64;
  const ectx = emberCanvas.getContext('2d')!;
  ectx.translate(32, 32);
  ectx.beginPath();
  ectx.moveTo(0, -28);
  ectx.lineTo(10, -6);
  ectx.lineTo(28, 0);
  ectx.lineTo(10, 6);
  ectx.lineTo(0, 28);
  ectx.lineTo(-10, 6);
  ectx.lineTo(-28, 0);
  ectx.lineTo(-10, -6);
  ectx.closePath();
  ectx.fillStyle = '#ffffff';
  ectx.fill();
  const ember = Texture.from(emberCanvas);

  // Hard angular comic shard for directional impact bursts
  const shardCanvas = document.createElement('canvas');
  shardCanvas.width = 64;
  shardCanvas.height = 64;
  const shctx = shardCanvas.getContext('2d')!;
  shctx.translate(32, 32);
  shctx.beginPath();
  shctx.moveTo(0, -30);
  shctx.lineTo(11, 14);
  shctx.lineTo(0, 26);
  shctx.lineTo(-8, 10);
  shctx.closePath();
  shctx.fillStyle = '#ffffff';
  shctx.fill();
  const shard = Texture.from(shardCanvas);

  // Angular dread wisp (faceted polygon instead of fuzzy cloud)
  const mistCanvas = document.createElement('canvas');
  mistCanvas.width = 96;
  mistCanvas.height = 96;
  const mctx = mistCanvas.getContext('2d')!;
  mctx.translate(48, 48);
  mctx.beginPath();
  mctx.moveTo(0, -40);
  mctx.lineTo(24, -14);
  mctx.lineTo(36, 12);
  mctx.lineTo(10, 38);
  mctx.lineTo(-22, 24);
  mctx.lineTo(-34, -8);
  mctx.closePath();
  const mGrad = mctx.createLinearGradient(-30, -35, 30, 35);
  mGrad.addColorStop(0, 'rgba(255,255,255,0.88)');
  mGrad.addColorStop(0.55, 'rgba(220,185,255,0.42)');
  mGrad.addColorStop(1, 'rgba(120,70,210,0.0)');
  mctx.fillStyle = mGrad;
  mctx.fill();
  const mist = Texture.from(mistCanvas);

  // Hard-edged Studio Trigger crescent slash wedge with crisp ink core
  const slashCanvas = document.createElement('canvas');
  slashCanvas.width = 256;
  slashCanvas.height = 256;
  const sctx = slashCanvas.getContext('2d')!;
  sctx.translate(128, 128);
  // Outer cel-lit razor arc
  sctx.beginPath();
  sctx.moveTo(-114, -76);
  sctx.quadraticCurveTo(32, -52, 118, 86);
  sctx.quadraticCurveTo(18, -2, -114, -76);
  sctx.closePath();
  sctx.fillStyle = '#ffffff';
  sctx.fill();
  // Inner secondary wedge accent
  sctx.beginPath();
  sctx.moveTo(-88, -50);
  sctx.quadraticCurveTo(22, -32, 92, 64);
  sctx.quadraticCurveTo(6, -10, -88, -50);
  sctx.closePath();
  sctx.fillStyle = 'rgba(255,245,215,0.95)';
  sctx.fill();
  const slash = Texture.from(slashCanvas);

  // Sharp cel-shaded cathedral light pillar (banded vertical wedges)
  const pilCanvas = document.createElement('canvas');
  pilCanvas.width = 160;
  pilCanvas.height = 640;
  const pctx = pilCanvas.getContext('2d')!;
  pctx.fillStyle = 'rgba(255,255,255,0.22)';
  pctx.fillRect(16, 0, 128, 640);
  pctx.fillStyle = 'rgba(255,255,255,0.55)';
  pctx.fillRect(42, 0, 76, 640);
  pctx.fillStyle = 'rgba(255,255,255,0.96)';
  pctx.fillRect(64, 0, 32, 640);
  const pillar = Texture.from(pilCanvas);

  // Crisp octagonal cel shockwave ring (Hades-style impact halo)
  const ringCanvas = document.createElement('canvas');
  ringCanvas.width = 256;
  ringCanvas.height = 256;
  const rctx = ringCanvas.getContext('2d')!;
  rctx.translate(128, 128);
  const drawOctagon = (radius: number) => {
    rctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const x = Math.cos(a) * radius;
      const y = Math.sin(a) * radius;
      if (i === 0) rctx.moveTo(x, y);
      else rctx.lineTo(x, y);
    }
    rctx.closePath();
  };
  drawOctagon(116);
  rctx.lineWidth = 14;
  rctx.strokeStyle = 'rgba(255,255,255,0.94)';
  rctx.stroke();
  drawOctagon(94);
  rctx.lineWidth = 4;
  rctx.strokeStyle = 'rgba(255,255,255,0.55)';
  rctx.stroke();
  const ring = Texture.from(ringCanvas);

  const contactShadow = makeRadialCanvasTexture(128, [
    [0, 'rgba(255,255,255,0.99)'],
    [0.35, 'rgba(255,255,255,0.748)'],
    [0.66, 'rgba(255,255,255,0.363)'],
    [1, 'rgba(255,255,255,0)']
  ]);

  return { ember, shard, mist, slash, pillar, ring, contactShadow };
}
