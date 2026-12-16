import { CENTRE_GAP, MIDLINE } from './staging';
import { Container, type Filter, Graphics, MeshPlane, Sprite, type Texture } from 'pixi.js';
import { type AlphaMask, alphaMaskFor } from './alphaMask';
import { getEffectiveSanityTier, SANITY_DIRE, SANITY_LUCID, SANITY_MAX, TORCH_MAX } from './engine';
import { castProfile, contactPoints, FOOTING, type Footing, type LandscapeLight, type Pose, projectShadow } from './grounding';
import {
  applyLandscapeLight,
  createCharacterGIFilter,
  createGroundedShadowFilter,
  setGroundedShadowAlpha,
  updateCharacterGIFilter
} from './shaders';
import { type Motion, type MotionSet, MotionWindow } from './motion';

import type { AbilityKind, Combatant, SanityTier, VFXStyle } from './types';
import type { StylisedVFXTextures } from './vfxTextures';

export interface VFXSpriteParticle {
  sprite: Sprite;
  vx: number;
  vy: number;
  vRot: number;
  scaleStart: number;
  scaleEnd: number;
  alphaStart: number;
  life: number;
  maxLife: number;
  orientToVelocity?: boolean;
}

export class CombatantActor {
  readonly id: string;
  readonly isHero: boolean;
  readonly isBoss: boolean;
  readonly baseHeight: number;
  readonly root = new Container();

  // 2.5D Grounded Lighting & Shadow stack (zero glowing rim borders!)
  private readonly footing: Footing;
  private readonly turnLight: Sprite;
  private readonly cast: MeshPlane;
  private readonly contacts: Sprite[] = [];
  private castOpacity = 0;
  private light: LandscapeLight;
  private pose?: Pose;
  private readonly playback?: MotionWindow;
  private motion: Motion = 'idle';
  private motionTime = 0;
  private counter = false;
  private motionFrame = -1;
  private waitingFrame: number | null = null;
  readonly shadowFilter: Filter;
  readonly sprite: Sprite;
  readonly giFilter: Filter;
  readonly sanityHalo = new Graphics();
  private readonly feet = new Container();

  private readonly body = new Container();

  readonly baseSpriteScale: number;
  /** Opacity map of the artwork (hit-testing and health-bar placement). */
  mask: AlphaMask | null = null;

  targetX = 0;
  targetY = 0;
  targetScale = 1;
  currentScale = 1;
  private offsetX = 0;

  lungeX = 0;
  recoilX = 0;
  hitFlash = 0;
  supportFlash = 0;
  private baseTint = 0xffffff;
  private currentSpotlight = 0;
  private targetSpotlight = 0;
  private focusTintHex = 0xf4e3b8;
  private currentTorch = 0.84;

  isDead = false;
  isForeground = false;
  isHovered = false;
  private isPressed = false;
  private pressBlend = 0;
  private tapPulse = 0;
  private hoverHoldTimer = 0;
  private hoverBlend = 0;
  readyKind: AbilityKind | null = null;
  readyAccent = 0xebd18b;
  sanityValue = SANITY_MAX;
  sanityTier: SanityTier = 'lucid';

  isTargeted = false;
  isPrimaryTarget = false;
  isActive = false;
  private wispTimer = 0;
  private readyMoteTimer = 0;
  private holdTimer: number | null = null;

