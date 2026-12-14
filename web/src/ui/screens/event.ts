// Between-battle event screen: a backdrop, the party strip, and a few offers to choose
// from with a spotlight on the hovered one. The Shrine is the only event so far; its
// offers are defined below so new events can reuse the same screen.
import { sound } from '../../audio';
import { type CombatEngine, getEffectiveSanityTier, TORCH_FAILING, TORCH_GUTTERING } from '../../engine';
import { iconSvg, type IconName } from '../../icons';
import { ICON_LG, ICON_MD, pct } from '../dom';
import { PALETTE } from '../../palette';
import { KEYWORDS } from '../../keywords';

type ShrineChoice = 'brazier' | 'rations' | 'reliquary';

interface EventOffer<Id extends string> {
  id: Id;
  icon: IconName;
  title: string;
  cta: string;
  /** Spotlight centre over the backdrop art. */
  hx: string;
  hy: string;
  detail: string;
}

interface EventDefinition<Id extends string> {
  backdrop: string;
  resultHeading: string;
  continueLabel: string;
  offers: (engine: CombatEngine) => EventOffer<Id>[];
  choose: (engine: CombatEngine, id: Id) => void;
  resultText: (engine: CombatEngine) => string | null;
  finish: (engine: CombatEngine) => void;
}

const SHRINE: EventDefinition<ShrineChoice> = {
  backdrop: 'assets/bg/bg_shrine.webp',
  resultHeading: 'Oath Sealed',
  continueLabel: 'Ascend',
  offers: (engine) => {
    const fallenHero = engine.heroes.some((h) => h.currentHP <= 0);
    return [
      { id: 'brazier', icon: 'campfire', title: 'Kindle the Brazier', cta: 'Kindle', hx: '17%', hy: '58%', detail: 'Restores the flame and steadies every hero.' },
      {
        id: 'rations',
        icon: 'bowlFood',
        title: 'Share Rations',
        cta: fallenHero ? 'Revive' : 'Rest',
        hx: '44%',
        hy: '55%',
        detail: fallenHero ? 'Raises the fallen and mends the living.' : 'Mends every hero’s wounds.'
      },
      { id: 'reliquary', icon: 'crown', title: 'Shatter the Reliquary', cta: 'Claim', hx: '75%', hy: '46%', detail: 'Claim the Crown of Gilded Thorns. Every hero loses Sanity.' }
    ];
  },
  choose: (engine, id) => engine.chooseShrine(id),
  resultText: (engine) => engine.shrineResultText,
  finish: (engine) => engine.continueFromShrine()
};

/** Visual-only party strip: portraits, health and the Torchlight flame. */
function partyStrip(engine: CombatEngine): string {
  const torchColor = engine.torchlight < TORCH_FAILING ? PALETTE.torchFailHi : engine.torchlight < TORCH_GUTTERING ? PALETTE.torchLowHi : KEYWORDS.torchlight.color;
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
    <div class="shrine-flame" title="Torchlight">${iconSvg('flame', { size: ICON_MD, color: torchColor })}</div>
  </div>`;
}

export function createEventScreen(engine: CombatEngine, host: HTMLElement) {
  const event = SHRINE;
  let pick: ShrineChoice = 'brazier';

  function render() {
    const result = event.resultText(engine);
    if (result) {
      host.innerHTML = `<div class="screen shrine">
        <div class="key" style="background-image:url(${event.backdrop})"></div>
        <div class="dark" style="--hx:50%;--hy:50%"></div>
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
    const byId = (id: ShrineChoice) => offers.find((x) => x.id === id)!;
    const o = byId(pick);
    host.innerHTML = `<div class="screen shrine">
      <div class="key" style="background-image:url(${event.backdrop})"></div>
      <div class="dark" style="--hx:${o.hx};--hy:${o.hy}"></div>
      ${partyStrip(engine)}
      <div class="shrine-dock obj z">
        <div class="shrine-cap"><h2>${o.title}</h2><p>${o.detail}</p></div>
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
    const capP = host.querySelector<HTMLElement>('.shrine-cap p')!;
    const spotlight = (x: EventOffer<ShrineChoice>) => {
      darkEl.style.setProperty('--hx', x.hx);
      darkEl.style.setProperty('--hy', x.hy);
      capH.textContent = x.title;
      capP.textContent = x.detail;
    };
    host.querySelector('#s-confirm')!.addEventListener('click', () => {
      sound.playCardSelect();
      event.choose(engine, pick);
    });
    for (const btn of host.querySelectorAll<HTMLElement>('.offer')) {
      const id = btn.dataset.id as ShrineChoice;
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

  return {
    /** Signature of what is shown, so the screen only re-renders when it changes. */
    signature: () => `event:${event.resultText(engine) ?? ''}`,
    /** Fresh entry into the event: preselect the first offer. */
    enter() {
      pick = 'brazier';
      render();
    }
  };
}
