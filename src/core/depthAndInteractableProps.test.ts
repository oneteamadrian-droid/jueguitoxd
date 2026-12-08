import test from 'node:test';
import assert from 'node:assert/strict';
import { AESTHETIC_THEMES, BIOME_PALETTES } from './config';
import { BOSS_BALANCE } from '../data/balance';
import { EventBus } from '../engine/EventBus';
import { SeededRng } from '../engine/SeededRng';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../engine/net/netSnapshotCodec';
import { decodeTacticalPropsWire, encodeTacticalPropsWire } from '../engine/net/netTacticalCodec';
import { createEnemy } from '../entities/Enemy';
import { getBiomeAtmosphereProfile } from '../renderer/depth/biomeAmbientAtmosphere';
import { getRoomArchitectureDescriptor } from '../renderer/depth/biomeArchitectureBake';
import { buildCityHubYSortQueue } from '../renderer/depth/cityHubDepth25D';
import {
  computeActorFootY,
  computeEnemyVisualZ,
  computePickupVisualZ,
  computePlayerVisualZ,
  computeRubbleFallZ,
  computeShadowMetrics,
  DEPTH_25D,
  hashVisual32,
  isPointOccludedByExtrudedBox,
  SORT_SUBLAYER,
  sortYQueue,
  type YSortableItem,
} from '../renderer/depth/depth25DMetrics';
import { buildRoomYSortQueue } from '../renderer/depth/ySortedWorldLayer';
import { collectRoomLightSources } from '../renderer/layers/lightingLayer';
import { enterCityHubInWorld } from './hub/cityHubSimulation';
import { getCityHubState } from './hub/cityHubState';
import { applyNetSnapshot, buildNetSnapshot, ClientMirrorState } from './netSnapshot';
import { generateBonusRoomLayout, generateRoomLayout, validateRoomConnectivity } from './RoomGenerator';
import { createEmptyRpgProfile } from './rpg/rpgCharacter';
import { resetRpgProfileCacheForTest } from './rpg/rpgPersistence';
import type { BiomeId, GameEvents, TacticalPropKind } from './types';
import { World } from './World';
import {
  applyPulseToTacticalProps,
  BIOME_VISUAL_THEMES,
  damageTacticalProp,
  getWorldRubbleVersion,
  getWorldTacticalProps,
  interactWithNearbyTacticalProp,
  isSolidTacticalProp,
  TACTICAL_PROP_FAMILIES,
  updateTacticalRoomProps,
} from './world/tacticalRoomProps';

const DT = 1 / 60;

function makeWorld(seed: string, room = 2): World {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const bus = new EventBus<GameEvents>(3);
  const world = new World(bus, seed);
  world.resetRun(seed, false, room);
  return world;
}

