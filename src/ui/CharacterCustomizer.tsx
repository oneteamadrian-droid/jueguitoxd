import React, { useState } from 'react';
import { ARMOR_SWATCHES, CHARACTER_PRESETS, randomizeCharacterAppearance, summarizeAppearance, VISOR_SWATCHES } from '../core/character';
import { getHeroKit, heroKitKey, wearKit } from '../core/heroKit';
import { loadOutfits, loadPlayerName, PLAYER_NAME_MAX, saveOutfits, savePlayerName, type OutfitRack } from '../core/outfits';
import type { CharacterAppearance, WeaponId } from '../core/types';
import type { RpgClassId } from '../data/classes';
import { KIT_OPTIONS, SECOND_SWATCHES, type HeroKit, type KitPartKey, type KitSwatch } from '../data/heroKit';
import { BACK, FRONT, HeroPreviewCanvas, HeroTile, WHOLE, type Framing } from './wardrobe/HeroPicture';
import { stepTab, useModalNav } from './useGamepadUi';
import { WeaponBench } from './wardrobe/WeaponBench';

type WardrobeTab = 'head' | 'back' | 'shoulders' | 'chest' | 'legs' | 'belt' | 'paint' | 'bench' | 'outfits';

const TABS: ReadonlyArray<{ id: WardrobeTab; label: string }> = [
  { id: 'outfits', label: 'Conjuntos' },
  { id: 'head', label: 'Cabeza' },
  { id: 'back', label: 'Espalda' },
  { id: 'shoulders', label: 'Hombros' },
  { id: 'chest', label: 'Pecho' },
  { id: 'legs', label: 'Piernas' },
  { id: 'belt', label: 'Cinturón' },
  { id: 'paint', label: 'Pintura' },
  { id: 'bench', label: 'Arma' },
];

const FRAMES: Partial<Record<KitPartKey, Framing>> = {
  head: { y: -17, span: 32, facing: FRONT },
  back: { y: -9, span: 54, facing: BACK },
  shoulders: { y: -9, span: 34, facing: FRONT },
  chest: { y: -3, span: 28, facing: FRONT },
  legs: { y: 6, span: 27, facing: FRONT },
  belt: { y: 3, span: 24, facing: FRONT },
  camo: { y: -7, span: 46, facing: FRONT },
  mark: { y: -5, span: 32, facing: BACK },
  wear: { y: -7, span: 46, facing: FRONT },
};

const WORN: ReadonlyArray<readonly [KitPartKey, string]> = [
  ['head', 'Cabeza'], ['back', 'Espalda'], ['shoulders', 'Hombros'], ['chest', 'Pecho'], ['legs', 'Piernas'], ['belt', 'Cinturón'], ['muzzle', 'Boca'], ['under', 'Bajo cañón'], ['magazine', 'Cargador'],
];

/** Where each part was found before there were layers. */
const TEST_PREFIX: Partial<Record<KitPartKey, string>> = { head: 'helmet', shoulders: 'shoulder' };

const sameLook = (a: CharacterAppearance, b: CharacterAppearance): boolean =>
  heroKitKey(a) === heroKitKey(b) && a.armorColor === b.armorColor && a.visorColor === b.visorColor;

const tileClass = (active: boolean): string =>
  `y2k-cut-sm p-1.5 border text-left cursor-pointer transition-colors ${active ? 'bg-[#211b10] border-[#a47c43]' : 'bg-[#131416] border-[#2f2d29] hover:border-[#3a352c]'}`;

interface PieceGridProps {
  part: KitPartKey;
  appearance: CharacterAppearance;
  classId?: RpgClassId;
  onWear: (patch: Partial<HeroKit>) => void;
}

