import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Haptics from 'expo-haptics';

// 3-2-1 countdown beeper for interval transitions. Audio + haptic; audio is
// best-effort (never throws if it fails). Call initBeeper() when a session
// screen mounts, disposeBeeper() on unmount.

let tick = null;
let endTone = null;
let ready = false;

export function initBeeper() {
  if (ready) return;
  try {
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    tick = createAudioPlayer(require('../../assets/beep.wav'));
    endTone = createAudioPlayer(require('../../assets/beep-end.wav'));
    ready = true;
  } catch (e) {
    ready = false; // audio is optional; haptics still fire
  }
}

function replay(player) {
  if (!player) return;
  try {
    player.seekTo(0);
    player.play();
  } catch (e) {
    /* ignore */
  }
}

// One of the last-3-seconds ticks.
export function beepTick() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  replay(tick);
}

// Interval finished — distinct, stronger cue.
export function beepEnd() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
  replay(endTone);
}

export function disposeBeeper() {
  try {
    tick?.remove();
    endTone?.remove();
  } catch (e) {
    /* ignore */
  }
  tick = null;
  endTone = null;
  ready = false;
}
