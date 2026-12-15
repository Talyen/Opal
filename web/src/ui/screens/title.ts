// Title screen: pure art + title + Begin.
import { sound } from '../../audio';
import type { CombatEngine } from '../../engine';

const TITLE_KEYS = ['assets/bg/ult_crimson.webp', 'assets/bg/ult_duelist.webp', 'assets/bg/ult_bodyguard.webp'];

export function createTitleScreen(engine: CombatEngine, host: HTMLElement) {
  let keyIdx = 0;
  let keyTimer = 0;

  function render() {
    host.innerHTML = `<div class="screen title">
      <div class="key"></div>
      <div class="veil"></div>
      <div class="title-lockup z">
        <h1>Opalescent</h1>
        <div class="actions"><button type="button" class="btn" id="t-go">Begin</button></div>
      </div>
    </div>`;
    const k = host.querySelector<HTMLElement>('.key')!;
    const draw = () => {
      k.style.backgroundImage = `url(${TITLE_KEYS[keyIdx]})`;
    };
    draw();
    clearInterval(keyTimer);
    keyTimer = window.setInterval(() => {
      keyIdx = (keyIdx + 1) % TITLE_KEYS.length;
      draw();
    }, 5200);
    host.querySelector('#t-go')!.addEventListener('click', () => {
      sound.unlock();
      sound.playCardSelect();
      engine.startNewRun();
    });
  }

  return { render, stop: () => clearInterval(keyTimer) };
}
