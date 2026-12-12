import { Filter, GlProgram } from 'pixi.js';

const sharedVertex = `#version 300 es
in vec2 aPosition;
out vec2 vTextureCoord;
out vec2 vLocalUv;

uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;

vec4 filterVertexPosition(void) {
  vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
  position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  return vec4(position, 0.0, 1.0);
}

vec2 filterTextureCoord(void) {
  return aPosition * (uOutputFrame.zw * uInputSize.zw);
}

void main(void) {
  gl_Position = filterVertexPosition();
  vTextureCoord = filterTextureCoord();
  vLocalUv = aPosition;
}
`;

// Pure 2.5D Global Illumination + Chiaroscuro Spotlight Filtering (ZERO glowing borders!)
const characterGIFragment = `#version 300 es
precision highp float;

in vec2 vTextureCoord;
in vec2 vLocalUv;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec3 uKeyColor;
uniform vec3 uAmbientColor;
uniform vec3 uFocusTint;
uniform float uLightDir;      // +1.0 = light from right, -1.0 = light from left
uniform float uTorchStrength; // 0.1..1.0
uniform float uDepth;         // 0.0 = foreground, 1.0 = recessed background
uniform float uSpotlight;     // 0.0 = neutral, 0.2..0.55 = targeted / hovered warm lighting lift

void main(void) {
  vec4 own = texture(uTexture, vTextureCoord);
  if (own.a <= 0.004) {
    finalColor = vec4(0.0);
    return;
  }

  vec2 texel = uInputSize.zw;
  vec3 col = own.rgb / own.a;

  // 1. Estimate 2.5D surface edge normal from alpha gradient for realistic directional light catch
  float aL = texture(uTexture, vTextureCoord + vec2(-texel.x * 2.5, 0.0)).a;
  float aR = texture(uTexture, vTextureCoord + vec2( texel.x * 2.5, 0.0)).a;
  float aU = texture(uTexture, vTextureCoord + vec2(0.0, -texel.y * 2.5)).a;
  float aD = texture(uTexture, vTextureCoord + vec2(0.0,  texel.y * 2.5)).a;

  float edgeX = (aR - aL) * uLightDir;
  float keyEdge = clamp(-edgeX * 1.35, 0.0, 1.0);

  // Broad directional wrap across body
  float bodyFacing = uLightDir < 0.0 ? (1.0 - vLocalUv.x) : vLocalUv.x;
  float wrapLight = smoothstep(0.05, 0.95, bodyFacing);

  vec3 shadowFill = mix(vec3(0.72, 0.77, 0.90), uAmbientColor, 0.55);
  vec3 litMod = mix(shadowFill, vec3(1.0) + uKeyColor * (0.24 * uTorchStrength), wrapLight * 0.72 + 0.28);
  col *= litMod;

  // Directional lantern highlight along torch-facing form edges
  col += uKeyColor * keyEdge * (0.26 * uTorchStrength + 0.05);

  // Subtle top-down cathedral skylight along shoulders/crown
  float topEdge = clamp((aD - aU) * 1.1, 0.0, 1.0);
  col += vec3(0.42, 0.50, 0.72) * topEdge * 0.14;

  // 2. Warm stone floor-bounce GI rising from boots/hem
  float floorProximity = smoothstep(0.68, 1.0, vLocalUv.y);
  col += uKeyColor * floorProximity * (0.16 * uTorchStrength);

  // 3. Interaction Spotlight & Chiaroscuro Focus (replaces glowing outline borders!)
  if (uSpotlight > 0.001) {
    // Soft radial key-light lift centered on upper torso/face
    float spotFalloff = 1.0 - smoothstep(0.15, 0.95, distance(vLocalUv, vec2(0.5, 0.42)));
    col *= (1.0 + uSpotlight * (0.34 + spotFalloff * 0.32));
    col += uFocusTint * (uSpotlight * 0.16 * (0.4 + keyEdge * 0.6));
  }

  // 4. Atmospheric depth perspective for back-row units (crisp, zero blur)
  if (uDepth > 0.001) {
    vec3 naveAir = vec3(0.07, 0.08, 0.13);
    col = mix(col, naveAir, uDepth * 0.34);
    col *= (1.0 - uDepth * 0.22);
  }

  finalColor = vec4(col * own.a, own.a);
}
`;

