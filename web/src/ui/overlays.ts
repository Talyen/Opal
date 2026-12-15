// Cinematic overlays: Ultimate cut-in, resolve slip and boss phase banner.
import type { CombatEngine } from '../engine';
import { cap, el } from './dom';

export function createOverlays(engine: CombatEngine, layer: HTMLElement) {
  let ultShown = false;
  let slipFor: unknown = null;
  let phaseFor: unknown = null;

  return function render() {
    const ult = engine.activeUltimateBanner;
    if (ult && !ultShown) {
      ultShown = true;
      layer.querySelector('.ult')?.remove();
      layer.appendChild(
        el(
          'div',
          'ult',
          `<div class="art" style="background-image:url(${ult.artPath})"></div><div class="bt"></div><div class="bb"></div><div class="nm">${ult.abilityName}</div>`
        )
      );
    } else if (!ult && ultShown) {
      ultShown = false;
      layer.querySelector('.ult')?.remove();
    }
    const res = engine.activeResolveEvent;
    if (res !== slipFor) {
      slipFor = res;
      for (const n of layer.querySelectorAll('.slip')) n.remove();
      if (res) {
        layer.appendChild(
          el(
            'div',
            `slip panel obj z ${res.isVirtuous ? '' : 'is-bad'}`,
            `<img src="${res.portraitPath}" alt=""/><div><h3>${res.title}</h3><p>${res.subtitle}</p></div>`
          )
        );
      }
    }
    const ph = engine.activePhaseBanner;
    if (ph !== phaseFor) {
      phaseFor = ph;
      for (const n of layer.querySelectorAll('.phase-veil')) n.remove();
      if (ph) {
        // The world darkens around the words, so they read on any part of the scene.
        layer.appendChild(
          el('div', 'phase-veil', `<div class="phase z"><div class="k">${ph.bossName}</div><h2>${cap(ph.title.toLowerCase())}</h2><p>${ph.subtitle}</p></div>`)
        );
      }
    }
  };
}