  constructor(
    unit: Combatant,
    private readonly staticArt: Texture,
    vfxTex: StylisedVFXTextures,
    light: LandscapeLight,
    motions: MotionSet | undefined,
    onTap: (id: string) => void,
    onHoldInspect: (id: string) => void,
    onHoverChange: (id: string, hovered: boolean) => void,
    onHoldEnd: (id: string) => void = () => {},
    onRightClick: (id: string) => void = () => {}
  ) {
    if (motions) this.playback = new MotionWindow(motions);
    const tex = this.staticArt;
    this.light = light;
    this.id = unit.id;
    this.isHero = unit.isHero;
    this.isBoss = unit.isBoss;
    this.baseHeight = unit.baseHeight;
    this.baseSpriteScale = unit.baseHeight / Math.max(1, tex.height);

    // Spill light onto the floor beneath the cast and contact shadows.
    this.turnLight = new Sprite(vfxTex.contactShadow);
    this.turnLight.anchor.set(0.5);
    this.turnLight.width = unit.baseHeight * 0.98;
    this.turnLight.height = unit.baseHeight * 0.26;
    this.turnLight.blendMode = 'add';
    this.turnLight.tint = 0xffc46a;
    this.turnLight.alpha = 0;
    this.root.addChild(this.turnLight);

    this.footing = FOOTING[unit.spritePath] ?? { contacts: [] };
    this.cast = new MeshPlane({ texture: tex, verticesX: this.footing.contacts.length * 2 + 2, verticesY: 2 });
    // Geometry stays in original sprite coordinates even with smaller atlas cells.
    this.cast.autoResize = false;
    this.cast.scale.set(this.baseSpriteScale);
    this.shadowFilter = createGroundedShadowFilter();
    this.cast.filters = [this.shadowFilter];
    this.root.addChild(this.cast);

    for (let i = 0; i < this.footing.contacts.length; i++) {
      const contact = new Sprite(vfxTex.contactShadow);
      contact.anchor.set(0.5);
      this.contacts.push(contact);
      this.feet.addChild(contact);
    }
    this.root.addChild(this.feet);

    // Diegetic Sanity Halo behind head (Afflicted or Virtuous)
    this.sanityHalo.y = -unit.baseHeight * 0.78;
    this.sanityHalo.visible = false;
    this.body.addChild(this.sanityHalo);

    // Main Character Sprite — 100% grounded at y = 0, Retina 2.5D GI shader (NO glowing rim borders!)
    this.sprite = new Sprite(tex);
    this.sprite.anchor.set(0.5, 1.0);
    this.sprite.position.set(0, 0);
    this.sprite.scale.set(this.baseSpriteScale);
    this.giFilter = createCharacterGIFilter();
    this.setLandscapeLight(light);
    this.sprite.filters = [this.giFilter];
    this.sprite.eventMode = 'static';
    this.sprite.cursor = 'pointer';
    // Only the painted artwork is tappable: taps on transparent areas fall through to whoever is behind.
    this.mask = alphaMaskFor(tex);
    if (this.mask) this.sprite.hitArea = this.mask;

    this.sprite.on('pointerover', () => {
      this.isHovered = true;
      this.hoverHoldTimer = 0.24;
      onHoverChange(this.id, true);
    });
    this.sprite.on('pointerout', () => {
      this.isHovered = false;
      onHoverChange(this.id, false);
    });

    let didHold = false;
    this.sprite.on('pointerdown', (ev) => {
      if (ev.button === 2) {
        onRightClick(this.id);
        return;
      }
      didHold = false;
      this.isPressed = true;
      if (this.holdTimer !== null) window.clearTimeout(this.holdTimer);
      this.holdTimer = window.setTimeout(() => {
        this.holdTimer = null;
        didHold = true;
        this.isPressed = false;
        onHoldInspect(this.id);
      }, 320);
    });
    const clearHold = () => {
      this.isPressed = false;
      if (this.holdTimer !== null) {
        window.clearTimeout(this.holdTimer);
        this.holdTimer = null;
      }
      if (didHold) {
        didHold = false;
        onHoldEnd(this.id);
      }
    };
    this.sprite.on('pointerup', (ev) => {
      if (ev.button === 2) return;
      const held = didHold;
      clearHold();
      if (!held) {
        this.tapPulse = 1;
        onTap(this.id);
      }
    });
    this.sprite.on('pointerupoutside', clearHold);
    this.sprite.on('pointercancel', clearHold);

    this.body.addChild(this.sprite);
    this.root.addChild(this.body);
  }

  setInteractiveCursor(interactive: boolean) {
    this.sprite.cursor = interactive ? 'pointer' : 'default';
  }

  setLandscapeLight(light: LandscapeLight) {
    this.light = light;
    for (const contact of this.contacts) contact.tint = light.shade;
    this.updateGrounding();
  }

