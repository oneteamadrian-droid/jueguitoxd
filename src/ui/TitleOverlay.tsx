import React, { useState } from 'react';
import { summarizeAppearance } from '../core/character';
import type { FriendChallenge } from '../core/challenge';
import { dailyKey, formatPlayTime, type Profile } from '../core/profile';
import type { CharacterAppearance, HudRpgSnapshot } from '../core/types';
import { CLASS_MAP, DEFAULT_RPG_CLASS_ID, type RpgClassId } from '../data/classes';
import { EQUIPMENT_RARITY_META, EQUIPMENT_SLOTS, EQUIPMENT_TEMPLATE_MAP } from '../data/equipment';
import { GAME_TITLE } from '../data/gameIdentity';
import { RPG_ATTRIBUTE_IDS, RPG_ATTRIBUTE_META, type RpgAttributeId } from '../data/rpgCore';
import { HeroPreviewCanvas } from './CharacterCustomizer';
import { PWAInstallButton } from './PWAInstallButton';
import { ResumeRunBanner } from './ResumeRunBanner';
import { ClassSelectorPanel } from './rpg/ClassSelectorPanel';
import { ShareSeedButton } from './ShareSeedButton';
import { loadRunSuspendPreview } from '../core/save/runSaveStorage';
import type { RunSavePreview } from '../core/save/runSaveTypes';

