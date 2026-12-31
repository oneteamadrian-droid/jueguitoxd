import type { TelegraphTier } from '../../core/enemyVerbTypes';
import type { EnemyArchetype, HazardKind } from '../../core/types';
import { FEEL } from '../../data/feel';
import {
  jitterPitch,
  jitterVolume,
  playFilteredSfx,
  playImpactCrunch,
  playNoiseBurst,
  playTone,
  type AudioBusContext,
} from './audioUtils';

// =========================================================================
// ENVIRONMENT, INTERACTIONS, BOSS STINGERS, TELEGRAPHS, SYNERGIES & ENEMY SFX
// =========================================================================

export function playElementalReactionSfx(bus: AudioBusContext): void {
  playFilteredSfx(bus, 960, 0.22, 'sawtooth', jitterVolume(0.12), 3400, 210, 'bandpass', 3.2, true);
  playTone(bus, 1580, 0.26, 'triangle', jitterVolume(0.11), 620, true);
  playNoiseBurst(bus, 0.2, jitterVolume(0.095), 1650, 'bandpass', 1.6, true);
}

export function playExplosionSfx(bus: AudioBusContext, kind: HazardKind | 'rocket'): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterMedium);
  if (kind === 'crate') {
    playTone(bus, 185 * jitter, 0.13, 'triangle', jitterVolume(0.11), 72);
    playNoiseBurst(bus, 0.12, jitterVolume(0.095), 850 * jitter, 'bandpass', 1.5);
    return;
  }
  if (kind === 'cryo') {
    playTone(bus, 1240 * jitter, 0.24, 'sine', jitterVolume(0.12), 340, true);
    playTone(bus, 1720 * jitter, 0.2, 'triangle', jitterVolume(0.09), 760, true);
    playNoiseBurst(bus, 0.16, jitterVolume(0.07), 2600, 'highpass', 1.8, true);
  } else if (kind === 'poison') {
    playFilteredSfx(bus, 320 * jitter, 0.28, 'sawtooth', jitterVolume(0.095), 1100, 110, 'bandpass', 3.5);
    playNoiseBurst(bus, 0.26, jitterVolume(0.065), 1100, 'bandpass', 1.8);
  } else {
    playTone(bus, 130 * jitter, 0.36, 'sawtooth', jitterVolume(0.16), 32, true);
    playTone(bus, 86 * jitter, 0.4, 'sine', jitterVolume(0.16), 26, true);
    playNoiseBurst(bus, 0.28, jitterVolume(0.12), 420 * jitter, 'lowpass', 1.2, true);
  }
}

export function playGashaponSpinSfx(
  bus: AudioBusContext,
  outcome: 'jackpot' | 'consumable' | 'junk' | 'explode',
): void {
  playTone(bus, 440, 0.06, 'square', 0.065, 660);
  if (outcome === 'jackpot') {
    setTimeout(() => playTone(bus, 587.33, 0.13, 'triangle', 0.11, undefined, true), 70);
    setTimeout(() => playTone(bus, 880, 0.17, 'triangle', 0.12, undefined, true), 150);
    setTimeout(() => playTone(bus, 1174.66, 0.32, 'sine', 0.13, undefined, true), 240);
  } else if (outcome === 'consumable') {
    setTimeout(() => playTone(bus, 620, 0.14, 'sine', 0.1, 920, true), 80);
  } else if (outcome === 'junk') {
    setTimeout(() => playTone(bus, 230, 0.2, 'sawtooth', 0.075, 118), 80);
  } else {
    playExplosionSfx(bus, 'explosive');
  }
}

export function playRerollSfx(bus: AudioBusContext): void {
  playTone(bus, 520, 0.07, 'triangle', 0.075, 780);
  setTimeout(() => playTone(bus, 680, 0.09, 'triangle', 0.068, 980, true), 55);
}

