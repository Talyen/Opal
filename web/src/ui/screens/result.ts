// Victory / Defeat screen: the word, and the path showing how far the party came.
import { sound } from '../../audio';
import type { CombatEngine } from '../../engine';
import { pathMarks } from './event';

/** Defeat falls on the landscape of the battle that was lost; Victory has its own art. */
export function renderResult(engine: CombatEngine, host: HTMLElement, battleBackdrop: string) {
  const win = engine.screen === 'victory';
  host.innerHTML = `<div class="screen result">
    <div class="key" style="background-image:url(${win ? 'assets/bg/ult_bodyguard.webp' : battleBackdrop})"></div>
    <div class="result-center z">
      <b>${win ? 'Victory' : 'Defeat'}</b>
      <div class="result-path">${pathMarks(engine, win ? 'won' : 'fell')}</div>
      <button type="button" class="btn" id="r-go">Descend Again</button>
    </div>
  </div>`;
  host.querySelector('#r-go')!.addEventListener('click', () => {
    sound.playCardSelect();
    engine.startNewRun();
  });
}
