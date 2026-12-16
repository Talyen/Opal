import { Application, Assets, Container, Graphics, Sprite, Text, TextStyle, type Texture } from 'pixi.js';
import { formationFor, slotX, stageSlot } from './staging';
import { sound } from './audio';
import { CombatantActor, type VFXSpriteParticle } from './CombatantActor';
import { ENEMIES, type EnemyKey } from './enemies';
import { BATTLE_BACKGROUNDS, LANDSCAPE_LIGHTS, makeEnemy, makeStartingParty } from './content';
import { loadDuelistMotion, type MotionSet } from './motion';
import type { Rng } from './rng';
import { type CombatEngine, TORCH_MAX, TORCH_START } from './engine';
import type { AbilityKind, BattleAnimationEvent, Combatant, VFXStyle } from './types';
import { buildStylisedVFXTextures, makeRadialCanvasTexture, type StylisedVFXTextures } from './vfxTextures';
import { pixi } from './palette';

// Logical design coordinates for the battle arena (scaled cleanly inside any viewport)
const DESIGN_W = 1280;
const DESIGN_H = 720;

interface FloatingLabel {
  text: Text;
  targetId: string;
  vy: number;
  life: number;
  maxLife: number;
}

interface ScheduledBeat {
  ready?: () => boolean;
  remaining: number;
  run: () => void;
}

export class BattleStage {
  private app = new Application();
  private world = new Container();
  private bgLayer = new Container();
  private arenaLayer = new Container();
  private unitLayer = new Container();
  private fxLayer = new Container();
  private atmosphereLayer = new Container();

  private vfxTextures!: StylisedVFXTextures;
  private motions = new Map<string, MotionSet>();
  private actors = new Map<string, CombatantActor>();
  private particles: VFXSpriteParticle[] = [];
  private ambientMotes: VFXSpriteParticle[] = [];
  private floatingLabels: FloatingLabel[] = [];
  private scheduledBeats: ScheduledBeat[] = [];

  private bgSprite: Sprite | null = null;
  private torchGlow: Sprite | null = null;
  private darkWash = new Graphics();
  private vignette: Sprite | null = null;
  private phaseFlash = new Graphics();

  private viewW = DESIGN_W;
  private viewH = DESIGN_H;
  private arenaScale = 1;

  private elapsed = 0;
  private ambientTimer = 0;
  private shakeTime = 0;
  private shakeIntensity = 0;
  private hitStopTimer = 0;
  private punchTime = 0;
  private punchY = 0;
  private punchZoom = 1;

  private lastEventId = -1;
  private currentTorchlight = TORCH_START;
  private engine: CombatEngine;
  /** HUD hooks: tap, press-and-hold start, hold release, hover, and right-click inspect on a combatant. */
  onTapUnit: ((id: string) => void) | null = null;
  onHoldUnit: ((id: string) => void) | null = null;
  onHoldEndUnit: ((id: string) => void) | null = null;
  onHoverUnit: ((id: string, hovered: boolean) => void) | null = null;
  onRightClickUnit: ((id: string) => void) | null = null;

  private camY = 0;
  private camScale = 1;
  private backdropEnemies: Combatant[] | null = null;
  private backdropPath: string;
  private pendingBackdrop: string | null = null;

  constructor(engine: CombatEngine, private readonly sceneryRng: Rng) {
    this.engine = engine;
    this.backdropPath = this.pickBackdrop();
  }

  get currentBackdrop() {
    return this.backdropPath;
  }

  actor(id: string) {
    return this.actors.get(id);
  }

  private pickBackdrop() {
    return BATTLE_BACKGROUNDS[Math.floor(this.sceneryRng() * BATTLE_BACKGROUNDS.length)];
  }