export function playBossIntroStingerSfx(bus: AudioBusContext): void {
  playFilteredSfx(bus, 92, 0.85, 'sawtooth', 0.19, 860, 36, 'lowpass', 2.2, true);
  playTone(bus, 138.59, 0.72, 'triangle', 0.13, 46, true);
  playNoiseBurst(bus, 0.32, 0.1, 360, 'lowpass', 1.0, true);
  setTimeout(() => playFilteredSfx(bus, 185, 0.55, 'sawtooth', 0.12, 1300, 92, 'lowpass', 2.0, true), 190);
}

export function playBossPhaseChangeSfx(bus: AudioBusContext): void {
  playTone(bus, 110, 0.65, 'sawtooth', 0.18, 44, true);
  playTone(bus, 220, 0.55, 'square', 0.11, 330, true);
  playNoiseBurst(bus, 0.35, 0.12, 900, 'bandpass', 1.2, true);
}

export function playShieldBreakSfx(bus: AudioBusContext): void {
  playTone(bus, 1040, 0.13, 'triangle', jitterVolume(0.11), 360, true);
  playTone(bus, 1580, 0.18, 'sine', jitterVolume(0.09), 540, true);
  playNoiseBurst(bus, 0.1, jitterVolume(0.06), 3600, 'highpass', 2.0);
  playImpactCrunch(bus, FEEL.audio.confirmCrunchGain, 2400);
}

export function playFeintSfx(bus: AudioBusContext, archetype: EnemyArchetype = 'feinter'): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterWide);
  if (archetype === 'zigzag') {
    // High-voltage electric zip on every zig-zag cut
    playFilteredSfx(bus, 760 * jitter, 0.075, 'sawtooth', jitterVolume(0.055), 3200, 1480 * jitter, 'bandpass', 4.0);
    playNoiseBurst(bus, 0.035, jitterVolume(0.028), 4200, 'highpass', 1.8);
    return;
  }
  // Feinter: agile blade/stalker double chirp
  playTone(bus, 290 * jitter, 0.065, 'triangle', jitterVolume(0.048), 590 * jitter);
}

export function playTelegraphSfx(bus: AudioBusContext, archetype: EnemyArchetype = 'feinter', isHeavy = false): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterTight);
  if (isHeavy) {
    // Distinctive crimson-gold 2-HP heavy threat chime + sub-brass warning swell
    playFilteredSfx(bus, 128 * jitter, 0.42, 'sawtooth', jitterVolume(0.115), 1180, 74, 'lowpass', 2.6, true);
    playTone(bus, 740 * jitter, 0.22, 'triangle', jitterVolume(0.08), 1110 * jitter, true);
    playTone(bus, 1480 * jitter, 0.16, 'sine', jitterVolume(0.055), 1110 * jitter, true);
    return;
  }
  if (archetype === 'sniper') {
    // Rising optical laser lock-on tone
    playTone(bus, 540 * jitter, 0.24, 'sine', jitterVolume(0.055), 1420 * jitter, true);
    playTone(bus, 1080 * jitter, 0.18, 'triangle', jitterVolume(0.03), 1880 * jitter);
  } else if (archetype === 'blinker') {
    // Eerie phase-warp inhale shimmer
    playFilteredSfx(bus, 240 * jitter, 0.26, 'sine', jitterVolume(0.06), 2200, 960 * jitter, 'bandpass', 5.0, true);
    playNoiseBurst(bus, 0.16, jitterVolume(0.032), 3400, 'bandpass', 3.5);
  } else if (archetype === 'bulwark') {
    // Heavy hydraulic piston charge + low war horn
    playFilteredSfx(bus, 145 * jitter, 0.28, 'sawtooth', jitterVolume(0.085), 680, 95, 'lowpass', 2.4);
    playNoiseBurst(bus, 0.14, jitterVolume(0.045), 720, 'bandpass', 2.0);
  } else if (archetype === 'mortar') {
    // Hollow artillery breach load thump
    playTone(bus, 195 * jitter, 0.16, 'triangle', jitterVolume(0.07), 115);
    playTone(bus, 340 * jitter, 0.14, 'sine', jitterVolume(0.045), 510);
  } else if (archetype === 'censor') {
    // Swinging bronze censer chime + ash crackle
    playTone(bus, 410 * jitter, 0.22, 'triangle', jitterVolume(0.06), 310 * jitter, true);
    playNoiseBurst(bus, 0.14, jitterVolume(0.036), 1900, 'bandpass', 2.6);
  } else if (archetype === 'lancer' || archetype === 'harrier') {
    // Pneumatic lance / interceptor lock-on hiss
    playFilteredSfx(bus, 620 * jitter, 0.18, 'sawtooth', jitterVolume(0.065), 2600, 1180 * jitter, 'bandpass', 3.4);
  } else if (archetype === 'aegis_warden') {
    // Heavy phalanx shield lock + seismic charge
    playFilteredSfx(bus, 155 * jitter, 0.28, 'sawtooth', jitterVolume(0.085), 720, 102, 'lowpass', 2.4);
  } else if (archetype === 'rift_weaver') {
    // Hollow void rift resonance hum
    playTone(bus, 310 * jitter, 0.26, 'sine', jitterVolume(0.065), 620 * jitter, true);
  } else if (archetype === 'boss') {
    // Ominous low brass boss warning
    playFilteredSfx(bus, 110 * jitter, 0.36, 'sawtooth', jitterVolume(0.11), 980, 146, 'lowpass', 2.4, true);
    playTone(bus, 164.81 * jitter, 0.32, 'triangle', jitterVolume(0.075), 220, true);
  } else {
    // Feinter quick sharp hiss-windup
    playFilteredSfx(bus, 360 * jitter, 0.15, 'sawtooth', jitterVolume(0.05), 1600, 740 * jitter, 'bandpass', 3.0);
  }
}

