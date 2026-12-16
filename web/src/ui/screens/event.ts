// Pick 3: the same card row and centered outcome for every three-way event.
import { sound } from '../../audio';
import { type CombatEngine, getEffectiveSanityTier, healthAfterOffer, lightAfterOffer, type Offering, restoredLight, RUN_PATH, sanityAfterOffer, SANITY_MAX, TORCH_FAILING, TORCH_GUTTERING, TORCH_MAX } from '../../engine';
import { iconSvg, type IconName } from '../../icons';
import { formatLines, ICON_MD, ICON_SM, pct } from '../dom';
import { highlightKeywords } from '../../keywords';
import { rewardById } from '../../rewards';
import { torchCopy } from '../combatantInfo';
import type { RewardId } from '../../types';

interface EventOffer {
  id: Offering;
  icon: IconName;
  title: string;
  cta: string;
  art?: string;
  outcome?: string;
  unavailable?: boolean;
  /** What the offer does, in keyword wording: one short sentence per line. */
  detail: string;
}

interface EventDefinition {
  /** Backdrop art; null keeps the landscape of the battle just won. */
  backdrop: string | null;
  heading: string;
  resultHeading: string;
  continueLabel: string;
  offers: (engine: CombatEngine) => EventOffer[];
  choose: (engine: CombatEngine, id: string) => void;
  resultText: (engine: CombatEngine) => string | null;
  finish: (engine: CombatEngine) => void;
}

function lightChange(t: number) {
  return t === TORCH_MAX ? 'Torch is already full.' : `Torch ${t} → ${restoredLight(t)}`;
}

const SHRINE: EventDefinition = {
  backdrop: 'assets/bg/bg_shrine.webp',
  heading: 'The Shrine',
  resultHeading: 'Oath Sealed',
  continueLabel: 'Ascend',
  offers: (engine) => {
    const fullHealth = engine.heroes.every((h) => h.currentHP === h.maxHP);
    const brazierFull = engine.torchlight === TORCH_MAX && engine.heroes.every((h) =>
      h.currentHP <= 0 || (h.currentHP === h.maxHP && h.sanity === SANITY_MAX && h.resolveState !== 'afflicted')
    );
    const fallenHero = engine.heroes.some((h) => h.currentHP <= 0);
    return [
      {
        id: 'brazier', icon: 'campfire', title: 'Kindle the Brazier', cta: 'Kindle',
        unavailable: brazierFull,
        detail: brazierFull
          ? 'Torch, Health and Sanity are full.'
          : 'Gain 4 Torch.\nLiving heroes restore 3 Sanity and 3 Health.'
      },
      {
        id: 'rations',
        icon: 'bowlFood',
        title: 'Share Rations',
        cta: fallenHero ? 'Revive' : 'Rest',
        unavailable: fullHealth,
        detail: fullHealth ? 'Everyone is at full Health.' : fallenHero
          ? 'The fallen rise with 45% of their Health.\nEvery other hero restores 40% of their Health.'
          : 'Every hero restores 40% of their Health.'
      },
      {
        id: 'reliquary', icon: 'crown', title: 'Shatter the Reliquary', cta: 'Shatter',
        detail: 'Battle Start: Every hero gains 1 Forge.\nUltimates are ready a turn sooner.\nLiving heroes lose 2 Sanity, down to 1.'
      }
    ];
  },
  choose: (engine, id) => engine.chooseShrine(id as 'brazier' | 'rations' | 'reliquary'),
  resultText: (engine) => engine.shrineResultText,
  finish: (engine) => engine.continueFromShrine()
};

const REWARD_ICONS: Record<RewardId, IconName> = {
  whetstone: 'hammer',
  bulwark: 'shieldChevron',
  ember: 'fire',
  veil: 'moon',
  thornwreath: 'leaf',
  hook: 'knife',
  knucklebone: 'bone',
  wick: 'sunHorizon',
  salts: 'brain',
  dressing: 'firstAid',
  oil: 'flame'
};