  private async changeBackdrop() {
    const path = this.pickBackdrop();
    if (path === this.pendingBackdrop) return;
    this.pendingBackdrop = path === this.backdropPath ? null : path;
    if (!this.pendingBackdrop) return;

    try {
      const texture = await Assets.load<Texture>(path);
      // A quick restart can supersede an in-flight load.
      if (path !== this.pendingBackdrop || !this.bgSprite) {
        if (path !== this.backdropPath) await Assets.unload(path);
        return;
      }
      const previous = this.backdropPath;
      this.prepareTexture(texture);
      this.bgSprite.texture = texture;
      this.backdropPath = path;
      for (const actor of this.actors.values()) actor.setLandscapeLight(LANDSCAPE_LIGHTS[path]);
      this.pendingBackdrop = null;
      this.layoutViewport();
      await Assets.unload(previous);
    } catch (error) {
      if (this.pendingBackdrop === path) this.pendingBackdrop = null;
      console.warn('Could not switch battle background', error);
    }
  }

  private prepareTexture(tex: Texture) {
    tex.source.scaleMode = 'linear';
    tex.source.autoGenerateMipmaps = true;
    tex.source.style.maxAnisotropy = 4;
    this.app.renderer.texture.initSource(tex.source);
    tex.source.updateMipmaps();
  }

  async mount(host: HTMLElement) {
    await this.app.init({
      resizeTo: host,
      backgroundColor: pixi('inkPage'),
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true
    });

    const canvas = this.app.canvas as HTMLCanvasElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    host.innerHTML = '';
    host.appendChild(canvas);

    const roster = [...makeStartingParty(), ...(Object.keys(ENEMIES) as EnemyKey[]).map(key => makeEnemy(key, 0))];
    const assetPaths = [this.backdropPath, ...new Set(roster.map(unit => unit.spritePath))];
    const hudPaths = new Set(roster.flatMap(unit => [
      unit.portraitPath, ...(unit.ultimateArtPath ? [unit.ultimateArtPath] : []),
      ...unit.abilities.map(ability => ability.cardArt).filter(Boolean)
    ]));
    const hudArt = Promise.all([...hudPaths].map(async path => {
      const image = new Image();
      image.src = path;
      await image.decode().catch(() => console.warn('Could not prepare', path));
    }));
    const idle = loadDuelistMotion().catch((error) => {
      console.warn('Using static Duelist artwork', error);
      return null;
    });
    const [, clip] = await Promise.all([Assets.load(assetPaths), idle, hudArt]);
    if (clip) {
      if (clip.opening) this.app.renderer.texture.initSource(clip.opening.frames[0].source);
      this.motions.set('assets/sprites/hero_duelist.webp', clip);
    }

    // Enable trilinear mipmaps + anisotropic filtering on all sprites/backgrounds
    // to eliminate downscale aliasing and subpixel shimmering during movement.
    for (const p of assetPaths) this.prepareTexture(Assets.get<Texture>(p));

    this.vfxTextures = buildStylisedVFXTextures();
    for (const texture of Object.values(this.vfxTextures)) this.app.renderer.texture.initSource(texture.source);

    this.unitLayer.sortableChildren = true;
    this.arenaLayer.addChild(this.unitLayer, this.fxLayer);
    this.world.addChild(this.bgLayer, this.arenaLayer);
    this.app.stage.addChild(this.world, this.atmosphereLayer);

    this.buildBackdropAndLighting();
    this.layoutViewport();

    // The canvas is shown at 100% of its host, so its buffer must follow every host size change
    // (not just window resizes) or the whole scene is stretched out of its native aspect ratio.
    const fit = () => {
      this.app.resize();
      this.layoutViewport();
    };
    new ResizeObserver(fit).observe(host);
    window.addEventListener('resize', fit);

    this.app.ticker.add((ticker) => {
      if (this.app.screen.width !== this.viewW || this.app.screen.height !== this.viewH) {
        this.layoutViewport();
      }
      const dt = Math.min(0.05, ticker.deltaMS / 1000);
      this.tick(dt);
    });
  }

  setPaused(paused: boolean) {
    if (paused) this.app.stop();
    else this.app.start();
  }

