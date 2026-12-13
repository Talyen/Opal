// Victory / Defeat screen.
import { sound } from '../../audio';
import type { CombatEngine } from '../../engine';

export function renderResult(engine: CombatEngine, host: HTMLElement) {
  const win = engine.screen === 'victory';
  const s = engine.stats;
  host.innerHTML = `<div class="screen result">
    <div class="key" style="background-image:url(${win ? 'assets/bg/ult_bodyguard.webp' : 'assets/bg/bg_nave_stage.webp'})"></div>
    <div class="result-center z">
      <b>${win ? 'Victory' : 'Defeat'}</b>
      <div class="stats">${s.totalRounds} rounds, ${s.totalDamageDealt} damage dealt</div>
      <button type="button" class="btn" id="r-go">Descend Again</button>
    </div>
  </div>`;
  host.querySelector('#r-go')!.addEventListener('click', () => {
    sound.playCardSelect();
    engine.startNewRun();
  });
}