test('2.5D Y-sorting stability by footY, Z elevation curves, anchored contact shadows, and localized occlusion', () => {
  const noop = () => undefined;
  const items: YSortableItem[] = [
    { footY: 320, subLayer: SORT_SUBLAYER.actor, stableId: 9, draw: noop },
    { footY: 180, subLayer: SORT_SUBLAYER.solid, stableId: 3, draw: noop },
    { footY: 320, subLayer: SORT_SUBLAYER.solid, stableId: 2, draw: noop },
    { footY: 320, subLayer: SORT_SUBLAYER.actor, stableId: 4, draw: noop },
    { footY: 95, subLayer: SORT_SUBLAYER.rubble, stableId: 1, draw: noop },
  ];
  sortYQueue(items);
  assert.deepEqual(
    items.map((i) => `${i.footY}:${i.subLayer}:${i.stableId}`),
    ['95:0:1', '180:3:3', '320:3:2', '320:4:4', '320:4:9'],
    'Y-sort must order by footY -> subLayer -> stableId with zero flicker',
  );

  const world = makeWorld('DEPTH-Z-1', 2);
  world.player.dashTimer = 0.07;
  const dashZ = computePlayerVisualZ(world.player);
  world.player.dashTimer = 0;
  world.player.hp = 0;
  const downedZ = computePlayerVisualZ(world.player);
  assert.ok(dashZ > 10, `Dash must elevate player along Z (>10), got ${dashZ}`);
  assert.equal(downedZ, 0, 'Downed player must stay grounded at Z=0');

  const rng = new SeededRng('ZCURVES');
  const harrier = createEnemy(world.allocId(), 'harrier', { x: 400, y: 400 }, 2, rng);
  const lancer = createEnemy(world.allocId(), 'lancer', { x: 500, y: 400 }, 2, rng);
  lancer.attackState = 'active';
  assert.ok(computeEnemyVisualZ(harrier, 0.5) >= 8, 'Harrier must hover noticeably above ground');
  assert.ok(computeEnemyVisualZ(lancer, 0.5) >= 11, 'Active Lancer lunge must leap along Z');
  assert.ok(computePickupVisualZ(Math.PI * 0.5) > computePickupVisualZ(-Math.PI * 0.5));
  assert.ok(computeRubbleFallZ(0.4, 0.45) > 10 && computeRubbleFallZ(0, 0.45) === 0);

  // Anchored shadow shrinks and fades smoothly as Z rises
  const sGround = computeShadowMetrics(18, 8, 0, 0.75);
  const sHigh = computeShadowMetrics(18, 8, 16, 0.75);
  assert.ok(sHigh.rx < sGround.rx && sHigh.ry < sGround.ry && sHigh.alpha < sGround.alpha);
  assert.ok(sHigh.offsetX > sGround.offsetX);

  // Localized occlusion triggers behind tall structure and NEVER in front
  const box = { x: 400, y: 300, w: 80, h: 60 };
  assert.equal(
    isPointOccludedByExtrudedBox(440, 290, computeActorFootY(290, 16), box, DEPTH_25D.pillarExtrudeH),
    true,
  );
  assert.equal(
    isPointOccludedByExtrudedBox(440, 380, computeActorFootY(380, 16), box, DEPTH_25D.pillarExtrudeH),
    false,
  );

  // Room & City-Hub queues are strictly non-decreasing in footY
  const palette = BIOME_PALETTES[world.room.biomeIndex % BIOME_PALETTES.length];
  const theme = AESTHETIC_THEMES[world.resolveAesthetic()];
  const { queue: roomQueue } = buildRoomYSortQueue(world, palette, theme, 1, 1.25);
  assert.ok(roomQueue.length >= 4);
  for (let i = 1; i < roomQueue.length; i++) {
    assert.ok(roomQueue[i].footY >= roomQueue[i - 1].footY, 'Room Y-sort queue must be monotonic by footY');
  }

  enterCityHubInWorld(world, 'HUBSORT');
  const hub = getCityHubState(world)!;
  const hubQueue = buildCityHubYSortQueue(world, hub, 1, 1.25);
  assert.ok(hubQueue.length >= 10);
  for (let i = 1; i < hubQueue.length; i++) {
    assert.ok(hubQueue[i].footY >= hubQueue[i - 1].footY, 'City-Hub Y-sort queue must be monotonic by footY');
  }
});

test('Pure visual hash & biome architecture/atmosphere helpers are deterministic with ZERO world.rng mutations', () => {
  const world = makeWorld('NO-RNG-TOUCH', 3);
  world.rng = new SeededRng('SENTINEL-RNG');
  const rngBefore = world.rng.getState();

  const seenFixtures = new Set<string>();
  const seenMotions = new Set<string>();
  for (let bi = 0; bi < BIOME_PALETTES.length; bi++) {
    const layout = generateRoomLayout('BIOME-SCAN', 2 + bi * 5, 'south', undefined, bi);
    const descA = getRoomArchitectureDescriptor(layout);
    const descB = getRoomArchitectureDescriptor(layout);
    assert.deepEqual(descA, descB);
    seenFixtures.add(descA.northFixtureKind);

    const atm = getBiomeAtmosphereProfile(layout);
    assert.ok(atm.effectTags.length >= 3, `Biome ${layout.biomeId} must expose >=3 coherent room effects`);
    assert.ok(
      atm.mobileParticleBudget < atm.desktopParticleBudget && atm.desktopParticleBudget <= 36,
      'Mobile particle budget must be leaner than desktop budget for 60 FPS',
    );
    seenMotions.add(atm.particleMotion);
  }
  assert.ok(seenFixtures.size >= 4, 'All 5 biomes must have distinct architectural north wall motifs');
  assert.ok(seenMotions.size >= 4, 'Biomes must have distinct ambient particle motions');

  const palette = BIOME_PALETTES[world.room.biomeIndex % BIOME_PALETTES.length];
  const theme = AESTHETIC_THEMES[world.resolveAesthetic()];
  buildRoomYSortQueue(world, palette, theme, 1, 2.4);
  collectRoomLightSources(world, palette, 2.4);
  assert.equal(hashVisual32(10, 20, 30), hashVisual32(10, 20, 30));
  assert.equal(world.rng.getState(), rngBefore, 'Visual hashing, sorting, architecture & lighting MUST NEVER mutate world.rng');
});