export function playEnemyAttackSfx(bus: AudioBusContext, archetype: EnemyArchetype, variant?: string): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterMedium);
  if (archetype === 'sniper') {
    // Piercing enemy rail crack
    playFilteredSfx(bus, 1420 * jitter, 0.11, 'sawtooth', jitterVolume(0.085), 3400, 260, 'bandpass', 2.8, true);
    playNoiseBurst(bus, 0.05, jitterVolume(0.055), 2400, 'highpass', 1.4);
  } else if (archetype === 'blinker') {
    // Phase blink warp pop + crystalline scatter
    playTone(bus, 880 * jitter, 0.12, 'sine', jitterVolume(0.08), 220, true);
    playTone(bus, 1320 * jitter, 0.09, 'triangle', jitterVolume(0.055), 1860, true);
    playNoiseBurst(bus, 0.06, jitterVolume(0.045), 3800, 'bandpass', 2.5);
  } else if (archetype === 'bulwark') {
    if (variant === 'wall_slam') {
      playTone(bus, 95 * jitter, 0.24, 'sine', jitterVolume(0.14), 34);
      playNoiseBurst(bus, 0.16, jitterVolume(0.09), 480, 'lowpass', 1.2);
    } else {
      // Armored rush burst
      playFilteredSfx(bus, 135 * jitter, 0.2, 'sawtooth', jitterVolume(0.095), 760, 56);
      playNoiseBurst(bus, 0.12, jitterVolume(0.06), 620, 'bandpass', 1.4);
    }
  } else if (archetype === 'censor') {
    // Hollow bronze swing & fiery ember swoosh
    playTone(bus, 285 * jitter, 0.18, 'triangle', jitterVolume(0.085), 140);
    playNoiseBurst(bus, 0.14, jitterVolume(0.06), 1100, 'bandpass', 1.6);
  } else if (archetype === 'lancer') {
    // Pneumatic lance thrust crack
    playFilteredSfx(bus, 980 * jitter, 0.12, 'sawtooth', jitterVolume(0.085), 2900, 210, 'bandpass', 2.4);
    playNoiseBurst(bus, 0.07, jitterVolume(0.055), 2100, 'highpass', 1.5);
  } else if (archetype === 'mortar') {
    // Artillery lob thump + whistling arc
    playTone(bus, 160 * jitter, 0.15, 'sine', jitterVolume(0.09), 64);
    playTone(bus, 720 * jitter, 0.28, 'sine', jitterVolume(0.042), 340, true);
  } else if (archetype === 'zigzag') {
    // Electric dart burst
    playFilteredSfx(bus, 940 * jitter, 0.08, 'square', jitterVolume(0.065), 2900, 380, 'bandpass', 3.4);
  } else if (archetype === 'boss') {
    if (variant === 'slam') {
      playTone(bus, 82 * jitter, 0.34, 'sine', jitterVolume(0.17), 28, true);
      playNoiseBurst(bus, 0.24, jitterVolume(0.11), 380, 'lowpass', 1.0, true);
    } else if (variant === 'volley') {
      playFilteredSfx(bus, 540 * jitter, 0.18, 'sawtooth', jitterVolume(0.11), 2200, 180, 'lowpass', 2.2, true);
      playNoiseBurst(bus, 0.11, jitterVolume(0.07), 1600, 'bandpass', 1.5);
    } else {
      playFilteredSfx(bus, 320 * jitter, 0.22, 'sawtooth', jitterVolume(0.12), 1800, 110, 'lowpass', 2.0, true);
      playTone(bus, 145 * jitter, 0.2, 'triangle', jitterVolume(0.1), 68);
    }
  } else {
    // Feinter dart shot
    playFilteredSfx(bus, 490 * jitter, 0.08, 'triangle', jitterVolume(0.065), 1900, 210);
    playNoiseBurst(bus, 0.03, jitterVolume(0.03), 2600, 'highpass', 1.4);
  }
}