  private updateGrounding() {
    const { width, height } = this.staticArt;
    const { positions, uvs } = projectShadow(width, height, this.footing.contacts, this.light, this.pose);
    this.cast.geometry.positions = positions;
    this.cast.geometry.uvs = uvs;
    const scale = this.baseSpriteScale;
    const profile = castProfile(this.footing, this.light, height, this.pose);
    this.cast.position.set(profile.x * scale, profile.y * scale);
    this.castOpacity = this.light.opacity * profile.strength;
    applyLandscapeLight(this.giFilter, this.shadowFilter, this.light, profile.softness);
    const bounds = this.pose?.bounds;
    this.sprite.x = bounds ? (bounds.left + bounds.width / 2 - width / 2) * scale : 0;
    this.sprite.y = ((bounds?.bottom ?? 0) - profile.elevation) * scale;
    this.sprite.scale.set(scale * (bounds?.height ?? height) / this.sprite.texture.height);
    contactPoints(this.footing, this.pose).forEach((point, i) => {
      const contact = this.contacts[i];
      contact.position.set((point.x - width / 2) * scale, 0.5 - point.rise * scale);
      contact.width = point.radius * scale * 2.8;
      contact.height = 9 * point.spread;
      contact.alpha = point.opacity * (this.footing.spectral ? 1 / 1.1 : 1);
    });
  }

  private startMotion(name: Motion) {
    this.counter = false;
    this.motion = name;
    this.motionTime = 0;
    this.motionFrame = -1;
    this.waitingFrame = null;
  }

  playAction(style: VFXStyle, counter: boolean) {
    if (!this.playback || this.playback.failed) return null;
    if (style === 'rapierLunge') this.startMotion('lunge');
    else if (style === 'riposte') this.startMotion('riposte');
    else return null;
    this.counter = counter && this.motion === 'lunge';
    this.advanceMotion(0, this.playback);
    const clip = this.playback.set.clips[this.motion];
    const impact = clip.impact ?? 0;
    return {
      ready: () => this.motionFrame >= impact,
      deadline: impact / clip.fps + 0.08
    };
  }

  inspectMotion() {
    return {
      motion: this.motion,
      frame: this.motionFrame,
      castTexture: this.cast.texture,
      contacts: this.contacts.map(c => [c.x, c.y] as const),
      decodedStrips: this.playback?.decodedStripCount ?? 0
    };
  }

  resetMotion() {
    if (!this.playback) return;
    this.startMotion('idle');
    this.showFrame(this.staticArt);
    this.playback.clear();
  }

  private showFrame(texture: Texture, pose?: Pose) {
    this.sprite.texture = texture;
    this.cast.texture = texture;
    this.mask = alphaMaskFor(texture);
    this.sprite.hitArea = this.mask;
    if (this.pose !== pose) {
      this.pose = pose;
      this.updateGrounding();
    } else {
      this.sprite.scale.set(this.baseHeight / texture.height);
    }
  }

  private advanceMotion(dt: number, window: MotionWindow) {
    let clip = window.set.clips[this.motion];
    const duration = clip.cells * clip.paths.length / clip.fps;
    // Let the first requested strip arrive before advancing the action.
    // A slow device still follows the clock once playback is underway.
    if (this.motionFrame >= 0 || this.motion === 'idle') this.motionTime += dt;
    if (this.motion === 'idle') this.motionTime %= duration;
    if (this.motion === 'lunge' && this.motionTime >= duration) {
      this.startMotion('idle');
      clip = window.set.clips.idle;
    }
    // Hold the final Riposte silhouette until the engine consumes the stance.
    // If decoding takes longer than a strip, chasing the clock would discard
    // every bitmap before display. Finish one request, then catch up to time.
    const index = this.waitingFrame ?? Math.min(clip.cells * clip.paths.length - 1, Math.round(this.motionTime * clip.fps));
    if (index === this.motionFrame) return;
    // Unwind the guard into the matching wide stance instead of snapping
    // straight to the windup or replaying the opening step from idle.
    const reverse = this.counter && index < 18;
    if (reverse) clip = window.set.clips.riposte;
    const cell = reverse ? clip.cells * clip.paths.length - 1 - index : index;
    const texture = window.frame(reverse ? 'riposte' : this.motion, cell, reverse);
    if (!texture) {
      this.waitingFrame = index;
      return;
    }
    this.waitingFrame = null;
    this.motionFrame = index;
    const pose = clip.poses[cell];
    this.showFrame(texture, clip.bounds ? { ...pose, bounds: clip.bounds } : pose);
  }

  destroy() {
    if (this.holdTimer !== null) {
      window.clearTimeout(this.holdTimer);
      this.holdTimer = null;
    }
    const geometry = this.cast.geometry;
    this.root.destroy({ children: true });
    this.playback?.clear();
    geometry.destroy();
  }

