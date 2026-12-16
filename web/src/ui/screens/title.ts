// Title screen: pure art + title + Begin.
import { enterLandscape } from '../orientation';
import { sound } from '../../audio';
import type { CombatEngine } from '../../engine';

const TITLE_KEYS = ['assets/bg/ult_crimson.webp', 'assets/bg/ult_duelist.webp', 'assets/bg/ult_bodyguard.webp'];

export function createTitleScreen(engine: CombatEngine, host: HTMLElement) {
  let keyIdx = 0;
  let keyTimer = 0;

  function render() {
    host.innerHTML = `<div class="screen title">
      <div class="key a on"></div>
      <div class="key b"></div>
      <div class="veil"></div>
      <div class="title-lockup z">
        <h1>Opalescent</h1>
        <div class="actions"><button type="button" class="btn" id="t-go">Begin</button></div>
      </div>
    </div>`;
    const layers = [
      host.querySelector<HTMLElement>('.key.a')!,
      host.querySelector<HTMLElement>('.key.b')!
    ];
    let activeLayer = 0;
    layers[0].style.backgroundImage = `url(${TITLE_KEYS[keyIdx]})`;
    clearInterval(keyTimer);
    keyTimer = window.setInterval(() => {
      keyIdx = (keyIdx + 1) % TITLE_KEYS.length;
      const nextLayer = 1 - activeLayer;
      layers[nextLayer].style.backgroundImage = `url(${TITLE_KEYS[keyIdx]})`;
      layers[nextLayer].classList.add('on');
      layers[activeLayer].classList.remove('on');
      activeLayer = nextLayer;
    }, 5200);
    host.querySelector('#t-go')!.addEventListener('click', () => {
      enterLandscape();
      sound.unlock();
      sound.playConfirm();
      engine.startNewRun();
    });
  }

  return { render, stop: () => clearInterval(keyTimer) };
}