export function playKillSfx(
  bus: AudioBusContext,
  isBoss = false,
  archetype: EnemyArchetype = 'feinter',
  isElite = false,
): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterMedium);
  if (isBoss) {
    playImpactCrunch(bus, FEEL.audio.killConfirmGain * 1.15, 1250);
    playTone(bus, 150, 0.5, 'sawtooth', 0.17, 38, true);
    playNoiseBurst(bus, 0.38, 0.12, 300, 'lowpass', 1.0, true);
    setTimeout(() => playTone(bus, 523.25, 0.24, 'triangle', 0.12, undefined, true), 150);
    setTimeout(() => playTone(bus, 659.25, 0.26, 'triangle', 0.11, undefined, true), 230);
    setTimeout(() => playTone(bus, 783.99, 0.42, 'sine', 0.13, undefined, true), 310);
    return;
  }

  // Subtle tactile kill confirmation transient so every defeat feels decisive without clipping
  playImpactCrunch(bus, FEEL.audio.killConfirmGain, isElite ? 1950 : 1680);

  if (archetype === 'sniper' || archetype === 'blinker') {
    // Crystalline / energy core shatter
    playTone(bus, 1180 * jitter, 0.14, 'triangle', jitterVolume(0.095), 320, true);
    playTone(bus, 1640 * jitter, 0.12, 'sine', jitterVolume(0.075), 680, true);
    playNoiseBurst(bus, 0.1, jitterVolume(0.06), 3600, 'highpass', 1.8);
  } else if (archetype === 'bulwark') {
    // Heavy armored collapse clang + deep thud
    playTone(bus, 125 * jitter, 0.24, 'sine', jitterVolume(0.14), 38);
    playFilteredSfx(bus, 290 * jitter, 0.2, 'sawtooth', jitterVolume(0.1), 900, 74);
    playNoiseBurst(bus, 0.15, jitterVolume(0.08), 1200, 'bandpass', 2.4);
  } else if (archetype === 'swarmer') {
    // Snappy bio-metallic pop
    playTone(bus, 460 * jitter, 0.09, 'triangle', jitterVolume(0.09), 145);
    playTone(bus, 740 * jitter, 0.07, 'sine', jitterVolume(0.06), 980);
  } else if (archetype === 'zigzag') {
    // Electric short-circuit fizzle down
    playFilteredSfx(bus, 920 * jitter, 0.16, 'square', jitterVolume(0.08), 2800, 140, 'bandpass', 3.8);
    playNoiseBurst(bus, 0.09, jitterVolume(0.055), 3200, 'highpass', 1.6);
  } else if (archetype === 'mortar') {
    // Fuel cell burst
    playTone(bus, 180 * jitter, 0.2, 'sawtooth', jitterVolume(0.11), 52);
    playNoiseBurst(bus, 0.14, jitterVolume(0.085), 780, 'bandpass', 1.4);
  } else {
    // Feinter synth slice down + crisp harmonic
    playTone(bus, 240 * jitter, 0.16, 'sawtooth', jitterVolume(0.1), 74);
    playTone(bus, 560 * jitter, 0.12, 'triangle', jitterVolume(0.08), 880, true);
  }

  if (isElite) {
    // Extra prestige chime for Elite kills
    setTimeout(() => playTone(bus, 880, 0.16, 'sine', jitterVolume(0.085), 1174.66, true), 55);
  }
}