// Grounded 2.5D Cast Shadow Shader: sharp umbra near feet, soft penumbra fade with distance
const groundedShadowFragment = `#version 300 es
precision highp float;

in vec2 vTextureCoord;
in vec2 vLocalUv;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform float uShadowAlpha;

void main(void) {
  float dist = clamp(vLocalUv.y, 0.0, 1.0);
  vec2 spread = uInputSize.zw * (dist * 2.6);

  float a = texture(uTexture, vTextureCoord).a * 0.40;
  a += texture(uTexture, vTextureCoord + vec2( spread.x,  0.0)).a * 0.15;
  a += texture(uTexture, vTextureCoord + vec2(-spread.x,  0.0)).a * 0.15;
  a += texture(uTexture, vTextureCoord + vec2( 0.0,  spread.y)).a * 0.15;
  a += texture(uTexture, vTextureCoord + vec2( 0.0, -spread.y)).a * 0.15;

  float falloff = mix(1.0, 0.16, smoothstep(0.0, 0.95, dist));
  float outA = a * falloff * uShadowAlpha;
  vec3 shadowCol = vec3(0.02, 0.024, 0.05);
  finalColor = vec4(shadowCol * outA, outA);
}
`;

let sharedGIProgram: GlProgram | null = null;
let sharedShadowProgram: GlProgram | null = null;

function getGIProgram(): GlProgram {
  if (!sharedGIProgram) {
    sharedGIProgram = GlProgram.from({ vertex: sharedVertex, fragment: characterGIFragment });
  }
  return sharedGIProgram;
}

function getShadowProgram(): GlProgram {
  if (!sharedShadowProgram) {
    sharedShadowProgram = GlProgram.from({ vertex: sharedVertex, fragment: groundedShadowFragment });
  }
  return sharedShadowProgram;
}

export function createCharacterGIFilter(lightDir: number): Filter {
  return new Filter({
    glProgram: getGIProgram(),
    padding: 4,
    resolution: 'inherit',
    antialias: 'inherit',
    resources: {
      giUniforms: {
        uKeyColor: { value: new Float32Array([1.0, 0.78, 0.46]), type: 'vec3<f32>' },
        uAmbientColor: { value: new Float32Array([0.62, 0.68, 0.86]), type: 'vec3<f32>' },
        uFocusTint: { value: new Float32Array([0.96, 0.88, 0.72]), type: 'vec3<f32>' },
        uLightDir: { value: lightDir, type: 'f32' },
        uTorchStrength: { value: 0.84, type: 'f32' },
        uDepth: { value: 0.0, type: 'f32' },
        uSpotlight: { value: 0.0, type: 'f32' }
      }
    }
  });
}

export function updateCharacterGIFilter(
  filter: Filter,
  opts: {
    lightDir: number;
    torchStrength: number;
    depth: number;
    spotlight: number;
    focusTintHex: number;
  }
) {
  const u = filter.resources.giUniforms.uniforms;
  u.uLightDir = opts.lightDir;
  u.uTorchStrength = opts.torchStrength;
  u.uDepth = opts.depth;
  u.uSpotlight = opts.spotlight;
  u.uFocusTint[0] = ((opts.focusTintHex >> 16) & 0xff) / 255;
  u.uFocusTint[1] = ((opts.focusTintHex >> 8) & 0xff) / 255;
  u.uFocusTint[2] = (opts.focusTintHex & 0xff) / 255;
}

export function createGroundedShadowFilter(alpha = 0.68): Filter {
  return new Filter({
    glProgram: getShadowProgram(),
    padding: 4,
    resolution: 'inherit',
    antialias: 'inherit',
    resources: {
      shadowUniforms: {
        uShadowAlpha: { value: alpha, type: 'f32' }
      }
    }
  });
}

export function setGroundedShadowAlpha(filter: Filter, alpha: number) {
  filter.resources.shadowUniforms.uniforms.uShadowAlpha = alpha;
}
