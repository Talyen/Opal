// Between-stop event screen: a backdrop, the party strip with the path, and a few offers
// to choose from with a spotlight on the hovered one. The Shrine and the spoils after a
// battle share it; each defines its offers below. Arrows move between offers and Enter
// takes the raised one, or continues once it is taken.
import { sound } from '../../audio';
import { type CombatEngine, getEffectiveSanityTier, RUN_PATH, TORCH_FAILING, TORCH_GUTTERING, TORCH_MAX } from '../../engine';
import { iconSvg, type IconName } from '../../icons';
import { formatLines, ICON_LG, ICON_MD, pct } from '../dom';
import { rewardById } from '../../rewards';
import type { RewardId } from '../../types';

interface EventOffer {
  id: string;
  icon: IconName;
  title: string;
  cta: string;
  /** Spotlight centre over the backdrop art. */
  hx: string;
  hy: string;
  /** What the offer does, in keyword wording: one short sentence per line. */
  detail: string;
}

interface EventDefinition {
  /** Backdrop art; null keeps the landscape of the battle just won. */
  backdrop: string | null;
  resultHeading: string;
  continueLabel: string;
  offers: (engine: CombatEngine) => EventOffer[];
  choose: (engine: CombatEngine, id: string) => void;
  resultText: (engine: CombatEngine) => string | null;
  finish: (engine: CombatEngine) => void;
}

const SHRINE: EventDefinition = {
  backdrop: 'assets/bg/bg_shrine.webp',
  resultHeading: 'Oath Sealed',
  continueLabel: 'Ascend',
  offers: (engine) => {
    const fallenHero = engine.heroes.some((h) => h.currentHP <= 0);
    return [
      {
        id: 'brazier', icon: 'campfire', title: 'Kindle the Brazier', cta: 'Kindle', hx: '17%', hy: '58%',
        detail: 'Gain 4 Torchlight.\nEvery hero restores 3 Sanity and 3 Health.'
      },
      {
        id: 'rations',
        icon: 'bowlFood',
        title: 'Share Rations',
        cta: fallenHero ? 'Revive' : 'Rest',
        hx: '44%',
        hy: '55%',
        detail: fallenHero
          ? 'The fallen rise with half their Health.\nEvery other hero restores 40% of their Health.'
          : 'Every hero restores 40% of their Health.'
      },
      {
        id: 'reliquary', icon: 'crown', title: 'Shatter the Reliquary', cta: 'Claim', hx: '75%', hy: '46%',
        detail: 'Every hero starts each battle with 1 Forge.\nUltimates are ready a turn sooner.\nEvery hero loses 2 Sanity.'
      }
    ];
  },
  choose: (engine, id) => engine.chooseShrine(id as 'brazier' | 'rations' | 'reliquary'),
  resultText: (engine) => engine.shrineResultText,
  finish: (engine) => engine.continueFromShrine()
};

const SPOT_X = ['26%', '50%', '74%'];
const REWARD_ICONS: Record<RewardId, IconName> = {
  oracle: 'eye',
  whetstone: 'hammer',
  bulwark: 'shield',
  salts: 'brain',
  dressing: 'sparkles',
  oil: 'flame'
};

const SPOILS: EventDefinition = {
  backdrop: null,
  resultHeading: 'Spoils Taken',
  continueLabel: 'Press On',
  offers: (engine) =>
    engine.rewardOffers.map((id, i) => {
      const r = rewardById(id);
      return { id, icon: REWARD_ICONS[id], title: r.title, cta: 'Take', hx: SPOT_X[i] ?? '50%', hy: '52%', detail: r.detail };
    }),
  choose: (engine, id) => engine.chooseReward(id as Parameters<CombatEngine['chooseReward']>[0]),
  resultText: (engine) => engine.rewardResultText,
  finish: (engine) => engine.continueFromReward()
};

const definitionFor = (engine: CombatEngine) => (engine.screen === 'reward' ? SPOILS : SHRINE);

/**
 * One mark per stop: passed stops filled, the current one ringed, the boss larger.
 * At the end of a run the current stop is where the party fell, or every stop is passed.
 */
export function pathMarks(engine: CombatEngine, end?: 'fell' | 'won'): string {
  const at = end === 'won' ? RUN_PATH.length + 1 : engine.currentNodeIndex;
  const label = end === 'won' ? `All ${RUN_PATH.length} stops` : `Stop ${engine.currentNodeIndex} of ${RUN_PATH.length}`;
  return `<div class="path-marks" role="img" aria-label="${label}">${RUN_PATH.map(
    (stop, i) => {
      const n = i + 1;
      const state = n < at ? 'done' : n === at ? (end === 'fell' ? 'fell' : 'here') : '';
      return `<i class="${state} ${stop.kind}"></i>`;
    }
  ).join('')}</div>`;
}