  syncData(
    unit: Combatant,
    isActive: boolean,
    isTargeted: boolean,
    isPrimaryTarget: boolean,
    isForeground: boolean,
    readyKind: AbilityKind | null,
    readyAccent: number,
    torchlight: number
  ) {
    if (!unit.riposte && this.motion === 'riposte') this.startMotion('idle');
    this.isActive = isActive;
    this.isTargeted = isTargeted;
    this.isPrimaryTarget = isPrimaryTarget;
    this.isForeground = isForeground;
    this.readyKind = readyKind;
    this.readyAccent = readyAccent;
    this.sanityValue = unit.sanity;
    this.sanityTier = getEffectiveSanityTier(unit);
    this.currentTorch = Math.max(0.1, Math.min(1, torchlight / TORCH_MAX));

    if (unit.currentHP <= 0) {
      this.isDead = true;
      this.isHovered = false;
      this.sprite.eventMode = 'none';
      if (this.holdTimer !== null) {
        window.clearTimeout(this.holdTimer);
        this.holdTimer = null;
      }
      return;
    }

    // Keep turn focus even when the actor is also the selected target.
    if (isActive) {
      this.targetSpotlight = 0.46;
      this.focusTintHex = 0xffca75;
    } else if (isTargeted) {
      this.targetSpotlight = isPrimaryTarget ? 0.34 : 0.24;
      this.focusTintHex = unit.isHero ? 0x9de6cc : 0xf2a0ac;
    } else {
      this.targetSpotlight = 0.0;
      this.focusTintHex = 0xf4e3b8;
    }

    if (unit.isHero) {
      if (this.sanityTier === 'afflicted') {
        this.baseTint = 0xd684aa;
        this.sanityHalo.visible = true;
        this.sanityHalo.clear().circle(0, 0, 38).stroke({ color: 0xd93855, width: 1.5, alpha: 0.55 });
      } else if (this.sanityTier === 'virtuous') {
        this.baseTint = 0xfff4d9;
        this.sanityHalo.visible = true;
        this.sanityHalo.clear().circle(0, 0, 42).stroke({ color: 0xebd18b, width: 1.5, alpha: 0.58 });
      } else if (unit.sanity <= SANITY_DIRE) {
        this.baseTint = 0xa892cc;
        this.sanityHalo.visible = false;
      } else if (unit.sanity < SANITY_LUCID) {
        this.baseTint = 0xd2c8e8;
        this.sanityHalo.visible = false;
      } else {
        this.baseTint = 0xffffff;
        this.sanityHalo.visible = false;
      }
    } else {
      this.sanityHalo.visible = false;
      this.baseTint = unit.isBoss && unit.bossPhaseTwo ? 0xf5b8c7 : 0xffffff;
    }

    if (this.hitFlash <= 0 && this.supportFlash <= 0) {
      this.sprite.tint = this.baseTint;
    }
  }

