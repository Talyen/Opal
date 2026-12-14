// Victory / Defeat screen.
import { sound } from '../../audio';
import { type CombatEngine, RUN_PATH } from '../../engine';

const BATTLES = RUN_PATH.filter((s) => s.kind === 'battle' || s.kind === 'boss').length;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function renderResult(engine: CombatEngine, host: HTMLElement) {
  const win = engine.screen === 'victory';
  const s = engine.stats;
  host.innerHTML = `<div class="screen result">
    <div class="key" style="background-image:url(${win ? 'assets/bg/ult_bodyguard.webp' : 'assets/bg/bg_nave_stage.webp'})"></div>
    <div class="result-center z">
      <b>${win ? 'Victory' : 'Defeat'}</b>
      <div class="stats">
        <div>${s.battlesWon} of ${BATTLES} battles won in ${plural(s.totalRounds, 'round', 'rounds')}, ${s.totalDamageDealt} damage dealt</div>
        ${s.resolveChecks > 0 ? `<div>${plural(s.virtues, 'hero', 'heroes')} held firm, ${plural(s.afflictions, 'broke', 'broke')}</div>` : ''}
      </div>
      <button type="button" class="btn" id="r-go">Descend Again</button>
    </div>
  </div>`;
  host.querySelector('#r-go')!.addEventListener('click', () => {
    sound.playCardSelect();
    engine.startNewRun();
  });
}