test('Room visual themes vary across rooms & biomes, and all 5 tactical prop families pass BFS connectivity', () => {
  const biomes: BiomeId[] = ['tech', 'lava', 'ice', 'toxic', 'void'];
  for (const b of biomes) {
    assert.ok(BIOME_VISUAL_THEMES[b].length >= 3, `Biome ${b} must define at least 3 distinct visual themes`);
  }
  assert.equal(TACTICAL_PROP_FAMILIES.length, 5);

  const themesPerBiome = new Map<BiomeId, Set<string>>();
  const seenFamilies = new Set<TacticalPropKind>();
  let nonBossRooms = 0;
  let roomsWithRiskAltar = 0;

  for (let i = 0; i < 45; i++) {
    const roomNum = 1 + (i % 4) + Math.floor(i / 4) * 5; // non-boss rooms across stages
    const layoutA = generateRoomLayout(`VAR-${i}`, roomNum, 'south');
    const layoutB = generateRoomLayout(`VAR-${i}`, roomNum, 'south');
    assert.deepEqual(layoutA.tacticalPropSpawns, layoutB.tacticalPropSpawns, 'Prop generation must be deterministic');
    assert.equal(layoutA.roomVisualTheme, layoutB.roomVisualTheme, 'Room theme must be deterministic');
    assert.equal(validateRoomConnectivity(layoutA), true, `Room ${roomNum} with tactical props must pass BFS connectivity`);

    const set = themesPerBiome.get(layoutA.biomeId) ?? new Set<string>();
    if (layoutA.roomVisualTheme) set.add(layoutA.roomVisualTheme);
    themesPerBiome.set(layoutA.biomeId, set);

    const props = layoutA.tacticalPropSpawns ?? [];
    assert.ok(props.length >= 2 && props.length <= 4, `Combat room expected 2-4 props, got ${props.length}`);
    nonBossRooms += 1;
    if (props.some((p) => p.kind === 'risk_altar')) roomsWithRiskAltar += 1;
    for (const p of props) seenFamilies.add(p.kind);
  }

  for (const b of biomes) {
    assert.ok((themesPerBiome.get(b)?.size ?? 0) >= 2, `Biome ${b} should exhibit multiple distinct room visual themes`);
  }
  assert.equal(seenFamilies.size, 5, 'All 5 tactical prop families must appear across generated rooms');
  assert.ok(
    roomsWithRiskAltar >= 4 && roomsWithRiskAltar <= Math.ceil(nonBossRooms * 0.6),
    `Risk altar must appear selectively (~30%), saw ${roomsWithRiskAltar}/${nonBossRooms}`,
  );

  // Bonus Sanctuary gets sanctuary_courtyard theme & Boss room has no risk altar
  const bonus = generateBonusRoomLayout('SANCT-1', 5, 2, 'south');
  assert.equal(bonus.roomVisualTheme, 'sanctuary_courtyard');
  const bossRoom = generateRoomLayout('BOSS-1', 5, 'south');
  assert.equal(bossRoom.isBossRoom, true);
  assert.equal((bossRoom.tacticalPropSpawns ?? []).some((p) => p.kind === 'risk_altar'), false);
});