export function playPickupSfx(
  bus: AudioBusContext,
  kind: 'vitality' | 'shard' = 'shard',
): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterTight);
  if (kind === 'vitality') {
    playTone(bus, 440, 0.1, 'sine', jitterVolume(0.085), 659.25, true);
    setTimeout(() => playTone(bus, 659.25, 0.14, 'triangle', jitterVolume(0.085), 880, true), 55);
  } else {
    // Crisp metallic gold clink
    playTone(bus, 1180 * jitter, 0.065, 'triangle', jitterVolume(0.065), 1580 * jitter);
    setTimeout(() => playTone(bus, 1680 * jitter, 0.075, 'sine', jitterVolume(0.055), 1980 * jitter), 38);
  }
}

export function playRoomClearSfx(bus: AudioBusContext): void {
  playTone(bus, 523.25, 0.16, 'triangle', 0.095, undefined, true);
  setTimeout(() => playTone(bus, 659.25, 0.16, 'triangle', 0.095, undefined, true), 95);
  setTimeout(() => playTone(bus, 783.99, 0.32, 'sine', 0.115, undefined, true), 190);
}

export function playRelicPickupSfx(bus: AudioBusContext, isRareOrHigher = false): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterTight);
  playTone(bus, 587.33 * jitter, 0.12, 'triangle', jitterVolume(0.095), 880 * jitter, true);
  setTimeout(
    () => playTone(bus, (isRareOrHigher ? 1174.66 : 987.77) * jitter, 0.22, 'sine', jitterVolume(0.105), undefined, true),
    75,
  );
}

export function playSynergyActivatedSfx(bus: AudioBusContext): void {
  playTone(bus, 440, 0.16, 'triangle', 0.11, 659.25, true);
  setTimeout(() => playTone(bus, 659.25, 0.18, 'triangle', 0.11, 880, true), 80);
  setTimeout(() => playTone(bus, 880, 0.26, 'sine', 0.125, 1318.5, true), 160);
  setTimeout(() => playTone(bus, 1318.5, 0.36, 'sine', 0.115, undefined, true), 240);
}

export function playDefeatSfx(bus: AudioBusContext): void {
  playTone(bus, 310, 0.22, 'sawtooth', 0.11, 200, true);
  setTimeout(() => playTone(bus, 200, 0.36, 'sawtooth', 0.12, 86, true), 150);
}

// =========================================================================
// 3-TIER UNIFIED TELEGRAPHS & COUNTERPLAY
// =========================================================================

export function playUnifiedTelegraphTierSfx(
  bus: AudioBusContext,
  tier: TelegraphTier,
  lockIn = false,
): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterTight);

  if (tier === 'T2') {
    if (lockIn) {
      // Crisp metallic lock-in 150ms before impact
      playTone(bus, 1320 * jitter, 0.08, 'triangle', jitterVolume(0.11), 1760 * jitter, true);
      playTone(bus, 2140 * jitter, 0.06, 'sine', jitterVolume(0.075), 1580 * jitter);
      playImpactCrunch(bus, 0.075, 2900);
      return;
    }
    // Deep crimson low pulse warning swell
    playFilteredSfx(bus, 118 * jitter, 0.34, 'sawtooth', jitterVolume(0.115), 980, 74, 'lowpass', 2.4, true);
    playTone(bus, 165 * jitter, 0.24, 'sine', jitterVolume(0.095), 98);
    return;
  }

  if (tier === 'T3') {
    // Rising harmonic cyan-purple channel hum
    playTone(bus, 310 * jitter, 0.42, 'sine', jitterVolume(0.075), 620 * jitter, true);
    playTone(bus, 465 * jitter, 0.42, 'triangle', jitterVolume(0.052), 930 * jitter, true);
    return;
  }

  // T1: rising crisp amber-red tick
  playTone(bus, 620 * jitter, 0.09, 'triangle', jitterVolume(0.07), 1180 * jitter);
  playNoiseBurst(bus, 0.03, jitterVolume(0.025), 3200, 'highpass', 1.8);
}