  private buildBackdropAndLighting() {
    const bgTex = Assets.get<Texture>(this.backdropPath);
    this.bgSprite = new Sprite(bgTex);
    this.bgSprite.anchor.set(0.5);
    this.bgLayer.addChild(this.bgSprite);

    const glowTex = makeRadialCanvasTexture(512, [
      [0.0, 'rgba(255, 202, 102, 0.34)'],
      [0.45, 'rgba(235, 140, 52, 0.14)'],
      [1.0, 'rgba(235, 140, 52, 0.0)']
    ]);
    this.torchGlow = new Sprite(glowTex);
    this.torchGlow.anchor.set(0.5);
    this.torchGlow.blendMode = 'add';
    this.bgLayer.addChild(this.torchGlow);

    this.darkWash.alpha = 0.05;
    this.atmosphereLayer.addChild(this.darkWash);

    const vigTex = makeRadialCanvasTexture(640, [
      [0.5, 'rgba(0, 0, 0, 0.0)'],
      [0.82, 'rgba(6, 4, 12, 0.14)'],
      [1.0, 'rgba(3, 2, 7, 0.4)']
    ]);
    this.vignette = new Sprite(vigTex);
    this.vignette.alpha = 0.5;
    this.atmosphereLayer.addChild(this.vignette);

    this.phaseFlash.alpha = 0;
    this.atmosphereLayer.addChild(this.phaseFlash);
  }

  /**
   * Full-bleed viewport layout:
   * - Background artwork ALWAYS covers 100% of the screen (zero black bars at any landscape ratio).
   * - Arena (units + VFX) scales safely inside the viewport, anchored to the floor line.
   */
  private layoutViewport() {
    this.viewW = Math.max(1, this.app.screen.width);
    this.viewH = Math.max(1, this.app.screen.height);

    this.world.pivot.set(this.viewW / 2, this.viewH / 2);
    this.world.position.set(this.viewW / 2, this.viewH / 2);

    // 1. Full-bleed background cover (with 10% camera-pan overscan)
    if (this.bgSprite) {
      const tex = this.bgSprite.texture;
      const coverScale = Math.max((this.viewW * 1.12) / tex.width, (this.viewH * 1.12) / tex.height);
      this.bgSprite.scale.set(coverScale);
      this.bgSprite.position.set(this.viewW / 2, this.viewH / 2);
    }

    if (this.torchGlow) {
      this.torchGlow.position.set(this.viewW * 0.3, this.viewH * 0.68);
      this.torchGlow.width = Math.max(this.viewW * 0.72, 760);
      this.torchGlow.height = Math.max(this.viewH * 0.9, 580);
    }

    // 2. Responsive arena framing (never crops outer heroes/enemies, never leaves black bars)
    this.arenaScale = Math.min(this.viewW / DESIGN_W, this.viewH / DESIGN_H);
    this.arenaLayer.scale.set(this.arenaScale);
    // Reserve space below the near row for footsteps and their shadows.
    // Taller screens already have this margin from fitting the design width.
    const spare = (this.viewH - DESIGN_H * this.arenaScale) / 2;
    this.arenaLayer.position.set(
      (this.viewW - DESIGN_W * this.arenaScale) / 2,
      spare - Math.max(0, 20 * this.arenaScale - spare)
    );

    for (const unit of this.engine.allUnits) {
      const actor = this.actors.get(unit.id);
      if (actor) {
        actor.targetX = slotX(unit, this.viewW / this.arenaScale);
        actor.root.x = actor.targetX;
      }
    }

    // 3. Full-viewport atmospheric overlays
    this.darkWash.clear().rect(0, 0, this.viewW, this.viewH).fill({ color: 0x05030a, alpha: 1 });
    this.phaseFlash.clear().rect(0, 0, this.viewW, this.viewH).fill({ color: 0x991fd6, alpha: 1 });
    if (this.vignette) {
      this.vignette.width = this.viewW;
      this.vignette.height = this.viewH;
    }
  }

