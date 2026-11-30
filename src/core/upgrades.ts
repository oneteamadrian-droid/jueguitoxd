import type { UpgradeOption } from './types';

/**
 * Declarative upgrade pool drafted between procedural rooms.
 * Scales seamlessly across Flick Pulse, Rail Sniper, Blast Rocket, and Tracking Beam.
 */
export const UPGRADE_POOL: readonly UpgradeOption[] = [
  {
    id: 'rail-capacitor',
    title: 'Overclocked Capacitor',
    tag: 'Precision',
    summary: '+25% Flick & Rail Sniper damage, +15% bolt velocity.',
    apply: (player) => {
      player.stats.flickDamage = Math.round(player.stats.flickDamage * 1.25);
      player.stats.sniperDamage = Math.round(player.stats.sniperDamage * 1.25);
      player.stats.flickSpeed = Math.round(player.stats.flickSpeed * 1.15);
    },
  },
  {
    id: 'reflex-lens',
    title: 'Reflex Optics',
    tag: 'Precision',
    summary: 'Reflex Crit multiplier +0.5x and -15% Rail Sniper reload.',
    apply: (player) => {
      player.stats.reflexCritMultiplier = +(player.stats.reflexCritMultiplier + 0.5).toFixed(2);
      player.stats.sniperCooldown = Math.max(0.38, +(player.stats.sniperCooldown * 0.85).toFixed(3));
    },
  },
  {
    id: 'piercing-slug',
    title: 'Tungsten Pierce',
    tag: 'Precision',
    summary: 'Flick Bolts pierce +1 extra target and fire 14% faster.',
    apply: (player) => {
      player.stats.pierceCount += 1;
      player.stats.flickCooldown = Math.max(0.11, +(player.stats.flickCooldown * 0.86).toFixed(3));
    },
  },
  {
    id: 'warhead-payload',
    title: 'Thermobaric Warhead',
    tag: 'Ordnance',
    summary: '+30% Rocket damage, +22px blast radius, -15% rocket reload.',
    apply: (player) => {
      player.stats.rocketDamage = Math.round(player.stats.rocketDamage * 1.3);
      player.stats.rocketSplashRadius = Math.min(200, player.stats.rocketSplashRadius + 22);
      player.stats.rocketCooldown = Math.max(0.46, +(player.stats.rocketCooldown * 0.85).toFixed(3));
    },
  },
  {
    id: 'prism-emitter',
    title: 'Prism Beam Core',
    tag: 'Tracking',
    summary: '+30% Tracking Beam DPS and +75px lock range.',
    apply: (player) => {
      player.stats.trackDps = Math.round(player.stats.trackDps * 1.3);
      player.stats.trackRange += 75;
    },
  },
  {
    id: 'kinetic-thrusters',
    title: 'Vector Thrusters',
    tag: 'Mobility',
    summary: '+14% movement speed and -20% Dash cooldown.',
    apply: (player) => {
      player.stats.moveSpeed = Math.round(player.stats.moveSpeed * 1.14);
      player.stats.dashCooldown = Math.max(0.45, +(player.stats.dashCooldown * 0.8).toFixed(3));
    },
  },
  {
    id: 'aegis-cell',
    title: 'Aegis Vitality Cell',
    tag: 'Vitality',
    summary: '+1 Max Vitality socket and restore 2 Vitality immediately.',
    apply: (player) => {
      player.stats.maxHp += 1;
      player.maxHp = player.stats.maxHp;
      player.hp = Math.min(player.maxHp, player.hp + 2);
      player.trailHp = Math.max(player.trailHp, player.hp);
    },
  },
];