/** Visual-only party strip: portraits, health and the same living Torchlight flame as in battle. */
function partyStrip(engine: CombatEngine): string {
  const t = engine.torchlight;
  const light = t < TORCH_FAILING ? 'fail' : t < TORCH_GUTTERING ? 'low' : '';
  return `<div class="shrine-party obj z">
    ${engine.heroes
      .map((h) => {
        const dead = h.currentHP <= 0;
        const tier = getEffectiveSanityTier(h);
        return `<div class="shrine-hero ${dead ? 'fallen' : tier}">
          <img src="${h.portraitPath}" alt="${h.name}"/>
          <div class="bar"><i style="width:${pct(h)}%"></i></div>
        </div>`;
      })
      .join('')}
    <div class="shrine-flame ${light}" style="--t:${(t / TORCH_MAX).toFixed(2)}" title="Torchlight ${t}"><span class="flame-ic">${iconSvg('flame', { size: ICON_MD })}</span></div>
    ${pathMarks(engine)}
  </div>`;
}

export function createEventScreen(engine: CombatEngine, host: HTMLElement, battleBackdrop: () => string) {
  let event = SHRINE;
  let pick = '';
  // Taken on entry: the stage starts loading the next landscape while the spoils are open.
  let scene = '';
  const backdrop = () => event.backdrop ?? scene;

  function render() {
    const result = event.resultText(engine);
    if (result) {
      // The chosen offering stays lit after it is taken.
      const chosen = event.offers(engine).find((x) => x.id === pick);
      host.innerHTML = `<div class="screen shrine">
        <div class="key" style="background-image:url(${backdrop()})"></div>
        <div class="dark" style="--hx:${chosen?.hx ?? '50%'};--hy:${chosen?.hy ?? '50%'}"></div>
        ${partyStrip(engine)}
        <div class="shrine-dock obj z">
          <div class="shrine-cap"><h2>${event.resultHeading}</h2><p>${result}</p></div>
          <button type="button" class="btn" id="s-go">${event.continueLabel}</button>
        </div>
      </div>`;
      host.querySelector('#s-go')!.addEventListener('click', () => {
        sound.playCardSelect();
        event.finish(engine);
      });
      return;
    }

    const offers = event.offers(engine);
    const byId = (id: string) => offers.find((x) => x.id === id) ?? offers[0];
    const o = byId(pick);
    host.innerHTML = `<div class="screen shrine">
      <div class="key" style="background-image:url(${backdrop()})"></div>
      <div class="dark" style="--hx:${o.hx};--hy:${o.hy}"></div>
      ${partyStrip(engine)}
      <div class="shrine-dock obj z">
        <div class="shrine-cap"><h2>${o.title}</h2><div class="detail">${formatLines(o.detail)}</div></div>
        <div class="shrine-emblems">
          ${offers
            .map(
              (x) => `<button type="button" class="offer ${x.id === pick ? 'sel' : ''}" data-id="${x.id}" aria-label="${x.title}">
                ${iconSvg(x.icon, { size: ICON_LG })}
              </button>`
            )
            .join('')}
        </div>
        <button type="button" class="btn" id="s-confirm">${o.cta}</button>
      </div>
    </div>`;

    const darkEl = host.querySelector<HTMLElement>('.dark')!;
    const capH = host.querySelector<HTMLElement>('.shrine-cap h2')!;
    const capP = host.querySelector<HTMLElement>('.shrine-cap .detail')!;
    const spotlight = (x: EventOffer) => {
      darkEl.style.setProperty('--hx', x.hx);
      darkEl.style.setProperty('--hy', x.hy);
      capH.textContent = x.title;
      capP.innerHTML = formatLines(x.detail);
    };
    host.querySelector('#s-confirm')!.addEventListener('click', () => {
      sound.playCardSelect();
      event.choose(engine, pick);
    });
    for (const btn of host.querySelectorAll<HTMLElement>('.offer')) {
      const id = btn.dataset.id!;
      btn.addEventListener('pointerenter', () => spotlight(byId(id)));
      btn.addEventListener('pointerleave', () => spotlight(byId(pick)));
      btn.addEventListener('click', () => {
        sound.playCardSelect();
        if (pick === id) event.choose(engine, id);
        else {
          pick = id;
          render();
        }
      });
    }
  }

  const atEvent = () => (engine.screen === 'shrine' || engine.screen === 'reward') && host.querySelector('.screen.shrine');
  window.addEventListener('keydown', (e) => {
    if (!atEvent()) return;
    if (event.resultText(engine)) {
      if (e.key === 'Enter' || e.key === ' ') {
        // Stop here so the battle that starts cannot read the same key as a cast.
        e.preventDefault();
        e.stopImmediatePropagation();
        sound.playCardSelect();
        event.finish(engine);
      }
      return;
    }
    const ids = event.offers(engine).map((x) => x.id);
    const step = e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D' ? 1 : e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' ? -1 : 0;
    if (step) {
      e.preventDefault();
      pick = ids[(ids.indexOf(pick) + step + ids.length) % ids.length];
      sound.playCardSelect();
      render();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      sound.playCardSelect();
      event.choose(engine, pick);
    }
  });

  return {
    /** Signature of what is shown, so the screen only re-renders when it changes. */
    signature: () => `event:${engine.screen}:${engine.currentNodeIndex}:${definitionFor(engine).resultText(engine) ?? ''}`,
    /** Fresh entry into the event: preselect the first offer. */
    enter() {
      event = definitionFor(engine);
      scene = battleBackdrop();
      pick = event.offers(engine)[0]?.id ?? '';
      render();
    }
  };
}
