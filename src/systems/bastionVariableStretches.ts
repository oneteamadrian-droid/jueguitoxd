/**
 * Bastión Act 1 Seeded Variable Corridor Stretches:
 * - Deterministically varies the corridor stretches between fixed handcrafted landmarks
 *   (`bastion_s1_trinchera_norte`, `bastion_s2_conducto_aceite`, `bastion_s3_pasarela_compuerta`)
 *   from `(runSeed, frontStep)` using `SeededRng` (deterministic, zero DOM).
 * - Varies layout pattern, sodium-amber lighting mood, and cover density while NEVER mutating
 *   landmarks or refuges and NEVER blocking access to any spawn, gate, switch, or story slot.
 */
import {
  getBastionAct1Region,
  isBastionStretchSector,
} from '../core/worldRegion/bastionAct1Loader';
import {
  REGION_CELL,
  type RegionLightIR,
  type WorldRegionIR,
  type WorldSectorIR,
} from '../core/worldRegion/worldRegionTypes';
import { ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX } from '../data/visualPalette';
import { SeededRng } from '../engine/SeededRng';

export type BastionStretchVariantId =
  | 'breach_chokepoint'
  | 'flooded_trench'
  | 'barricade_zigzag'
  | 'blind_flank';

export type BastionLightingMoodId =
  | 'sodium_steady'
  | 'sodium_flicker'
  | 'battery_sweep'
  | 'brownout_amber';

export type BastionCoverDensityId = 'sparse' | 'balanced' | 'fortified';

export interface BastionStretchVariantSpec {
  readonly sectorId: string;
  readonly runSeed: string;
  readonly frontStep: number;
  readonly variantId: BastionStretchVariantId;
  readonly lightingMood: BastionLightingMoodId;
  readonly coverDensity: BastionCoverDensityId;
  readonly targetCoverCount: number;
}

const STRETCH_VARIANTS: readonly BastionStretchVariantId[] = [
  'breach_chokepoint',
  'flooded_trench',
  'barricade_zigzag',
  'blind_flank',
];

const LIGHTING_MOODS: readonly BastionLightingMoodId[] = [
  'sodium_steady',
  'sodium_flicker',
  'battery_sweep',
  'brownout_amber',
];

const COVER_DENSITIES: readonly BastionCoverDensityId[] = ['sparse', 'balanced', 'fortified'];

const COVER_COUNT_BY_DENSITY: Readonly<Record<BastionCoverDensityId, number>> = {
  sparse: 6,
  balanced: 11,
  fortified: 16,
};

function normalizeRunSeed(seed: string): string {
  const clean = seed.trim().toUpperCase();
  return clean.length > 0 ? clean : 'BASTION_DEFAULT';
}

function normalizeFrontStep(frontStep: number): number {
  return Number.isFinite(frontStep) ? Math.max(0, Math.floor(frontStep)) : 0;
}

function createStretchRng(sectorId: string, runSeed: string, frontStep: number): SeededRng {
  return new SeededRng(`${normalizeRunSeed(runSeed)}:bastion_stretch:${normalizeFrontStep(frontStep)}:${sectorId}`);
}

/** Deterministically resolves the stretch layout variant, lighting mood, and cover density for a corridor. */
export function getBastionStretchVariant(
  sectorId: string,
  runSeed: string,
  frontStep: number,
): BastionStretchVariantSpec | null {
  if (!isBastionStretchSector(sectorId)) return null;
  const cleanSeed = normalizeRunSeed(runSeed);
  const safeStep = normalizeFrontStep(frontStep);
  const rng = createStretchRng(sectorId, cleanSeed, safeStep);
  const variantId = rng.pick(STRETCH_VARIANTS);
  const lightingMood = rng.pick(LIGHTING_MOODS);
  const coverDensity = rng.pick(COVER_DENSITIES);
  return {
    sectorId,
    runSeed: cleanSeed,
    frontStep: safeStep,
    variantId,
    lightingMood,
    coverDensity,
    targetCoverCount: COVER_COUNT_BY_DENSITY[coverDensity],
  };
}

interface AnchorTile {
  readonly col: number;
  readonly row: number;
}