  private clearTransientEffects() {
    this.scheduledBeats = [];
    this.hitStopTimer = 0;
    this.shakeTime = 0;
    this.punchTime = 0;
    for (const actor of this.actors.values()) {
      actor.resetMotion();
      actor.lungeX = 0;
      actor.recoilX = 0;
      actor.hitFlash = 0;
      actor.supportFlash = 0;
    }
    for (const p of this.particles) p.sprite.destroy();
    this.particles = [];
    for (const f of this.floatingLabels) f.text.destroy();
    this.floatingLabels = [];
  }

  sync() {
    const isBattle = this.engine.screen === 'battle';
    this.app.stage.visible = isBattle;

    // Load behind the Shrine or result screen. A menu restart skips those
    // screens but startNode still replaces the enemy roster.
    const roster = isBattle ? this.engine.enemies : null;
    if (this.backdropEnemies && this.backdropEnemies !== roster) {
      if (!isBattle) this.clearTransientEffects();
      void this.changeBackdrop();
    }
    this.backdropEnemies = roster;
    if (!isBattle) return;

    this.currentTorchlight = this.engine.torchlight;
    const all = this.engine.allUnits;
    const aspectOf = (unit: Combatant) => {
      const tex = Assets.get<Texture>(unit.spritePath);
      return tex.width / tex.height;
    };
    const formation = formationFor(all, aspectOf);
    const ids = new Set(all.map((u) => u.id));

    for (const [id, actor] of this.actors) {
      const unit = all.find((u) => u.id === id);
      if (!ids.has(id) || (unit && actor.isDead && unit.currentHP > 0)) {
        actor.destroy();
        this.actors.delete(id);
      }
    }

    const selectedAbility = this.engine.selectedAbility;
    const highlighted = this.engine.highlightedTargetIds;
    const primaryEnemyId = this.engine.primaryTargetEnemyId;
    const actionActorId = this.engine.activeActionActorId;
    const actionTargetSet = new Set(this.engine.activeActionTargetIds);
    for (const unit of all) {
      let actor = this.actors.get(unit.id);
      if (!actor) {
        const tex = Assets.get<Texture>(unit.spritePath);
        actor = new CombatantActor(
          unit,
          tex,
          this.vfxTextures,
          LANDSCAPE_LIGHTS[this.backdropPath],
          this.motions.get(unit.spritePath),
          (id) => (this.onTapUnit ? this.onTapUnit(id) : this.engine.tapUnit(id)),
          (id) => (this.onHoldUnit ? this.onHoldUnit(id) : this.engine.inspectUnit(id)),
          (id, hovered) => this.onHoverUnit?.(id, hovered),
          (id) => this.onHoldEndUnit?.(id),
          (id) => this.onRightClickUnit?.(id)
        );
        this.unitLayer.addChild(actor.root);
        this.actors.set(unit.id, actor);
      }

      const pos = stageSlot(unit, aspectOf(unit), formation, this.viewW / this.arenaScale);
      if (actor.targetX !== pos.x || actor.targetY !== pos.y || actor.targetScale !== pos.scale) {
        actor.root.zIndex = pos.front ? 2 : 1;
        actor.root.position.set(pos.x, pos.y);
        actor.root.scale.set(pos.scale);
        actor.currentScale = pos.scale;
        actor.targetX = pos.x;
        actor.targetY = pos.y;
        actor.targetScale = pos.scale;
      }
      const isActive = unit.id === this.engine.activeUnitId;
      const isTargeted = this.engine.isPlayerTurn && highlighted.has(unit.id);
      const isPrimaryEnemy = unit.id === primaryEnemyId && this.engine.isPlayerTurn;
      const recessed = (this.engine.isPlayerTurn || actionActorId !== null) &&
        !isActive && !isTargeted && unit.id !== actionActorId && !actionTargetSet.has(unit.id);

      const readyKind: AbilityKind | null =
        isActive && unit.isHero && this.engine.isPlayerTurn ? (selectedAbility?.kind ?? null) : null;
      const readyAccent = selectedAbility?.accentHex ?? 0xffe485;

      actor.setInteractiveCursor(!this.engine.inEnemySequence && (this.engine.isPlayerTurn || unit.isHero));
      actor.syncData(
        unit,
        isActive,
        isTargeted,
        isPrimaryEnemy,
        pos.front,
        recessed,
        readyKind,
        readyAccent,
        this.engine.torchlight
      );
    }

    const ev = this.engine.latestAnimationEvent;
    if (!ev) {
      if (this.lastEventId !== -1) {
        this.lastEventId = -1;
        this.clearTransientEffects();
      }
    } else if (ev.id !== this.lastEventId) {
      this.lastEventId = ev.id;
      this.playAnimationEvent(ev);
    }
  }

