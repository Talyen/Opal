// Keyboard controls: 1-3 select (again to confirm), arrows / A D / Tab and Shift+Tab cycle targets,
// Enter or Space confirm, Esc closes a modal or opens the Battle Menu, M toggles sound.
import { sound } from '../audio';
import type { CombatEngine } from '../engine';
import type { AbilityKind } from '../types';
import type { BattleHud } from './battleHud';
import type { Modals } from './modals';

const KEY_KINDS: Record<string, AbilityKind> = { '1': 'basic', '2': 'skill', '3': 'ultimate' };

export function bindKeyboard(engine: CombatEngine, hud: BattleHud, modals: Modals) {
  window.addEventListener('keydown', (e) => {
    // Leave browser and system shortcuts (Cmd+1, Ctrl+P, Alt+Tab…) alone.
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.repeat && ['Enter', ' ', 'Escape', '1', '2', '3'].includes(e.key)) {
      e.preventDefault();
      return;
    }
    if (e.key === 'm' || e.key === 'M') {
      if (!e.repeat) modals.toggleSound();
      return;
    }
    if (e.key === 'Escape') {
      if (e.target instanceof HTMLElement && e.target.closest('.torch-wrap, .status-icon')) {
        e.target.blur();
        return;
      }
      if (modals.profileOpen) { sound.playModalClose(); modals.closeProfile(); return; }
      if (modals.menuOpen) { sound.playModalClose(); modals.closeMenu(); return; }
      hud.hideTip();
      if (engine.screen === 'battle') { sound.playModal(); modals.openMenu(); }
      return;
    }
    if (engine.screen !== 'battle') return;
    if (modals.profileOpen && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      sound.playTargetTick();
      modals.cycleProfile(e.key === 'ArrowRight' ? 1 : -1);
      return;
    }
    if (modals.anyOpen) return;
    if (!engine.isPlayerTurn) return;

    if (e.key.toLowerCase() === 'p' && engine.activeHero) {
      if (!e.repeat) {
        hud.hideTip();
        sound.playModal();
        modals.openProfile(engine.activeHero.id);
      }
      return;
    }
    if (e.key.toLowerCase() === 't') {
      if (!e.repeat) hud.inspectLight();
      return;
    }
    if (e.target instanceof HTMLElement && e.target.closest('.torch-wrap, .status-icon')) {
      e.target.blur();
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        return;
      }
    }
    const kind = KEY_KINDS[e.key];
    if (kind) {
      hud.pressKey(kind);
    } else if (e.key === 'd' || e.key === 'D' || (e.key === 'Tab' && !e.shiftKey) || e.key === 'ArrowRight') {
      e.preventDefault();
      // Choosing whom moves the eye to the stage: the ability's tooltip steps aside.
      hud.hideTip();
      const prev = engine.selectedTargetId;
      engine.cycleTarget(1);
      if (engine.selectedTargetId !== prev) sound.playTargetTick();
    } else if (e.key === 'a' || e.key === 'A' || (e.key === 'Tab' && e.shiftKey) || e.key === 'ArrowLeft') {
      e.preventDefault();
      hud.hideTip();
      const prev = engine.selectedTargetId;
      engine.cycleTarget(-1);
      if (engine.selectedTargetId !== prev) sound.playTargetTick();
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      sound.unlock();
      if (engine.selectedAbility) {
        sound.playConfirm();
        hud.pulseSelected();
      }
      void engine.confirmSelectedAbility();
    }
  });
}