export function playShieldClangSfx(bus: AudioBusContext): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterMedium);
  playTone(bus, 880 * jitter, 0.11, 'square', jitterVolume(0.085), 520 * jitter);
  playTone(bus, 1740 * jitter, 0.15, 'triangle', jitterVolume(0.07), 1240 * jitter, true);
  playNoiseBurst(bus, 0.045, jitterVolume(0.05), 3600, 'bandpass', 3.4);
}

export function playChannelInterruptSfx(bus: AudioBusContext): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterTight);
  playImpactCrunch(bus, 0.1, 2600);
  playTone(bus, 980 * jitter, 0.14, 'triangle', jitterVolume(0.1), 420 * jitter, true);
  playTone(bus, 1480 * jitter, 0.18, 'sine', jitterVolume(0.085), 1960 * jitter, true);
}

// =========================================================================
// PEAK MOMENTS, CATALYSTS & SYNERGY STINGERS
// =========================================================================

/**
 * WebAudio stinger for Tier-6 Peak Moment ignition, calibrated below critical danger alerts
 * (heavy 2-HP telegraphs & player hurt SFX) and further ducked at <= 2 HP.
 */
export function playPeakMomentStingerSfx(bus: AudioBusContext, toneSeed = 0, lowHp = false): void {
  const baseRoots = [220, 246.94, 261.63, 293.66, 329.63] as const;
  const root = baseRoots[Math.abs(toneSeed) % baseRoots.length];
  const scale = lowHp ? 0.58 : 0.78;
  playTone(bus, root * 0.5, 0.3, 'sine', 0.11 * scale, root * 0.35, true);
  playNoiseBurst(bus, 0.15, 0.055 * scale, 2200, 'bandpass', 1.4);
  playTone(bus, root, 0.18, 'triangle', 0.09 * scale, root * 1.25, true);
  setTimeout(() => playTone(bus, root * 1.5, 0.22, 'triangle', 0.095 * scale, root * 1.5, true), 70);
  setTimeout(() => playTone(bus, root * 2, 0.32, 'sine', 0.1 * scale, root * 2.5, true), 140);
  setTimeout(() => playTone(bus, root * 3, 0.36, 'sine', 0.08 * scale, undefined, true), 210);
}

/** Crisp dual-tone crystalline resonance snap when a Cross-Fantasy Catalyst procs or unlocks. */
export function playCatalystProcSfx(bus: AudioBusContext, lowHp = false): void {
  const scale = lowHp ? 0.58 : 0.8;
  playTone(bus, 587.33, 0.11, 'triangle', 0.082 * scale, 880, true);
  setTimeout(() => playTone(bus, 1174.66, 0.18, 'sine', 0.085 * scale, 1318.5, true), 55);
}

/**
 * Unmistakable hollow metallic dry-click SFX when `sacrificial_chalice` reaches its 4th blast at 1 HP
 * (signals dry mode: 0 HP consumed, crimson Nova suppressed until HP recovers to >= 2).
 */
export function playChaliceDryClickSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.032, 0.09, 3100, 'bandpass', 4.5);
  playTone(bus, 940, 0.045, 'square', 0.075, 410);
  setTimeout(() => {
    playNoiseBurst(bus, 0.028, 0.075, 2400, 'bandpass', 5.0);
    playTone(bus, 620, 0.055, 'triangle', 0.07, 260);
  }, 48);
}