  /** Highlight a combatant from external HUD hover (e.g. hovering its turn-ribbon medallion). */
  setHoveredUnit(id: string | null) {
    for (const [uid, actor] of this.actors) {
      actor.isHovered = uid === id;
    }
  }

  /**
   * Where a combatant is on screen, in CSS pixels, for the DOM HUD:
   * feet position, head height and current scale (follows the live camera).
   */
  unitAnchor(id: string, spanPx = 0): { x: number; y: number; headY: number; artTop: number; scale: number; fg: boolean } | null {
    const actor = this.actors.get(id);
    if (!actor || actor.root.destroyed) return null;
    const feet = actor.root.toGlobal({ x: 0, y: 0 });
    const head = actor.root.toGlobal({ x: 0, y: actor.sprite.y - actor.baseHeight * 0.92 });
    // Top of the actual artwork across the columns a HUD element would cover (spanPx wide, centred on the unit).
    let artTop = head.y;
    if (actor.mask) {
      const half = Math.max(1, spanPx / 2);
      const l = actor.sprite.toLocal({ x: feet.x - half, y: feet.y });
      const r = actor.sprite.toLocal({ x: feet.x + half, y: feet.y });
      artTop = actor.sprite.toGlobal({ x: 0, y: actor.mask.topBetween(l.x, r.x) }).y;
    }
    return { x: feet.x, y: feet.y, headY: head.y, artTop, scale: actor.targetScale, fg: actor.isForeground };
  }

  private scheduleBeat(delaySec: number, run: () => void, ready?: () => boolean) {
    this.scheduledBeats.push({ remaining: delaySec, run, ready });
  }

  private playAnimationEvent(ev: BattleAnimationEvent) {
    if (ev.tick) {
      this.playTick(ev);
      return;
    }
    const actor = this.actors.get(ev.actorId);
    if (!actor) return;

    const isHero = ev.actorId.startsWith('hero_');
    const dir = isHero ? 1 : -1;
    const isSupport = ev.vfx === 'riposte' || ev.vfx === 'swornWard' || ev.vfx === 'prismaticMantle';
    const firstTarget = ev.targetIds.length ? this.actors.get(ev.targetIds[0]) : undefined;

    const impact = actor.playAction(ev.vfx, ev.actorId !== this.engine.activeUnitId);
    const animated = impact !== null;
    if (!animated && ev.vfx !== 'riposte') actor.lungeX = -32 * dir;

    this.scheduleBeat(0.105, () => {
      if (animated || ev.vfx === 'riposte' || !this.actors.has(ev.actorId)) return;
      if (isSupport) {
        actor.lungeX = 18 * dir;
      } else {
        actor.lungeX = 28 * dir;
      }
    });

    // Trigger on the displayed pose, with a deadline in case decoding stalls.
    this.scheduleBeat(impact ? impact.deadline : 0.235, () => {
      sound.playAttackSFX(ev.vfx, ev.isUltimate);
      this.spawnStylisedVFX(ev.vfx, ev.targetIds, ev.isUltimate);
      this.shakeIntensity = ev.screenShake;
      this.shakeTime = ev.isUltimate ? 0.34 : 0.22;
      // The authored extension already holds briefly at impact.
      if (!animated) this.hitStopTimer = ev.isUltimate ? 0.08 : 0.055;

      if (firstTarget && !isSupport) {
        this.punchTime = ev.isUltimate ? 0.36 : 0.22;
        this.punchZoom = ev.isUltimate ? 1.12 : 1.07;
        this.punchY = -14;
      }

      for (const tid of ev.targetIds) {
        const tActor = this.actors.get(tid);
        if (!tActor) continue;
        if (isSupport) {
          tActor.supportFlash = 0.25;
          tActor.sprite.tint = 0xfff0b3;
        } else {
          tActor.recoilX = 36 * dir;
          tActor.hitFlash = 0.14;
          tActor.sprite.tint = 0xffffff;
        }
      }

      for (const spec of ev.floatingTexts) {
        this.spawnFloatingNumber(spec.targetId, spec.text, spec.colorHex, spec.isLarge);
      }

      if (ev.bossPhaseShift) {
        this.phaseFlash.alpha = 0.55;
      }
    }, impact?.ready);

    this.scheduleBeat(ev.isUltimate ? 0.425 : 0.355, () => {
      if (!this.actors.has(ev.actorId)) return;
      actor.lungeX = 0;
    });
  }

