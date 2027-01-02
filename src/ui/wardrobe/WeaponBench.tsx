import React, { useEffect, useRef, useState } from 'react';
import { getHeroKit } from '../../core/heroKit';
import type { CharacterAppearance, WeaponId } from '../../core/types';
import { KIT_OPTIONS, NOTCH_RULES, type HeroKit } from '../../data/heroKit';
import { WEAPON_LIST, WEAPON_META_MAP } from '../../data/weapons';
import { paintWeaponAlone, WEAPON_PICTURE } from '../../renderer/figures/weaponArt';
import { acceptsMounts } from '../../systems/weapons/weaponMounts';

type Mounts = Pick<HeroKit, 'muzzle' | 'under' | 'magazine'>;
type MountSlot = keyof Mounts;

const SLOTS: ReadonlyArray<{ id: MountSlot; label: string }> = [
  { id: 'muzzle', label: 'Boca' },
  { id: 'under', label: 'Bajo el cañón' },
  { id: 'magazine', label: 'Cargador' },
];
const GUNS: readonly WeaponId[] = WEAPON_LIST.map((w) => w.id).filter(acceptsMounts);

/** The baked cell leaves room for the longest weapon; here it is seen closer. */
const CLOSE = 1.22;

const WeaponPicture: React.FC<{ weapon: WeaponId; mounts: Mounts; width: number }> = ({ weapon, mounts, width }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const height = (width * WEAPON_PICTURE.height) / WEAPON_PICTURE.width;
  const { muzzle, under, magazine } = mounts;
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = ((width * dpr) / WEAPON_PICTURE.width) * CLOSE;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
    paintWeaponAlone(ctx, weapon, { mounts: { muzzle, under, magazine } });
  }, [weapon, muzzle, under, magazine, width, height]);
  return <canvas ref={ref} style={{ width, aspectRatio: `${width} / ${height}`, maxWidth: '100%' }} className="block mx-auto pointer-events-none" aria-hidden="true" />;
};

interface WeaponBenchProps {
  appearance: CharacterAppearance;
  weapon: WeaponId;
  onWear: (patch: Partial<HeroKit>) => void;
}

/** The bench: three parts for whatever weapon Tres picks up. Each one gives something and takes something. */
export const WeaponBench: React.FC<WeaponBenchProps> = ({ appearance, weapon, onWear }) => {
  const [shown, setShown] = useState<WeaponId>(acceptsMounts(weapon) ? weapon : GUNS[0]);
  const kit = getHeroKit(appearance);
  const turn = (step: number): void => setShown(GUNS[(GUNS.indexOf(shown) + step + GUNS.length) % GUNS.length]);
  return (
    <div data-testid="weapon-bench" className="flex flex-col gap-3">
      <div className="bg-[#131416] border border-[#2f2d29] flex items-center gap-2 p-2">
        <button type="button" aria-label="Arma anterior" onClick={() => turn(-1)} className="y2k-btn-ghost min-h-[44px] px-3 text-sm cursor-pointer shrink-0">Anterior</button>
        <div className="flex-1 min-w-0 text-center [@media(max-height:500px)]:[&_canvas]:!w-[150px]">
          <WeaponPicture weapon={shown} mounts={kit} width={264} />
          <div className="text-sm font-semibold text-[#ece3cf]">{WEAPON_META_MAP[shown].name}</div>
        </div>
        <button type="button" aria-label="Arma siguiente" onClick={() => turn(1)} className="y2k-btn-ghost min-h-[44px] px-3 text-sm cursor-pointer shrink-0">Siguiente</button>
      </div>
      <p className="m-0 text-[13px] text-[#c7bfae] leading-snug">
        Las piezas son tuyas y van en cualquier arma de fuego que recojas. Lo que corta o golpea no las lleva. Cada {NOTCH_RULES.killsPerNotch} bajas
        queda una muesca en la culata, y la forja deja sus chapas a la vista.
      </p>
      {SLOTS.map((slot) => (
        <div key={slot.id}>
          <h3 className="m-0 mb-1.5 text-sm font-semibold text-[#c9973e]">{slot.label}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {KIT_OPTIONS[slot.id].map((option) => {
              const active = kit[slot.id] === option.id;
              const mounts: Mounts = { muzzle: 'none', under: 'none', magazine: 'none', [slot.id]: option.id };
              return (
                <button
                  key={option.id}
                  type="button"
                  data-testid={`${slot.id}-${option.id}`}
                  aria-pressed={active}
                  onClick={() => onWear({ [slot.id]: option.id })}
                  className={`y2k-cut-sm min-h-[64px] p-2 border text-left flex items-center gap-2 cursor-pointer ${active ? 'bg-[#211b10] border-[#a47c43]' : 'bg-[#131416] border-[#2f2d29] hover:border-[#3a352c]'}`}
                >
                  <span className="shrink-0 w-[104px]"><WeaponPicture weapon={shown} mounts={mounts} width={104} /></span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-[#ece3cf]">{option.label}</span>
                    <span className="block text-[13px] text-[#c7bfae] leading-snug">{option.note}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};