  update(dt: number, vfxTex: StylisedVFXTextures, particles: VFXSpriteParticle[], fxParent: Container) {
    const spill = this.isActive && !this.isDead ? 0.28 + 0.26 * this.currentTorch : 0;
    this.turnLight.alpha += (spill - this.turnLight.alpha) * Math.min(1, dt * 9);
    if (this.isDead) {
      if (this.root.alpha <= 0 && this.sprite.texture !== this.staticArt) this.resetMotion();
      if (this.root.alpha > 0) {
        this.root.alpha = Math.max(0, this.root.alpha - dt * 2.1);
      }
      return;
    }

    const lerp = Math.min(1, dt * 8.0);
    this.offsetX += (this.lungeX + this.recoilX - this.offsetX) * lerp;
    const halfWidth = this.staticArt.width * this.baseSpriteScale * this.currentScale / 2;
    const x = this.targetX + this.offsetX;
    // A wide flank can already occupy the gap. Limit its lunge without moving its resting slot.
    const clearance = Math.min(halfWidth + CENTRE_GAP, Math.abs(this.targetX - MIDLINE));
    this.root.x = this.isHero ? Math.min(x, MIDLINE - clearance) : Math.max(x, MIDLINE + clearance);

    if (this.isHovered) {
      this.hoverHoldTimer = Math.max(this.hoverHoldTimer, 0.24);
    } else if (this.hoverHoldTimer > 0) {
      this.hoverHoldTimer = Math.max(0, this.hoverHoldTimer - dt);
    }
    const effectiveHover = this.isHovered || this.hoverHoldTimer > 0;
    const hoverTarget = effectiveHover ? 1 : 0;
    const hoverRate = effectiveHover ? 10 : 6;
    this.hoverBlend += (hoverTarget - this.hoverBlend) * Math.min(1, dt * hoverRate);

    this.pressBlend += ((this.isPressed ? 1 : 0) - this.pressBlend) * Math.min(1, dt * 16);
    if (this.tapPulse > 0) this.tapPulse = Math.max(0, this.tapPulse - dt * 7.5);
    const bodyScale = 1 - this.pressBlend * 0.018 + Math.sin(this.tapPulse * Math.PI) * 0.022;
    this.body.scale.set(bodyScale);

    const goalSpot = Math.max(
      this.targetSpotlight,
      this.targetSpotlight + 0.22 * this.hoverBlend,
      0.44 * this.hoverBlend,
      this.targetSpotlight + 0.28 * this.tapPulse
    );
    this.currentSpotlight += (goalSpot - this.currentSpotlight) * Math.min(1, dt * 10);

    if (this.playback?.failed && this.sprite.texture !== this.staticArt) this.resetMotion();
    if (this.playback && !this.playback.failed) this.advanceMotion(dt, this.playback);

    setGroundedShadowAlpha(this.shadowFilter, this.castOpacity * (0.68 + 0.32 * this.currentTorch));

    this.recoilX *= 0.001 ** dt;
    if (this.hitFlash > 0) {
      this.hitFlash -= dt;
      if (this.hitFlash <= 0) this.sprite.tint = this.baseTint;
    }
    if (this.supportFlash > 0) {
      this.supportFlash -= dt;
      if (this.supportFlash <= 0) this.sprite.tint = this.baseTint;
    }

    // Pure 2.5D GI Lighting & Hover Spotlight (ZERO glowing outline borders!)
    updateCharacterGIFilter(this.giFilter, {
      torchStrength: this.currentTorch,
      spotlight: this.currentSpotlight,
      focusTintHex: this.hoverBlend > 0.25 ? 0xf7e8c6 : this.focusTintHex
    });

    if (this.readyKind === 'skill' || this.readyKind === 'ultimate') {
      this.readyMoteTimer += dt;
      const interval = this.readyKind === 'ultimate' ? 0.12 : 0.22;
      if (this.readyMoteTimer > interval) {
        this.readyMoteTimer = 0;
        this.spawnSoftMote(vfxTex.ember, this.readyAccent, particles, fxParent);
      }
    }

    if (this.isHero && (this.sanityValue < SANITY_LUCID || this.sanityTier === 'afflicted' || this.sanityTier === 'virtuous')) {
      this.wispTimer += dt;
      const interval = this.sanityTier === 'afflicted' || this.sanityValue <= SANITY_DIRE ? 0.26 : 0.55;
      if (this.wispTimer > interval) {
        this.wispTimer = 0;
        const isVirtue = this.sanityTier === 'virtuous';
        this.spawnSoftMote(
          isVirtue ? vfxTex.ember : vfxTex.mist,
          isVirtue ? 0xebd18b : 0x8b4fd9,
          particles,
          fxParent
        );
      }
    }
  }

  private spawnSoftMote(
    tex: Texture,
    color: number,
    particles: VFXSpriteParticle[],
    fxParent: Container,
    alpha = 0.62
  ) {
    const sp = new Sprite(tex);
    sp.anchor.set(0.5);
    sp.tint = color;
    sp.blendMode = 'add';
    sp.x = this.root.x + (Math.random() - 0.5) * 90 * this.currentScale;
    sp.y = this.root.y - (40 + Math.random() * 145) * this.currentScale;
    fxParent.addChild(sp);
    particles.push({
      sprite: sp,
      vx: (Math.random() - 0.5) * 24,
      vy: -(42 + Math.random() * 54),
      vRot: (Math.random() - 0.5) * 1.4,
      scaleStart: 0.18 + Math.random() * 0.18,
      scaleEnd: 0.04,
      alphaStart: alpha,
      life: 0,
      maxLife: 0.85 + Math.random() * 0.45
    });
  }
}