  /** Damage over time, Thorns and skipped turns: numbers and a flinch, with nobody performing. */
  private playTick(ev: BattleAnimationEvent) {
    this.scheduleBeat(0.12, () => {
      for (const tid of ev.targetIds) {
        const tActor = this.actors.get(tid);
        if (!tActor) continue;
        tActor.hitFlash = 0.12;
        tActor.sprite.tint = 0xffffff;
      }
      this.shakeIntensity = ev.screenShake;
      this.shakeTime = 0.16;
      for (const spec of ev.floatingTexts) {
        this.spawnFloatingNumber(spec.targetId, spec.text, spec.colorHex, spec.isLarge);
      }
      if (ev.bossPhaseShift) this.phaseFlash.alpha = 0.55;
    });
  }

  private spawnStylisedVFX(style: VFXStyle, targetIds: string[], isUlt: boolean) {
    const colorMap: Record<VFXStyle, number> = {
      rapierLunge: 0xeee4cf,
      riposte: 0xe6d2a6,
      coupDeGrace: 0xfff1d6,
      bloodLance: 0xff3b5c,
      sanguineTithe: 0xe0213f,
      crimsonCommunion: 0xff1e45,
      pommelRebuke: 0xf2e6c8,
      swornWard: 0x6ed6d0,
      prismaticMantle: 0xa7e8ff,
      dreadMist: 0xa64dff,
      shadowClaw: 0xd94b75,
      seraphJudgement: 0xc266ff
    };
    const col = colorMap[style];

    for (const tid of targetIds) {
      const actor = this.actors.get(tid);
      if (!actor) continue;
      const cx = actor.targetX;
      // Scale VFX impact height with actor scale so foreground close-ups get chest-level impacts (never clipped off bottom!)
      const cy = Math.min(540, actor.targetY - actor.baseHeight * actor.targetScale * 0.56);

      if (style === 'seraphJudgement') {
        const p = new Sprite(this.vfxTextures.pillar);
        p.anchor.set(0.5, 0.85);
        p.tint = col;
        p.blendMode = 'add';
        p.position.set(cx, cy + 120);
        this.fxLayer.addChild(p);
        this.particles.push({
          sprite: p,
          vx: 0,
          vy: 0,
          vRot: 0,
          scaleStart: isUlt ? 1.38 : 1.0,
          scaleEnd: 0.12,
          alphaStart: 0.94,
          life: 0,
          maxLife: 0.42
        });
      } else if (
        style === 'riposte' ||
        style === 'swornWard' ||
        style === 'prismaticMantle' ||
        style === 'dreadMist' ||
        style === 'crimsonCommunion'
      ) {
        const r = new Sprite(this.vfxTextures.ring);
        r.anchor.set(0.5);
        r.tint = col;
        r.blendMode = 'add';
        r.position.set(cx, cy);
        this.fxLayer.addChild(r);
        this.particles.push({
          sprite: r,
          vx: 0,
          vy: 0,
          vRot: 0.9,
          scaleStart: 0.3,
          scaleEnd: isUlt ? 1.6 : 1.05,
          alphaStart: 0.96,
          life: 0,
          maxLife: 0.34
        });
      } else {
        const s = new Sprite(this.vfxTextures.slash);
        s.anchor.set(0.5);
        s.tint = col;
        s.blendMode = 'add';
        s.position.set(cx, cy);
        s.rotation = (Math.random() - 0.5) * 0.45;
        this.fxLayer.addChild(s);
        this.particles.push({
          sprite: s,
          vx: 0,
          vy: 0,
          vRot: 0.25,
          scaleStart: 0.65,
          scaleEnd: isUlt ? 1.75 : 1.2,
          alphaStart: 1.0,
          life: 0,
          maxLife: 0.24
        });
      }

      const count = isUlt ? 24 : 14;
      const isDread = style === 'dreadMist' || style === 'seraphJudgement';
      const burstTex = isDread ? this.vfxTextures.mist : this.vfxTextures.shard;
      for (let i = 0; i < count; i++) {
        const sp = new Sprite(burstTex);
        sp.anchor.set(0.5);
        sp.tint = i % 4 === 0 ? 0xffffff : col;
        sp.blendMode = 'add';
        sp.position.set(cx, cy);
        this.fxLayer.addChild(sp);
        const ang = Math.random() * Math.PI * 2;
        const spd = 120 + Math.random() * 260;
        this.particles.push({
          sprite: sp,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          vRot: isDread ? (Math.random() - 0.5) * 2.4 : 0,
          scaleStart: 0.26 + Math.random() * 0.34,
          scaleEnd: 0.04,
          alphaStart: 0.95,
          life: 0,
          maxLife: 0.28 + Math.random() * 0.26,
          orientToVelocity: !isDread
        });
      }
    }
  }