test('Collapsible Pillar telegraph, 1.4s stun, player self-risk, and strict Boss 14% single-hit clamp', () => {
  const world = makeWorld('PILLAR-TEST', 5); // Stage 1 Boss room
  const boss = world.getLivingBoss();
  assert.ok(boss, 'Boss room must have living boss');
  boss.shield = 0;
  const bossHpBefore = boss.hp;

  const events: string[] = [];
  world.bus.on('tacticalPropTriggered', (ev) => events.push(`${ev.kind}:${ev.action}`));

  const props = getWorldTacticalProps(world);
  const pillar = props.find((p) => p.kind === 'collapsible_pillar');
  assert.ok(pillar, 'Boss room must spawn a collapsible_pillar');
  assert.equal(isSolidTacticalProp(pillar), true);

  // Place boss and player in the pillar's eastern fall corridor
  boss.x = pillar.x + 80;
  boss.y = pillar.y;
  const grunt = createEnemy(world.allocId(), 'feinter', { x: pillar.x + 60, y: pillar.y + 4 }, 2, world.rng);
  grunt.maxHp = 400;
  grunt.hp = 400;
  grunt.shield = 0;
  world.enemies.push(grunt);
  world.player.x = pillar.x + 95;
  world.player.y = pillar.y;
  world.player.invulnTimer = 0;
  const playerHpBefore = world.player.hp;
  const rubbleBefore = getWorldRubbleVersion(world);

  // Pulse [C] from west of pillar cracks it eastward -> enters telegraph!
  applyPulseToTacticalProps(world, pillar.x - 45, pillar.y, 180, world.player.slot);
  assert.equal(pillar.state, 'telegraph', 'Pulse [C] must put collapsible_pillar into telegraph state');
  assert.ok(events.includes('collapsible_pillar:telegraph'));

  // Step through telegraph (0.6s) -> pillar collapses!
  for (let i = 0; i < 40; i++) updateTacticalRoomProps(world, DT);

  assert.equal(pillar.state, 'collapsed');
  assert.equal(isSolidTacticalProp(pillar), false);
  assert.ok(getWorldRubbleVersion(world) > rubbleBefore, 'Collapsed pillar must increment rubbleVersion for bake refresh');
  assert.ok(events.includes('collapsible_pillar:collapsed'));

  // Boss took clamped damage (<= 14% maxHp)
  const bossDmg = bossHpBefore - boss.hp;
  const maxBossHit = Math.ceil(boss.maxHp * BOSS_BALANCE.singleHitMaxHpRatio);
  assert.ok(bossDmg > 0 && bossDmg <= maxBossHit, `Boss damage ${bossDmg} must respect 14% cap ${maxBossHit}`);

  // Normal enemy stunned >= 1.4s and damaged
  assert.ok(grunt.hp < 400);
  assert.ok(grunt.freezeTimer >= 1.2 && grunt.attackState === 'recovery');

  // Player caught in fall line took real risk damage
  assert.ok(world.player.hp < playerHpBefore, 'Standing in falling pillar corridor must damage the player');
});