interface TitleOverlayProps {
  seed: string;
  bestScore: number;
  challenge: FriendChallenge | null;
  appearance: CharacterAppearance;
  rpg?: HudRpgSnapshot;
  isTouchDevice: boolean;
  onStart: (seed?: string) => void;
  onResumeRun?: () => void;
  onDiscardSave?: () => void;
  onRerollSeed: () => string;
  onSeedChange: (seed: string) => void;
  onOpenCustomizer: () => void;
  onOpenCodex: () => void;
  onOpenMultiplayer: () => void;
  onStartDaily: () => void;
  onAllocateAttribute?: (attr: RpgAttributeId) => void;
  onSelectClass?: (classId: RpgClassId) => void;
  onOpenEquipment?: () => void;
  onOpenBlacksmith?: () => void;
  profile: Profile;
  dailySeedCode: string;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  seed,
  bestScore,
  challenge,
  appearance,
  rpg,
  isTouchDevice,
  onStart,
  onResumeRun,
  onDiscardSave,
  onRerollSeed,
  onSeedChange,
  onOpenCustomizer,
  onOpenCodex,
  onOpenMultiplayer,
  onStartDaily,
  onAllocateAttribute,
  onSelectClass,
  onOpenEquipment,
  onOpenBlacksmith,
  profile,
  dailySeedCode,
}) => {
  const [seedInput, setSeedInput] = useState(seed);
  const [savedRun, setSavedRun] = useState<RunSavePreview | null>(() => loadRunSuspendPreview());
  const eq = rpg?.equipment;
  const baseWpnUid = eq?.equippedGear.base_weapon;
  const baseWpnInst = baseWpnUid ? eq?.gearInventory.find((i) => i.uid === baseWpnUid) : undefined;
  const baseWpnTpl = baseWpnInst ? EQUIPMENT_TEMPLATE_MAP[baseWpnInst.templateId] : undefined;
  const previewWeapon =
    baseWpnTpl && baseWpnTpl.id !== 'starter_base_weapon' && baseWpnTpl.weaponId
      ? baseWpnTpl.weaponId
      : CLASS_MAP[rpg?.selectedClassId ?? DEFAULT_RPG_CLASS_ID].startingWeapon;

  const handleReroll = () => {
    const next = onRerollSeed();
    setSeedInput(next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onStart(seedInput);
  };

  return (
    <div
      data-testid="title-overlay"
      className="fixed inset-0 z-20 flex flex-col items-center justify-start select-none modal-backdrop-scroll y2k-scanlines"
      style={{
        background:
          'radial-gradient(circle at 50% 42%, rgba(28, 26, 30, 0.45) 0%, rgba(10, 11, 14, 0.88) 58%, rgba(6, 6, 9, 0.97) 100%)',
      }}
    >
      <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
      <div className="title-shell my-auto shrink-0">
        {/* Cabecera Brutalista + Y2K Oculta */}
        <div className="title-shell-header title-header-compact">
          {/* Reto de amigo si viene desde enlace compartido */}
          {challenge && (
            <div className="y2k-cut-sm mb-2 bg-[#101116] border border-[#c9973e] px-3.5 py-1.5 text-xs sm:text-sm font-mono text-[#e5dfd2]">
              {challenge.targetScore ? (
                <>
                  RETO // supera{' '}
                  <strong className="font-mono-tabular text-[#c9973e]">
                    {challenge.targetScore.toLocaleString()} pts
                  </strong>
                  {challenge.targetRoom ? ` (Sala ${challenge.targetRoom})` : ''} en semilla{' '}
                  <strong className="font-mono text-[#d92638]">{challenge.seed}</strong>
                </>
              ) : (
                <>
                  SEMILLA COMPARTIDA //{' '}
                  <strong className="font-mono text-[#c9973e]">{challenge.seed}</strong>
                </>
              )}
            </div>
          )}

          <div className="w-full max-w-2xl">
            <div className="flex items-center justify-center gap-3 mb-1.5 landscape-short-hide">
              <span className="h-px flex-1 bg-[#4a4e59]" />
              <span className="y2k-label text-[10px] font-bold text-[#c9973e] whitespace-nowrap">
                ONETEAMADRIAN // SYS.03
              </span>
              <span className="h-px flex-1 bg-[#4a4e59]" />
            </div>

            <h1
              data-testid="game-title"
              className="title-heading-compact font-display font-extrabold uppercase tracking-[0.12em] text-2xl sm:text-3xl md:text-[34px] leading-tight text-[#e5dfd2]"
              style={{
                textWrap: 'balance',
                textShadow: '3px 3px 0 #060609',
              }}
            >
              {GAME_TITLE}
            </h1>

            <div className="mt-2 flex items-center gap-2 landscape-short-hide">
              <span className="h-[2px] w-10 bg-[#d92638]" />
              <span className="h-px flex-1 bg-[#4a4e59]" />
              <span className="h-[2px] w-10 bg-[#d92638]" />
            </div>
          </div>

          <p className="text-xs sm:text-sm text-[#a39e93] max-w-2xl leading-snug mt-2 landscape-short-hide">
            Combate táctico procedural con 5 clases, 15 especializaciones, progresión RPG persistente y 11 jefes de 3 fases.
          </p>
        </div>

        {/* Columna izquierda: Clase + Unidad activa */}
        <div className="title-shell-left gap-2.5">
          {/* Selector compacto de las 5 Clases jugables */}
          <ClassSelectorPanel rpg={rpg} onSelectClass={onSelectClass} />

          {/* Tarjeta compacta del Personaje Personalizable + Progresión RPG Persistente */}
          <div
            data-testid="hero-summary-card"
            className="w-full y2k-frame y2k-frame-reticle p-3 flex flex-col gap-2 text-left title-card-compact"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <HeroPreviewCanvas
                  appearance={appearance}
                  size={68}
                  zoom={1.38}
                  weapon={previewWeapon}
                  classId={rpg?.selectedClassId ?? DEFAULT_RPG_CLASS_ID}
                  className="shrink-0 title-hero-preview"
                />
                <div className="min-w-0">
                  <div className="y2k-label text-[9px] font-bold text-[#c9973e] truncate">
                    UNIDAD ACTIVA // NVL {rpg?.level ?? 1} · {CLASS_MAP[rpg?.selectedClassId ?? DEFAULT_RPG_CLASS_ID].shortName.toUpperCase()}
                  </div>
                  <div className="font-display font-bold text-sm sm:text-base uppercase tracking-wide text-[#e5dfd2] truncate">
                    {summarizeAppearance(appearance)}
                  </div>
                  <div className="text-[11px] font-mono text-[#9b968a] mt-0.5 truncate">
                    {rpg
                      ? `XP ${rpg.xp}/${rpg.xpToNext}${rpg.unspentPoints > 0 ? ` · +${rpg.unspentPoints} ATR` : ''}${rpg.skillPointsAvailable > 0 ? ` · +${rpg.skillPointsAvailable} HAB` : ''}`
                      : 'Casco, dorsal, hombreras y tinta'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                data-testid="open-customizer-button"
                onClick={onOpenCustomizer}
                className="y2k-btn-ghost min-h-[44px] px-3 py-2 border-[#c9973e]/75 font-mono text-xs font-bold uppercase tracking-[0.12em] cursor-pointer whitespace-nowrap shrink-0"
              >
                Personalizar
              </button>
            </div>

            {rpg && (
              <div data-testid="title-rpg-strip" className="grid grid-cols-5 gap-1 pt-1.5 border-t border-[#2c303a] font-mono text-[10px]">
                {RPG_ATTRIBUTE_IDS.map((attrId) => {
                  const meta = RPG_ATTRIBUTE_META[attrId];
                  const val = rpg.attributes[attrId] ?? 0;
                  const canSpend = rpg.unspentPoints > 0 && Boolean(onAllocateAttribute);
                  return (
                    <button
                      key={attrId}
                      type="button"
                      disabled={!canSpend}
                      onClick={() => onAllocateAttribute?.(attrId)}
                      title={canSpend ? `Asignar +1 punto a ${meta.name}` : `${meta.name}: ${meta.summary}`}
                      className={`py-1 px-1 bg-[#0b0c10] border text-center transition-colors ${
                        canSpend
                          ? 'border-[#c9973e] hover:bg-[#1e1a10] cursor-pointer'
                          : 'border-[#2c303a] cursor-default'
                      }`}
                    >
                      <div className="text-[9px] font-bold" style={{ color: meta.accentColor }}>
                        {meta.shortCode}
                      </div>
                      <div className="text-xs font-extrabold text-[#e5dfd2] tabular-nums">
                        {val}
                        {canSpend && <span className="text-[#fde047] ml-0.5">+</span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {eq && (
              <div data-testid="title-equipment-strip" className="pt-1.5 border-t border-[#2c303a] flex items-center justify-between gap-2 font-mono text-[10px]">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex items-center gap-1" title="Estado de las 8 ranuras">
                    {EQUIPMENT_SLOTS.map((slot) => {
                      const uid = eq.equippedGear[slot];
                      const item = uid ? eq.gearInventory.find((g) => g.uid === uid) : undefined;
                      const rar = item ? EQUIPMENT_RARITY_META[item.rarity] : null;
                      return (
                        <span
                          key={slot}
                          className="w-2.5 h-2.5 border inline-block"
                          style={{
                            borderColor: rar ? rar.border : '#3a3e47',
                            backgroundColor: rar ? rar.color : '#0c0d11',
                          }}
                        />
                      );
                    })}
                  </div>
                  <span className="text-[#c7c2b6] truncate">
                    EQUIPO <strong className="text-[#e5dfd2]">{eq.modifiers.equippedCount}/8</strong> · INV{' '}
                    <strong className="text-[#c9973e]">{eq.gearInventory.length}/48</strong>
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {onOpenBlacksmith && (
                    <button
                      type="button"
                      data-testid="open-title-blacksmith-button"
                      onClick={onOpenBlacksmith}
                      className="y2k-cut-sm min-h-[44px] px-2.5 py-1 border border-[#fb923c]/80 bg-[#22140a] hover:bg-[#331c0e] text-[#fb923c] font-bold uppercase tracking-wider cursor-pointer shrink-0"
                    >
                      ⚒ HERRERO
                    </button>
                  )}
                  {onOpenEquipment && (
                    <button
                      type="button"
                      data-testid="open-title-equipment-button"
                      onClick={onOpenEquipment}
                      className="y2k-cut-sm min-h-[44px] px-2.5 py-1 border border-[#2ea893]/80 bg-[#0d1917] hover:bg-[#132925] text-[#34d399] font-bold uppercase tracking-wider cursor-pointer shrink-0"
                    >
                      ⛨ EQUIPO [8]
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Columna derecha: Acciones principales (Jugar, Multijugador, Reto diario, Semilla, Códice) */}
        <div className="title-shell-right gap-2">
          {savedRun && onResumeRun && (
            <ResumeRunBanner
              preview={savedRun}
              onResume={onResumeRun}
              onDiscard={() => {
                onDiscardSave?.();
                setSavedRun(null);
              }}
            />
          )}
          <form onSubmit={handleSubmit} className="w-full flex flex-col gap-2">
            <button
              type="submit"
              data-testid="play-button"
              className="y2k-btn-primary title-cta-primary w-full min-h-[50px] px-3 font-display font-bold text-lg uppercase tracking-[0.16em] cursor-pointer flex flex-col items-center justify-center leading-tight"
            >
              <span>{challenge ? 'Aceptar Reto y Jugar' : 'Iniciar Partida'}</span>
              {!challenge && (
                <span className="text-[10px] font-mono font-bold tracking-[0.14em] opacity-90">
                  CIUDAD-HUB · CAMPAÑA 5 ACTOS
                </span>
              )}
            </button>

            <button
              type="button"
              data-testid="multiplayer-button"
              onClick={onOpenMultiplayer}
              className="y2k-btn-ghost title-cta-secondary w-full min-h-[46px] px-3 border-[#2ea893]/80 hover:border-[#2ea893] font-display font-bold text-base uppercase tracking-[0.12em] cursor-pointer flex flex-wrap items-center justify-center gap-x-1.5 leading-tight"
            >
              <span>Multijugador</span>
              <span className="text-[11px] font-mono font-bold tracking-wider text-[#2ea893] normal-case">
                · hasta 4 · LAN / Online
              </span>
            </button>

            <button
              type="button"
              data-testid="daily-button"
              onClick={onStartDaily}
              className="y2k-btn-ghost title-cta-secondary w-full min-h-[46px] px-3 border-[#c9973e]/80 hover:border-[#c9973e] font-display font-bold text-base uppercase tracking-[0.12em] cursor-pointer flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 leading-tight"
            >
              <span>Reto diario</span>
              <span className="text-[11px] font-mono font-bold tracking-wider text-[#c9973e] normal-case">
                {dailySeedCode}
                {profile.daily[dailyKey()] ? ` · mejor: ${profile.daily[dailyKey()].toLocaleString()}` : ' · hoy'}
              </span>
            </button>

            {profile.runs > 0 && (
              <div data-testid="profile-row" className="grid grid-cols-4 gap-1 text-center text-[10px] font-mono uppercase tracking-wider text-[#9b968a]">
                <div className="bg-[#0a0b0e] border border-[#3a3e47] py-1">
                  <div className="text-[#e5dfd2] text-xs font-bold font-mono-tabular">{profile.runs}</div>partidas
                </div>
                <div className="bg-[#0a0b0e] border border-[#3a3e47] py-1">
                  <div className="text-[#e5dfd2] text-xs font-bold font-mono-tabular">E{profile.bestStage}·{profile.bestRoom}</div>mejor
                </div>
                <div className="bg-[#0a0b0e] border border-[#3a3e47] py-1">
                  <div className="text-[#e5dfd2] text-xs font-bold font-mono-tabular">{profile.kills.toLocaleString()}</div>bajas
                </div>
                <div className="bg-[#0a0b0e] border border-[#3a3e47] py-1">
                  <div className="text-[#e5dfd2] text-xs font-bold font-mono-tabular">{formatPlayTime(profile.playSeconds)}</div>jugado
                </div>
              </div>
            )}

            <div className="y2k-cut-sm flex items-center gap-2 bg-[#0c0d11] border border-[#4a4e59] px-2.5 py-1">
              <label htmlFor="seed-field" className="y2k-label text-[10px] font-bold text-[#9b968a] shrink-0">
                SEMILLA //
              </label>
              <input
                id="seed-field"
                type="text"
                value={seedInput}
                maxLength={12}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  setSeedInput(val);
                  onSeedChange(val);
                }}
                className="flex-1 bg-transparent font-mono text-sm font-bold text-[#e5dfd2] tracking-[0.16em] focus:outline-none min-w-0"
                aria-label="Semilla de mazmorra"
              />
              <button
                type="button"
                onClick={handleReroll}
                className="y2k-cut-sm min-h-[38px] px-2.5 bg-[#191b21] hover:bg-[#262932] border border-[#5a5f6b] text-[10px] font-mono font-bold uppercase tracking-wider text-[#e5dfd2] transition-colors cursor-pointer shrink-0"
              >
                Cambiar
              </button>
            </div>
          </form>

          {/* Botones de Códice, compartir e instalar app + récord */}
          <div className="w-full flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              data-testid="open-codex-button"
              onClick={onOpenCodex}
              className="y2k-btn-ghost min-h-[44px] px-3.5 py-1.5 border-[#c9973e]/80 font-mono text-xs font-bold uppercase tracking-[0.12em] cursor-pointer"
            >
              ◈ Códice
            </button>
            <ShareSeedButton seed={seedInput} label="Compartir" />
            <PWAInstallButton />
            {bestScore > 0 && (
              <div className="y2k-cut-sm min-h-[44px] px-3 py-1.5 flex items-center bg-[#0e1015] border border-[#4a4e59] text-xs font-mono-tabular uppercase tracking-wider text-[#c9973e]">
                RÉCORD // <span className="font-bold text-[#e5dfd2] ml-1">{bestScore.toLocaleString()}</span>
              </div>
            )}
          </div>
        </div>

        {/* Controles compactos */}
        <div className="title-shell-footer landscape-short-hide">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] font-mono text-[#9b968a]">
            {isTouchDevice ? (
              <>
                <span><strong className="text-[#e5dfd2]">Izq.</strong> Mover</span>
                <span>/</span>
                <span><strong className="text-[#e5dfd2]">Der.</strong> Disparar</span>
                <span>/</span>
                <span><strong className="text-[#d92638]">Espada</strong> 0 MP</span>
                <span>/</span>
                <span><strong className="text-[#c9973e]">Pulso</strong> Rompebalas</span>
              </>
            ) : (
              <>
                <span><strong className="text-[#e5dfd2]">WASD</strong> Mover</span>
                <span>/</span>
                <span><strong className="text-[#e5dfd2]">Clic Izq.</strong> Disparar</span>
                <span>/</span>
                <span><strong className="text-[#d92638]">Clic Der./E</strong> Espada</span>
                <span>/</span>
                <span><strong className="text-[#c9973e]">Q</strong> Hab. Clase</span>
                <span>/</span>
                <span><strong className="text-[#c9973e]">C</strong> Pulso</span>
                <span>/</span>
                <span><strong className="text-[#e5dfd2]">Espacio</strong> Dash</span>
                <span>/</span>
                <span><strong className="text-[#e5dfd2]">1-2/V</strong> Armas</span>
              </>
            )}
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};