/** Every piece of a layer, worn by the Tres you are dressing. */
const PieceGrid: React.FC<PieceGridProps> = ({ part, appearance, classId, onWear }) => (
  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5">
    {KIT_OPTIONS[part].map((option) => {
      const active = getHeroKit(appearance)[part] === option.id;
      const patch: Partial<HeroKit> = { [part]: option.id };
      return (
        <button key={option.id} type="button" data-testid={`${TEST_PREFIX[part] ?? part}-${option.id}`} aria-pressed={active} onClick={() => onWear(patch)} className={tileClass(active)}>
          <HeroTile appearance={wearKit(appearance, patch)} classId={classId} view={FRAMES[part] ?? WHOLE} width={168} height={118} />
          <span className="block mt-1 text-sm font-semibold text-[#ece3cf] leading-tight">{option.label}</span>
          <span className="block text-[13px] text-[#c7bfae] leading-snug landscape-short-hide">{option.note}</span>
        </button>
      );
    })}
  </div>
);

interface SwatchRowProps {
  title: string;
  swatches: readonly KitSwatch[];
  value: string;
  onPick: (hex: string) => void;
}

const SwatchRow: React.FC<SwatchRowProps> = ({ title, swatches, value, onPick }) => (
  <div>
    <h3 className="m-0 mb-1.5 text-sm font-semibold text-[#c9973e]">
      {title}: <span className="font-normal text-[#ece3cf]">{swatches.find((s) => s.hex === value)?.label ?? 'Como la chapa'}</span>
    </h3>
    <div className="flex flex-wrap gap-1.5">
      {swatches.map((swatch) => (
        <button
          key={swatch.id}
          type="button"
          title={swatch.label}
          aria-label={`${title} ${swatch.label}`}
          aria-pressed={value === swatch.hex}
          onClick={() => onPick(swatch.hex)}
          className={`h-11 w-11 border-2 cursor-pointer ${value === swatch.hex ? 'border-[#ece3cf]' : 'border-[#3a352c] hover:border-[#a39e93]'}`}
          style={{ backgroundColor: swatch.hex }}
        />
      ))}
    </div>
  </div>
);

interface OutfitWallProps {
  appearance: CharacterAppearance;
  classId?: RpgClassId;
  weapon: WeaponId;
  onChange: (next: CharacterAppearance) => void;
}