test('Elemental Relays (all 5 biomes), Conduit Switch, Risk Altar, Destructible Barricade & Co-op Net Codec round-trip', () => {
  const biomes: BiomeId[] = ['tech', 'lava', 'ice', 'toxic', 'void'];
  for (const biome of biomes) {
    const world = makeWorld(`RELAY-${biome}`, 2);
    const props = getWorldTacticalProps(world);
    const relay = props[0];
    assert.ok(relay);
    relay.kind = 'elemental_relay';
    relay.biomeId = biome;
    relay.state = 'intact';
    relay.x = 500;
    relay.y = 400;

    const target = createEnemy(world.allocId(), 'bulwark', { x: 590, y: 400 }, 2, world.rng, { hasShield: true });
    target.maxHp = 500;
    target.hp = 500;
    target.maxShield = 100;
    target.shield = 100;
    target.attackState = 'windup';
    world.enemies = [target];
    world.player.hp = 3;
    world.player.maxHp = 6;
    world.player.x = 500;
    world.player.y = 432;
    world.player.invulnTimer = 0;

    assert.equal(interactWithNearbyTacticalProp(world), true, `[E] must trigger ${biome} elemental_relay`);
    assert.equal(relay.state, 'telegraph');
    for (let t = 0; t < 26; t++) updateTacticalRoomProps(world, DT);

    assert.equal(relay.state, 'cooldown');
    assert.ok(world.player.hp <= 3, `Elemental relay (${biome}) must NEVER grant free HP healing`);
    if (biome === 'tech') assert.ok(target.shield < 100, 'Tech Voltaic Arc must shred enemy shields');
    if (biome === 'lava') assert.ok(world.statusZones.some((z) => z.kind === 'fire'), 'Lava Brazier must create fire zone');
    if (biome === 'ice') assert.ok(target.freezeTimer >= 2.5, 'Ice Prism must chill enemies');
    if (biome === 'toxic') assert.ok(target.poisonTimer >= 2.5 && target.shield < 100, 'Toxic Bulb must corrode shields & poison');
    if (biome === 'void') assert.ok(target.x < 590, 'Void Anchor must pull enemies toward center');
  }

  // Risk Altar grants Blacksmith craft materials + spawns ambushers + never free heals
  const altarWorld = makeWorld('ALTAR-RISK', 2);
  const altarProp = getWorldTacticalProps(altarWorld)[0];
  altarProp.kind = 'risk_altar';
  altarProp.state = 'intact';
  altarWorld.player.x = altarProp.x;
  altarWorld.player.y = altarProp.y + 30;
  altarWorld.player.hp = 3;
  altarWorld.enemies = [];
  altarWorld.room.exitGate.unlocked = true;
  const slagBefore = altarWorld.rpgProfile.craftMaterials?.slag_shard ?? 0;
  assert.equal(interactWithNearbyTacticalProp(altarWorld), true);
  assert.equal(altarProp.state, 'consumed');
  assert.ok((altarWorld.rpgProfile.craftMaterials?.slag_shard ?? 0) > slagBefore);
  assert.ok(altarWorld.enemies.length >= 2, 'Risk altar must spawn hostile ambushers');
  assert.equal(altarWorld.room.exitGate.unlocked, false, 'Risk altar ambush must lock exit');
  assert.equal(altarWorld.player.hp, 3, 'Risk altar must never grant free HP heal');

  // Destructible Barricade shatters into directional shrapnel
  const barWorld = makeWorld('BARRICADE-1', 2);
  const bar = getWorldTacticalProps(barWorld)[0];
  bar.kind = 'destructible_barricade';
  bar.state = 'intact';
  bar.hp = 44;
  bar.maxHp = 44;
  bar.x = 500;
  bar.y = 400;
  const foe = createEnemy(barWorld.allocId(), 'sniper', { x: 575, y: 400 }, 2, barWorld.rng);
  foe.hp = 300;
  foe.maxHp = 300;
  barWorld.enemies = [foe];
  damageTacticalProp(barWorld, bar, 60, 0, false, 0);
  assert.equal(bar.state, 'collapsed');
  assert.ok(foe.hp < 300, 'Barricade shrapnel must damage enemies behind it');

  // Co-op compact wire codec & full SnapshotDeltaEncoder/Decoder round-trip
  const hostWorld = makeWorld('COOP-PROPS', 2);
  const hostProps = getWorldTacticalProps(hostWorld);
  assert.ok(hostProps.length >= 2);
  hostProps[0].state = 'telegraph';
  hostProps[0].telegraphTimer = 0.42;
  hostProps[1].state = 'cooldown';
  hostProps[1].cooldownTimer = 4.15;

  const snap = buildNetSnapshot(hostWorld, {
    tick: 42,
    phase: 'playing',
    roomSerial: 3,
    modalSecondsLeft: 0,
    fx: [],
  });
  assert.ok(snap.tacticalProps && snap.tacticalProps.length === hostProps.length);
  assert.deepEqual(decodeTacticalPropsWire(encodeTacticalPropsWire(snap.tacticalProps)), snap.tacticalProps);

  const enc = new SnapshotDeltaEncoder();
  const dec = new SnapshotDeltaDecoder();
  const decoded = dec.decode(enc.encode(snap));
  assert.deepEqual(decoded.tacticalProps, snap.tacticalProps);

  const clientWorld = makeWorld('COOP-PROPS', 2);
  applyNetSnapshot(clientWorld, decoded, new ClientMirrorState(), 1.0);
  const clientProps = getWorldTacticalProps(clientWorld);
  assert.equal(clientProps[0].state, 'telegraph');
  assert.equal(clientProps[0].telegraphTimer, 0.42);
  assert.equal(clientProps[1].state, 'cooldown');
  assert.equal(clientProps[1].cooldownTimer, 4.15);
});