  private spawnFloatingNumber(targetId: string, label: string, colorHex: number, isLarge: boolean) {
    const actor = this.actors.get(targetId);
    const anchor = this.unitAnchor(targetId, 118);
    if (!actor || !anchor) return;
    const isWord = label.length > 4;
    const txt = new Text({
      text: label,
      style: new TextStyle({
        fontFamily: 'EB Garamond Variable, Georgia, serif',
        fontSize: isLarge ? 54 : isWord ? 24 : 38,
        fontWeight: '700',
        fill: colorHex,
        stroke: { color: 0x0b0806, width: 4, join: 'round' },
        dropShadow: { color: 0x000000, alpha: 0.9, blur: 8, distance: 2 }
      })
    });
    txt.anchor.set(0.5);
    // Numbers rise from just over the struck unit's head, clear of the hit effect on its body,
    // and stack when several land on one unit at once.
    const stacked = this.floatingLabels.filter((f) => f.targetId === targetId && f.life < 0.3).length;
    const at = this.fxLayer.toLocal({ x: anchor.x, y: Math.max(150, anchor.artTop + 40) });
    txt.position.set(at.x + (stacked % 2 ? 26 : -6), at.y + stacked * 34);
    this.fxLayer.addChild(txt);
    this.floatingLabels.push({ text: txt, targetId, vy: -34, life: 0, maxLife: 1.3 });
  }