const SPOILS: EventDefinition = {
  backdrop: null,
  heading: 'Spoils',
  resultHeading: 'Spoils Taken',
  continueLabel: 'Press On',
  offers: (engine) =>
    engine.rewardOffers.map((id) => {
      const r = rewardById(id);
      let detail = r.detail;
      let outcome: string | undefined;
      let unavailable = id === 'oil' && engine.torchlight === TORCH_MAX;
      if (id === 'oil') detail = lightChange(engine.torchlight);
      if (id === 'dressing' || id === 'salts') {
        const healing = id === 'dressing';
        const gains = engine.heroes.flatMap((h) => {
          const amount = healing ? healthAfterOffer(h, id) - h.currentHP : sanityAfterOffer(h, id) - h.sanity;
          if (healing && h.currentHP <= 0) return [`${h.name} revived with ${amount} Health.`];
          const recovered = !healing && h.currentHP > 0 && h.resolveState === 'afflicted';
          if (recovered) return [`${h.name} recovered${amount ? ` (+${amount} Sanity)` : ''}.`];
          return amount > 0 ? [`${h.name} regained ${amount} ${healing ? 'Health' : 'Sanity'}.`] : [];
        });
        unavailable = !gains.length;
        if (unavailable) detail = healing ? 'Everyone is at full Health.' : 'All living heroes have full Sanity.';
        else if (healing && engine.heroes.every((h) => h.currentHP > 0)) detail = 'Every hero restores up to 5 Health.';
        else if (!healing) {
          detail = 'Living heroes restore up to 4 Sanity.';
          if (engine.heroes.some((h) => h.currentHP > 0 && h.resolveState === 'afflicted')) detail += '\nAfflicted heroes recover.';
        }
        outcome = gains.join('\n') || detail;
      }
      // Name what is being taken, so the commitment reads on the button itself.
      return { id, icon: REWARD_ICONS[id], title: r.title, cta: `Take ${r.title}`, detail, outcome, unavailable };
    }),
  choose: (engine, id) => engine.chooseReward(id as Parameters<CombatEngine['chooseReward']>[0]),
  resultText: (engine) => engine.rewardResultText,
  finish: (engine) => engine.continueFromReward()
};

const definitionFor = (engine: CombatEngine) => (engine.screen === 'reward' ? SPOILS : SHRINE);

/**
 * One mark per stop: passed stops gold, the current one lit, the boss larger.
 * At the end of a run the current stop is where the party fell, or every stop is passed.
 */
export function pathMarks(engine: CombatEngine, end?: 'fell' | 'won'): string {
  const at = end === 'won' ? RUN_PATH.length + 1 : engine.currentNodeIndex;
  const icons = { battle: 'swords', shrine: 'campfire', reward: 'sparkles', boss: 'skull' } as const;
  const names = { battle: 'Battle', shrine: 'Shrine', reward: 'Spoils', boss: 'Boss' } as const;
  const label = end === 'won' ? `All ${RUN_PATH.length} stops` : `Stop ${engine.currentNodeIndex} of ${RUN_PATH.length}`;
  return `<div class="path-marks" role="img" aria-label="${label}. ${RUN_PATH.map((stop) => stop.kind).join(', ')}">${RUN_PATH.map(
    (stop, i) => {
      const n = i + 1;
      const state = n < at ? 'done' : n === at ? (end === 'fell' ? 'fell' : 'here') : '';
      // Each mark names its stop on hover, in the game's own tooltip rather than the browser's.
      return `<i class="${state} ${stop.kind}" style="--i:${i}">${iconSvg(icons[stop.kind], { size: stop.kind === 'boss' ? ICON_MD : ICON_SM })}<b class="mark-tip" aria-hidden="true">${names[stop.kind]}</b></i>`;
    }
  ).join('')}</div>`;
}

