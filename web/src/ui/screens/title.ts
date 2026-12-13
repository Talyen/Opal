// Title screen: pure art + title + Begin.
import { sound } from '../../audio';
import type { CombatEngine } from '../../engine';
import { iconSvg } from '../../icons';
import { ICON_MD } from '../dom';

const TITLE_KEYS = ['assets/bg/ult_crimson.webp', 'assets/bg/ult_duelist.webp', 'assets/bg/ult_bodyguard.webp'];

export function createTitleScreen(engine: CombatEngine, host: HTMLElement, onSoundToggled: () => void) {
  let keyIdx = 0;
  let keyTimer = 0;

  function render() {
    host.innerHTML = `<div class="screen title">
      <div class="key"></div>
      <div class="veil"></div>
      <div class="util obj z"><button type="button" class="ubtn" id="t-sound" aria-label="Toggle sound">${iconSvg(sound.muted ? 'volumeX' : 'volume2', { size: ICON_MD })}</button></div>
      <div class="title-lockup z">
        <h1>Veil<br/><em>of Embers</em></h1>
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
    const tSound = host.querySelector<HTMLButtonElement>('#t-sound')!;
    tSound.addEventListener('click', () => {
      sound.unlock();
      sound.toggleMute();
      onSoundToggled();
      tSound.innerHTML = iconSvg(sound.muted ? 'volumeX' : 'volume2', { size: ICON_MD });
    });
  }

  return { render, stop: () => clearInterval(keyTimer) };
}