  private tick(dt: number) {
    if (!this.app.stage.visible) return;
    for (let i = this.scheduledBeats.length - 1; i >= 0; i--) {
      const b = this.scheduledBeats[i];
      b.remaining -= dt;
      if (b.remaining <= 0 || b.ready?.()) {
        this.scheduledBeats.splice(i, 1);
        b.run();
      }
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      return;
    }

    this.elapsed += dt;

    for (const actor of this.actors.values()) {
      actor.update(dt, this.vfxTextures, this.particles, this.fxLayer);
    }

    const torchRatio = this.currentTorchlight / TORCH_MAX;
    if (this.torchGlow) {
      const flicker = 0.94 + Math.sin(this.elapsed * 5.3) * 0.04 + Math.sin(this.elapsed * 11.7) * 0.02;
      this.torchGlow.alpha = (0.1 + torchRatio * 0.68) * flicker;
      this.torchGlow.scale.set((0.68 + torchRatio * 0.4) * flicker);
    }
    // Strong environmental darkness cue as Torch drops (replaces Torch bar!)
    this.darkWash.alpha = Math.max(0.02, (1 - torchRatio) ** 1.15 * 0.62);
    if (this.vignette) {
      // Keep the frame light; the dark wash carries the low-Torch cue.
      this.vignette.alpha = 0.5 + (1 - torchRatio) * 0.3;
    }
    if (this.phaseFlash.alpha > 0) {
      this.phaseFlash.alpha = Math.max(0, this.phaseFlash.alpha - dt * 0.9);
    }

    const camLerp = Math.min(1, dt * 7);
    // Keep the camera still during selection and turn changes. Punch only on impact.
    const goalY = this.punchTime > 0 ? this.punchY : 0;
    const goalScale = this.punchTime > 0 ? this.punchZoom : 1;
    if (this.punchTime > 0) this.punchTime -= dt;

    this.camY += (goalY - this.camY) * camLerp;
    this.camScale += (goalScale - this.camScale) * camLerp;

    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      sx = (Math.random() - 0.5) * 2 * Math.min(this.shakeIntensity, 8 * this.arenaScale);
      sy = (Math.random() - 0.5) * 1.2 * this.shakeIntensity;
    }
    this.world.position.set(this.viewW / 2 + sx, this.viewH / 2 + this.camY + sy);
    this.world.scale.set(this.camScale);

    // Ambient embers across full viewport
    this.ambientTimer += dt;
    if (this.ambientTimer > 0.3 && this.ambientMotes.length < 26) {
      this.ambientTimer = 0;
      const isEmber = Math.random() < torchRatio;
      const sp = new Sprite(this.vfxTextures.ember);
      sp.anchor.set(0.5);
      sp.tint = isEmber ? 0xffcb66 : 0x8fa0bf;
      sp.blendMode = 'add';
      sp.position.set(
        isEmber ? Math.random() * this.viewW * 0.55 : Math.random() * this.viewW,
        this.viewH * (0.58 + Math.random() * 0.4)
      );
      this.bgLayer.addChild(sp);
      this.ambientMotes.push({
        sprite: sp,
        vx: (Math.random() - 0.5) * 18,
        vy: -(24 + Math.random() * 34),
        vRot: 0,
        scaleStart: isEmber ? 0.14 : 0.1,
        scaleEnd: 0.03,
        alphaStart: isEmber ? 0.65 : 0.3,
        life: 0,
        maxLife: 3.5 + Math.random() * 2.5
      });
    }

    this.stepParticles(this.particles, dt);
    this.stepParticles(this.ambientMotes, dt);

    for (let i = this.floatingLabels.length - 1; i >= 0; i--) {
      const f = this.floatingLabels[i];
      f.life += dt;
      f.text.y += f.vy * dt;
      // A quick pop in, a steady hold, then a fade over the last 40%.
      f.text.scale.set(f.life < 0.12 ? 1.25 - (f.life / 0.12) * 0.25 : 1);
      f.text.alpha = Math.min(1, Math.max(0, (f.maxLife - f.life) / (f.maxLife * 0.4)));
      if (f.life >= f.maxLife) {
        f.text.destroy();
        this.floatingLabels.splice(i, 1);
      }
    }
  }

  private stepParticles(list: VFXSpriteParticle[], dt: number) {
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life += dt;
      const ratio = Math.min(1, p.life / p.maxLife);
      p.sprite.x += p.vx * dt;
      p.sprite.y += p.vy * dt;
      if (p.orientToVelocity) {
        p.sprite.rotation = Math.atan2(p.vy, p.vx) + Math.PI / 2;
      } else {
        p.sprite.rotation += p.vRot * dt;
      }
      p.sprite.alpha = p.alphaStart * (1 - ratio);
      const s = p.scaleStart + (p.scaleEnd - p.scaleStart) * ratio;
      p.sprite.scale.set(s);
      if (p.life >= p.maxLife) {
        p.sprite.destroy();
        list.splice(i, 1);
      }
    }
  }
}