function partyStrip(engine: CombatEngine): string {
  const t = engine.torchlight;
  const light = t < TORCH_FAILING ? 'fail' : t < TORCH_GUTTERING ? 'low' : '';
  return `<div class="shrine-party obj z">
    ${engine.heroes
      .map((h) => {
        const dead = h.currentHP <= 0;
        const tier = getEffectiveSanityTier(h);
        const condition = dead ? 'Fallen' : `Health ${h.currentHP}/${h.maxHP}\nSanity ${h.sanity}/${SANITY_MAX}`;
        return `<button type="button" class="shrine-hero ${dead ? 'fallen' : tier}">
          <img src="${h.portraitPath}" alt="${h.name}"/>
          <span class="bar"><i style="width:${pct(h)}%"></i><i class="recovery"></i></span>
          <span class="condition"><strong>${h.name}</strong>${highlightKeywords(condition)}</span>
        </button>`;
      })
      .join('')}
    <button type="button" class="shrine-flame ${light}" style="--t:${(t / TORCH_MAX).toFixed(2)}" aria-label="Torch">
      <span class="flame-ghost" aria-hidden="true">${iconSvg('flame', { size: ICON_MD })}</span>
      <span class="flame-ic">${iconSvg('flame', { size: ICON_MD })}</span>
      <span class="condition"><strong>Torch ${t} / ${TORCH_MAX}</strong>${torchCopy(t).name}</span>
    </button>
    ${pathMarks(engine)}
  </div>`;
}

function cardFace(offer: EventOffer) {
  const face = offer.art
    ? `<img src="${offer.art}" alt=""/>`
    : `<span class="offer-seal"><span class="finials"></span>${iconSvg(offer.icon, { size: 84 })}</span>`;
  return `<span class="offer-face" aria-hidden="true">${face}</span>`;
}

function offerDetail(offer: EventOffer, outcome = false) {
  const text = outcome ? offer.outcome ?? offer.detail : offer.detail;
  return `<div class="detail-inner"><strong class="offer-name">${offer.title}</strong>${formatLines(text)}</div>`;
}

function syncPartyStrip(host: HTMLElement, engine: CombatEngine) {
  const heroes = host.querySelectorAll<HTMLElement>('.shrine-hero');
  engine.heroes.forEach((h, i) => {
    const el = heroes[i];
    if (!el) return;
    const dead = h.currentHP <= 0;
    const tier = getEffectiveSanityTier(h);
    el.className = `shrine-hero ${dead ? 'fallen' : tier}`;
    const fill = el.querySelector<HTMLElement>('.bar i:first-child');
    const rec = el.querySelector<HTMLElement>('.recovery');
    if (fill) fill.style.width = `${pct(h)}%`;
    if (rec) rec.style.width = '0%';
    const cond = el.querySelector<HTMLElement>('.condition');
    if (cond) {
      const text = dead ? 'Fallen' : `Health ${h.currentHP}/${h.maxHP}\nSanity ${h.sanity}/${SANITY_MAX}`;
      cond.innerHTML = `<strong>${h.name}</strong>${highlightKeywords(text)}`;
    }
  });
  const flame = host.querySelector<HTMLElement>('.shrine-flame');
  if (flame) {
    const prevT = parseFloat(flame.style.getPropertyValue('--t') || '0');
    const t = engine.torchlight;
    const nextT = t / TORCH_MAX;
    flame.style.setProperty('--t', nextT.toFixed(2));
    flame.classList.remove('gain', 'flinch', 'flare');
    flame.classList.toggle('low', t >= TORCH_FAILING && t < TORCH_GUTTERING);
    flame.classList.toggle('fail', t < TORCH_FAILING);
    if (Math.abs(nextT - prevT) > 0.001) {
      void flame.offsetWidth;
      flame.classList.add(nextT > prevT ? 'flare' : 'flinch');
    }
    const cond = flame.querySelector<HTMLElement>('.condition');
    if (cond) cond.innerHTML = `<strong>Torch ${t} / ${TORCH_MAX}</strong>${torchCopy(t).name}`;
  }
}