function collectProtectedAnchors(sector: WorldSectorIR): AnchorTile[] {
  const ts = sector.tileSize;
  const anchors: AnchorTile[] = [];
  for (const sp of sector.spawns) {
    anchors.push({ col: Math.floor(sp.x / ts), row: Math.floor(sp.y / ts) });
  }
  for (const gt of sector.gates) {
    anchors.push({
      col: Math.floor((gt.x + gt.width * 0.5) / ts),
      row: Math.floor((gt.y + gt.height * 0.5) / ts),
    });
  }
  for (const sw of sector.switches) {
    anchors.push({ col: Math.floor(sw.x / ts), row: Math.floor(sw.y / ts) });
  }
  for (const node of sector.interactables) {
    anchors.push({ col: Math.floor(node.x / ts), row: Math.floor(node.y / ts) });
  }
  return anchors;
}

function isWalkable(grid: Uint8Array, cols: number, rows: number, col: number, row: number): boolean {
  if (col < 0 || col >= cols || row < 0 || row >= rows) return false;
  const cell = grid[row * cols + col];
  return cell === REGION_CELL.EMPTY || cell === REGION_CELL.BRIDGE || cell === REGION_CELL.VOLTAIC_CONDUIT;
}

/** Verifies every spawn, gate, switch, and story interactable in `sector` remains mutually reachable. */
export function verifySectorAnchorsConnected(sector: WorldSectorIR, grid: Uint8Array = sector.collisionGrid): boolean {
  const anchors = collectProtectedAnchors(sector);
  if (anchors.length <= 1) return true;
  const start = anchors[0];
  if (!isWalkable(grid, sector.cols, sector.rows, start.col, start.row)) return false;

  const visited = new Uint8Array(sector.cols * sector.rows);
  const queue: number[] = [start.row * sector.cols + start.col];
  visited[queue[0]] = 1;
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const col = cur % sector.cols;
    const row = Math.floor(cur / sector.cols);
    const neighbors = [
      [col + 1, row],
      [col - 1, row],
      [col, row + 1],
      [col, row - 1],
    ] as const;
    for (let i = 0; i < neighbors.length; i++) {
      const nc = neighbors[i][0];
      const nr = neighbors[i][1];
      if (!isWalkable(grid, sector.cols, sector.rows, nc, nr)) continue;
      const nIdx = nr * sector.cols + nc;
      if (!visited[nIdx]) {
        visited[nIdx] = 1;
        queue.push(nIdx);
      }
    }
  }
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    if (!visited[a.row * sector.cols + a.col]) return false;
  }
  return true;
}

function buildProtectedMask(sector: WorldSectorIR): Uint8Array {
  const mask = new Uint8Array(sector.cols * sector.rows);
  const anchors = collectProtectedAnchors(sector);
  for (const a of anchors) {
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const c = a.col + dc;
        const r = a.row + dr;
        if (c >= 0 && c < sector.cols && r >= 0 && r < sector.rows) {
          mask[r * sector.cols + c] = 1;
        }
      }
    }
  }
  return mask;
}

function candidateCoverTiles(
  sector: WorldSectorIR,
  variantId: BastionStretchVariantId,
  rng: SeededRng,
): Array<{ col: number; row: number }> {
  const out: Array<{ col: number; row: number }> = [];
  const midCol = Math.floor(sector.cols * 0.5);
  const midRow = Math.floor(sector.rows * 0.5);
  for (let row = 3; row <= sector.rows - 4; row++) {
    for (let col = 4; col <= sector.cols - 5; col++) {
      let match = false;
      if (variantId === 'breach_chokepoint') {
        match = (Math.abs(col - midCol) <= 3 && Math.abs(row - midRow) >= 1) || (col % 5 === 0 && row % 3 === 0);
      } else if (variantId === 'flooded_trench') {
        match = (row === midRow - 2 || row === midRow + 2) && col % 2 === 0;
      } else if (variantId === 'barricade_zigzag') {
        match = (col + row) % 4 === 0 && Math.abs(row - midRow) <= 3;
      } else {
        // blind_flank: offset cover islands along upper and lower flanks
        match = (row <= midRow - 2 || row >= midRow + 2) && col % 3 === 1;
      }
      if (match) out.push({ col, row });
    }
  }
  return rng.shuffle(out);
}

