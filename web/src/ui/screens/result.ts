// Victory / Defeat screen: the word, and the path showing how far the party came.
import { sound } from '../../audio';
import type { CombatEngine } from '../../engine';
import { pathMarks } from './event';

export function renderResult(engine: CombatEngine, host: HTMLElement) {
  const win = engine.screen === 'victory';
  host.innerHTML = `<div class="screen result">
    <div class="key" style="background-image:url(${win ? 'assets/bg/ult_bodyguard.webp' : 'assets/bg/bg_nave_stage.webp'})"></div>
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