export function createEventScreen(engine: CombatEngine, host: HTMLElement, battleBackdrop: () => string) {
  let event = SHRINE;
  let offers: EventOffer[] = [];
  let selected = 0;
  let skip = false;
  let scene = '';

  function select(index: number, animateDetail = true) {
    selected = index;
    const offer = offers[index];
    host.querySelectorAll<HTMLButtonElement>('.offer').forEach((card, i) => {
      card.classList.toggle('sel', index === i);
      card.setAttribute('aria-pressed', String(index === i));
      if (index === i) card.setAttribute('aria-describedby', 'offer-detail');
      else card.removeAttribute('aria-describedby');
    });
    const detail = host.querySelector<HTMLElement>('#offer-detail')!;
    detail.style.setProperty('--slot', String(index - 1));
    detail.innerHTML = offerDetail(offer);
    if (animateDetail) {
      const inner = detail.firstElementChild;
      inner?.classList.add('swap');
    }
    const confirm = host.querySelector<HTMLButtonElement>('#s-confirm')!;
    confirm.textContent = skip ? event.continueLabel : offer.cta;
    confirm.disabled = !skip && !!offer.unavailable;
    // Like the pale Health segments, the flame previews the light the offer would restore.
    const flame = host.querySelector<HTMLElement>('.shrine-flame');
    if (flame) {
      const after = lightAfterOffer(engine.torchlight, offer.id);
      flame.style.setProperty('--t-next', (after / TORCH_MAX).toFixed(2));
      flame.classList.toggle('gain', after > engine.torchlight);
    }
    host.querySelectorAll<HTMLElement>('.shrine-hero').forEach((portrait, i) => {
      const h = engine.heroes[i];
      const bar = portrait.querySelector<HTMLElement>('.recovery')!;
      bar.style.width = `${100 * (healthAfterOffer(h, offer.id) - h.currentHP) / h.maxHP}%`;
    });
  }

  function render() {
    const result = event.resultText(engine);
    const chosen = offers.find((o) => o.id === engine.takenOffer);
    const existingCap = result ? host.querySelector<HTMLElement>('.screen.shrine .shrine-cap') : null;
    if (result && existingCap) {
      // Keep the party strip alive so Health bars fill into their recovery preview and the flame flares.
      syncPartyStrip(host, engine);
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const ghosts = reduced || !chosen
        ? ''
        : offers
            .map((o, i) =>
              o.id === chosen.id
                ? ''
                : `<div class="offer-out" style="--slot:${i - 1}" data-id="${o.id}" aria-hidden="true">${cardFace(o).replace('offer-face', 'offer-face-out')}</div>`
            )
            .join('');
      const chosenCard = chosen
        ? `<div class="offer-result" data-id="${chosen.id}" style="--slot:${offers.indexOf(chosen) - 1}">${cardFace(chosen)}</div>`
        : '';
      existingCap.innerHTML = `
        <h2 class="heading-swap">${event.resultHeading}</h2>
        <div class="offer-row">${ghosts}${chosenCard}</div>
        ${event === SPOILS && chosen
          ? `<div class="detail detail-result" style="--slot:0">${offerDetail(chosen, true)}</div>`
          : `<p>${result}</p>`}
        <button type="button" class="btn" id="s-go">${event.continueLabel}</button>`;
      if (ghosts) {
        window.setTimeout(() => {
          for (const g of existingCap.querySelectorAll('.offer-out')) g.remove();
        }, 200);
      }
      existingCap.querySelector('.btn')!.addEventListener('click', () => {
        sound.playConfirm();
        event.finish(engine);
      });
      return;
    }

    const cards = chosen
      ? `<div class="offer-result" data-id="${chosen.id}" style="--slot:${offers.indexOf(chosen) - 1}">${cardFace(chosen)}</div>`
      : offers.map((o, i) => `<button type="button" class="offer" style="--i:${i}" data-id="${o.id}" aria-label="${o.title}" data-unavailable="${!!o.unavailable}">${cardFace(o)}</button>`).join('');
    host.innerHTML = `<div class="screen shrine">
      <div class="key" style="background-image:url(${scene})"></div>
      <div class="dark"></div>
      ${partyStrip(engine)}
      <div class="shrine-cap obj z">
        <h2>${result ? event.resultHeading : event.heading}</h2>
        <div class="offer-row">${cards}</div>
        ${result
          ? `${event === SPOILS && chosen
              ? `<div class="detail detail-result" style="--slot:0">${offerDetail(chosen, true)}</div>`
              : `<p>${result}</p>`}
             <button type="button" class="btn" id="s-go">${event.continueLabel}</button>`
          : `<div class="detail detail-in" id="offer-detail" role="tooltip" aria-live="polite"></div>
             <button type="button" class="btn" id="s-confirm"></button>`}
      </div>
    </div>`;

    host.querySelector('.btn')!.addEventListener('click', () => {
      sound.playConfirm();
      if (result || skip) event.finish(engine);
      else event.choose(engine, offers[selected].id);
    });
    if (result) return;

    const first = offers.findIndex((offer) => !offer.unavailable);
    skip = first < 0;
    select(skip ? 0 : first, false);
    host.querySelectorAll<HTMLButtonElement>('.offer').forEach((card, i) => {
      // A tap always inspects, even on the initial card. Only the named action commits.
      card.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse' && selected !== i) {
          // A keyboard ring on another card would suggest two different choices.
          if (document.activeElement instanceof HTMLElement && document.activeElement.matches('.offer')) {
            document.activeElement.blur();
          }
          sound.playTargetTick();
          select(i);
        }
      });
      card.addEventListener('focus', () => { if (selected !== i) select(i); });
      card.addEventListener('click', () => {
        if (offers[i].unavailable) {
          sound.playDeny();
          card.classList.remove('deny');
          void card.offsetWidth;
          card.classList.add('deny');
          if (selected !== i) select(i);
          return;
        }
        if (selected !== i) {
          sound.playCardSelect();
          select(i);
        } else {
          // Clicking the already-selected card quietly draws the eye to the named commit button.
          const confirm = host.querySelector<HTMLButtonElement>('#s-confirm');
          if (confirm && !confirm.disabled) {
            sound.playTargetTick();
            confirm.classList.remove('nudge');
            void confirm.offsetWidth;
            confirm.classList.add('nudge');
          }
        }
      });
    });
  }

  window.addEventListener('keydown', (e) => {
    if (engine.screen !== 'shrine' && engine.screen !== 'reward') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.toLowerCase() === 't') {
      const flame = host.querySelector<HTMLButtonElement>('.shrine-flame')!;
      if (!e.repeat) {
        if (document.activeElement === flame) flame.blur();
        else flame.focus();
      }
      return;
    }
    if (e.key === 'Escape' && e.target instanceof HTMLElement) e.target.blur();
    if (e.key === 'Enter' || e.key === ' ') {
      // The same key must never continue through the outcome or cast in the next battle.
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat || (e.target instanceof Element && e.target.closest('.shrine-party'))) return;
      host.querySelector<HTMLButtonElement>('.shrine-cap .btn')?.click();
      return;
    }
    if (event.resultText(engine)) return;
    const key = e.key.toLowerCase();
    const step = key === 'arrowright' || key === 'd' ? 1 : key === 'arrowleft' || key === 'a' ? -1 : 0;
    if (step) {
      e.preventDefault();
      const next = (selected + step + offers.length) % offers.length;
      sound.playCardSelect();
      select(next);
      host.querySelector<HTMLButtonElement>('.offer.sel')!.focus({ preventScroll: true });
    }
  });

  return {
    signature: () => `event:${engine.screen}:${engine.currentNodeIndex}:${definitionFor(engine).resultText(engine) ?? ''}`,
    enter() {
      event = definitionFor(engine);
      if (!event.resultText(engine)) {
        // Preserve the won battlefield and the original offers as the next battle loads.
        scene = event.backdrop ?? battleBackdrop();
        offers = event.offers(engine);
      }
      render();
    }
  };
}