/** Outfits of the front, and four hooks for your own. */
const OutfitWall: React.FC<OutfitWallProps> = ({ appearance, classId, weapon, onChange }) => {
  const [rack, setRack] = useState<OutfitRack>(loadOutfits);
  const hang = (at: number, look: CharacterAppearance | null): void => {
    const next = rack.map((old, i) => (i === at ? look : old));
    setRack(next);
    saveOutfits(next);
  };
  const { muzzle, under, magazine } = getHeroKit(appearance);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
        {CHARACTER_PRESETS.map((preset) => {
          // An outfit is clothes: the parts of your weapon stay on it.
          const look = wearKit(preset.appearance, { muzzle, under, magazine });
          return (
            <button key={preset.id} type="button" data-testid={`preset-${preset.id}`} aria-pressed={sameLook(look, appearance)} onClick={() => onChange(look)} className={tileClass(sameLook(look, appearance))}>
              <HeroTile appearance={look} classId={classId} weapon={weapon} view={WHOLE} width={200} height={136} />
              <span className="block mt-1 text-sm font-semibold text-[#ece3cf]">{preset.label}</span>
            </button>
          );
        })}
      </div>
      <h3 className="m-0 text-sm font-semibold text-[#c9973e]">Tus ganchos</h3>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {rack.map((look, i) => (
          <div key={i} data-testid={`outfit-hook-${i + 1}`} className="bg-[#131416] border border-[#2f2d29] p-1.5 flex flex-col gap-1.5">
            {look ? (
              <button type="button" aria-label={`Ponerse el conjunto ${i + 1}`} onClick={() => onChange(look)} className={tileClass(sameLook(look, appearance))}>
                <HeroTile appearance={look} classId={classId} weapon={weapon} view={WHOLE} width={150} height={108} />
              </button>
            ) : (
              <div className="h-[122px] flex items-center justify-center text-[13px] text-[#a39e93]">Vacío</div>
            )}
            <button type="button" onClick={() => hang(i, look ? null : appearance)} className="y2k-btn-ghost min-h-[44px] text-sm font-semibold cursor-pointer">
              {look ? 'Quitar' : 'Colgar este'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

interface CharacterCustomizerProps {
  appearance: CharacterAppearance;
  weapon?: WeaponId;
  classId?: RpgClassId;
  onChange: (next: CharacterAppearance) => void;
  onClose: () => void;
}

/** The locker room of Tres: clothes by layers, paint, and the bench for the weapon. */
export const CharacterCustomizer: React.FC<CharacterCustomizerProps> = ({ appearance, weapon = 'flick', classId, onChange, onClose }) => {
  const [tab, setTab] = useState<WardrobeTab>('outfits');
  const [turned, setTurned] = useState(false);
  const [armed, setArmed] = useState(true);
  const [plate, setPlate] = useState(loadPlayerName);
  const kit = getHeroKit(appearance);
  const wear = (patch: Partial<HeroKit>): void => onChange(wearKit(appearance, patch));
  const open = (next: WardrobeTab): void => {
    setTab(next);
    setTurned(next === 'back');
    setArmed(next === 'bench' || next === 'outfits' || next === 'back');
  };
  const navRef = useModalNav('character-customizer-modal', onClose, {
    onTabSwitch: (dir) => open(stepTab(TABS.map((entry) => entry.id), tab, dir)),
  });
  const pieces = (part: KitPartKey): React.ReactNode => <PieceGrid part={part} appearance={appearance} classId={classId} onWear={wear} />;

  return (
    <div data-testid="character-customizer-modal" className="fixed inset-0 z-40 select-none bg-[#05060b]/92 flex items-center justify-center p-2 sm:p-4 [@media(max-height:500px)]:!p-0" role="dialog" aria-modal="true" aria-label="Vestir a Tres">
      <div ref={navRef} data-gamepad-nav-root="true" className="y2k-frame w-full max-w-6xl h-full max-h-[860px] border-[#3a352c] p-3 sm:p-5 [@media(max-height:500px)]:!p-2 flex flex-col gap-3 [@media(max-height:500px)]:!gap-1.5 min-h-0">
        <div className="flex items-center justify-between gap-3 shrink-0 pb-2 border-b border-[#2f2d29]">
          <div className="min-w-0">
            <h2 className="m-0 font-display font-semibold text-xl sm:text-[22px] text-[#ece3cf]">Vestir a Tres</h2>
            <p className="m-0 text-sm text-[#c7bfae] truncate landscape-short-hide">{summarizeAppearance(appearance)}</p>
          </div>
          <div className="flex gap-2 shrink-0">
            <button type="button" data-testid="randomize-character-button" onClick={() => onChange(randomizeCharacterAppearance(appearance))} className="y2k-btn-ghost min-h-[44px] px-3 text-sm font-semibold cursor-pointer">
              A ciegas
            </button>
            <button type="button" data-testid="close-customizer-button" onClick={onClose} className="y2k-btn-primary min-h-[44px] px-5 text-sm font-semibold cursor-pointer">
              Listo
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 grid-rows-[auto_minmax(0,1fr)] md:grid-rows-1 md:grid-cols-[300px_1fr] [@media(max-height:500px)]:!grid-rows-1 [@media(max-height:500px)]:!grid-cols-[150px_1fr] gap-3">
          <div className="flex flex-row md:flex-col [@media(max-height:500px)]:!flex-col items-center md:items-stretch gap-2 min-w-0 min-h-0 overflow-y-auto">
            <div className="hidden md:block landscape-short-hide">
              <HeroPreviewCanvas appearance={appearance} classId={classId} weapon={weapon} bare={!armed} facing={turned ? BACK : FRONT} width={300} height={380} />
            </div>
            <div className="md:hidden [@media(max-height:500px)]:!block">
              <HeroPreviewCanvas appearance={appearance} classId={classId} weapon={weapon} bare={!armed} facing={turned ? BACK : FRONT} width={132} height={168} />
            </div>
            <div className="flex-1 md:flex-none w-full grid grid-cols-1 md:grid-cols-2 [@media(max-height:500px)]:!grid-cols-1 gap-1.5">
              <button type="button" data-testid="turn-preview-button" onClick={() => setTurned(!turned)} className="y2k-btn-ghost min-h-[44px] text-sm font-semibold cursor-pointer">
                {turned ? 'De frente' : 'De espaldas'}
              </button>
              <button type="button" data-testid="arm-preview-button" onClick={() => setArmed(!armed)} className="y2k-btn-ghost min-h-[44px] text-sm font-semibold cursor-pointer">
                {armed ? 'Sin arma' : 'Con arma'}
              </button>
              <label className="md:col-span-2 [@media(max-height:500px)]:!col-span-1 flex flex-col gap-1 text-sm font-semibold text-[#c9973e]">
                Nombre en la placa
                <input
                  type="text"
                  data-testid="plate-name-input"
                  value={plate}
                  maxLength={PLAYER_NAME_MAX}
                  placeholder="Tres"
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => {
                    setPlate(event.target.value);
                    savePlayerName(event.target.value);
                  }}
                  className="select-text w-full min-w-0 min-h-[44px] bg-[#131416] border border-[#3a352c] focus:border-[#a47c43] outline-none px-3 text-base font-normal text-[#ece3cf]"
                />
              </label>
            </div>
            <dl className="m-0 hidden md:grid grid-cols-[84px_1fr] gap-x-2 gap-y-1 text-sm landscape-short-hide">
              {WORN.map(([part, title]) => (
                <React.Fragment key={part}>
                  <dt className="text-[#a39e93]">{title}</dt>
                  <dd className="m-0 text-[#ece3cf] truncate">{KIT_OPTIONS[part].find((o) => o.id === kit[part])?.label}</dd>
                </React.Fragment>
              ))}
            </dl>
          </div>

          <div className="flex flex-col gap-2 min-h-0 min-w-0">
            <div className="flex gap-1.5 overflow-x-auto shrink-0 pb-1 pr-8 [mask-image:linear-gradient(90deg,#000_calc(100%-32px),transparent)]" role="tablist" aria-label="Capas">
              {TABS.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  role="tab"
                  data-testid={`wardrobe-tab-${entry.id}`}
                  aria-selected={tab === entry.id}
                  onClick={() => open(entry.id)}
                  className={`y2k-cut-sm min-h-[44px] px-3 text-sm font-semibold border whitespace-nowrap cursor-pointer ${tab === entry.id ? 'bg-[#211b10] border-[#a47c43] text-[#ece3cf]' : 'bg-[#131416] border-[#2f2d29] text-[#a39e93] hover:text-[#ece3cf]'}`}
                >
                  {entry.label}
                </button>
              ))}
            </div>
            <div key={tab} className="flex-1 min-h-0 overflow-y-auto safe-overlay-scroll pr-1 pb-6 [mask-image:linear-gradient(#000_calc(100%-24px),transparent)]">
              {tab === 'outfits' && <OutfitWall appearance={appearance} classId={classId} weapon={weapon} onChange={onChange} />}
              {tab === 'bench' && <WeaponBench appearance={appearance} weapon={weapon} onWear={wear} />}
              {tab === 'paint' && (
                <div className="flex flex-col gap-4">
                  <SwatchRow title="Chapa" swatches={ARMOR_SWATCHES} value={appearance.armorColor} onPick={(armorColor) => onChange({ ...appearance, kit, armorColor })} />
                  <SwatchRow title="Segundo color" swatches={SECOND_SWATCHES} value={kit.second} onPick={(second) => wear({ second })} />
                  <SwatchRow title="Visor" swatches={VISOR_SWATCHES} value={appearance.visorColor} onPick={(visorColor) => onChange({ ...appearance, visorColor })} />
                  {([['camo', 'Camuflaje'], ['mark', 'Marca'], ['wear', 'Desgaste']] as const).map(([part, title]) => (
                    <div key={part}>
                      <h3 className="m-0 mb-1.5 text-sm font-semibold text-[#c9973e]">{title}</h3>
                      {pieces(part)}
                    </div>
                  ))}
                </div>
              )}
              {tab !== 'outfits' && tab !== 'bench' && tab !== 'paint' && pieces(tab)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