function varyStretchLights(
  baseLights: readonly RegionLightIR[],
  mood: BastionLightingMoodId,
  rng: SeededRng,
): RegionLightIR[] {
  return baseLights.map((l, idx) => {
    const jitterRadius = rng.int(-18, 18);
    if (mood === 'sodium_steady') {
      return { ...l, color: idx % 2 === 0 ? ACT1_LAMP_HOT_HEX : ACT1_LAMP_AMBER_HEX, radius: Math.max(120, l.radius + 16 + jitterRadius), flicker: 0.06 };
    }
    if (mood === 'sodium_flicker') {
      return { ...l, color: ACT1_LAMP_AMBER_HEX, radius: Math.max(110, l.radius - 8 + jitterRadius), flicker: 0.34 };
    }
    if (mood === 'battery_sweep') {
      const bright = idx % 2 === 0;
      return {
        ...l,
        color: bright ? ACT1_LAMP_HOT_HEX : ACT1_LAMP_AMBER_HEX,
        radius: Math.max(100, bright ? l.radius + 36 : l.radius - 32),
        flicker: bright ? 0.24 : 0.14,
      };
    }
    // brownout_amber
    return { ...l, color: ACT1_LAMP_AMBER_HEX, radius: Math.max(96, l.radius - 42 + jitterRadius), flicker: 0.42 };
  });
}

/**
 * Applies deterministic seeded variation to a Bastión corridor stretch.
 * Non-stretch sectors (landmarks & refuges) are returned untouched.
 * Every placed cover cell is checked against tile BFS connectivity so no gate or story slot can ever be cut off.
 */
export function applyBastionStretchVariation(
  sector: WorldSectorIR,
  runSeed: string,
  frontStep: number,
): WorldSectorIR {
  const spec = getBastionStretchVariant(sector.id, runSeed, frontStep);
  if (!spec) return sector;

  const rng = createStretchRng(`${sector.id}:layout`, spec.runSeed, spec.frontStep);
  const nextGrid = new Uint8Array(sector.collisionGrid);
  const protectedMask = buildProtectedMask(sector);

  // Reset only interior non-protected base cover cells so each variant starts from a clean corridor shell.
  for (let row = 2; row < sector.rows - 2; row++) {
    for (let col = 2; col < sector.cols - 2; col++) {
      const idx = row * sector.cols + col;
      if (nextGrid[idx] === REGION_CELL.COVER && !protectedMask[idx]) {
        nextGrid[idx] = REGION_CELL.EMPTY;
      }
    }
  }

  const candidates = candidateCoverTiles(sector, spec.variantId, rng);
  let placed = 0;
  for (let i = 0; i < candidates.length && placed < spec.targetCoverCount; i++) {
    const { col, row } = candidates[i];
    const idx = row * sector.cols + col;
    if (protectedMask[idx] || nextGrid[idx] !== REGION_CELL.EMPTY) continue;
    nextGrid[idx] = REGION_CELL.COVER;
    if (!verifySectorAnchorsConnected(sector, nextGrid)) {
      nextGrid[idx] = REGION_CELL.EMPTY;
      continue;
    }
    placed += 1;
  }

  const nextLights = varyStretchLights(sector.lights, spec.lightingMood, rng);
  return {
    ...sector,
    collisionGrid: nextGrid,
    lights: nextLights,
  };
}

/** Builds a run-specific immutable `WorldRegionIR` for Act 1 Bastión with seeded corridor stretch variations. */
export function resolveBastionRegionForRun(
  runSeed: string,
  frontStep: number,
  baseRegion: WorldRegionIR = getBastionAct1Region(),
): WorldRegionIR {
  const sectors: WorldSectorIR[] = [];
  const sectorById: Record<string, WorldSectorIR> = {};
  for (let i = 0; i < baseRegion.sectors.length; i++) {
    const base = baseRegion.sectors[i];
    const resolved = isBastionStretchSector(base.id)
      ? applyBastionStretchVariation(base, runSeed, frontStep)
      : base;
    sectors.push(resolved);
    sectorById[resolved.id] = resolved;
  }
  return {
    ...baseRegion,
    sectors,
    sectorById,
  };
}
