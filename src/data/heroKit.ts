/**
 * Everything Tres can wear over the five original choices, and the parts that go on a weapon.
 * It travels inside `CharacterAppearance.kit`, so saves, co-op seats and menus carry it for free.
 * Names come from the front: nothing here belongs to another saga. Pure static data.
 */
import type { BackGearStyle, HelmetStyle, ShoulderStyle } from '../core/types';

export type HeadPiece = HelmetStyle | 'gasmask' | 'crew' | 'bell' | 'brim' | 'wrapped';
export type BackPiece = BackGearStyle | 'bedroll' | 'shovel' | 'beltbox' | 'stretcher' | 'lantern';
export type ShoulderPiece = ShoulderStyle | 'fur' | 'rope' | 'shield' | 'bare';
export type ChestPiece = 'line' | 'vest' | 'tunic' | 'bands' | 'apron' | 'bandolier' | 'welded';
export type LegPiece = 'line' | 'waders' | 'puttees' | 'greaves' | 'skirt';
export type BeltPiece = 'line' | 'grenades' | 'tags' | 'tools' | 'canteen';
export type PaintMark = 'none' | 'three' | 'stripe' | 'bell' | 'key' | 'gear' | 'wave' | 'tally' | 'cross';
export type Camouflage = 'plain' | 'bands' | 'splinter' | 'blotch' | 'mud' | 'snow' | 'checks';
export type WearLevel = 'issue' | 'used' | 'battered' | 'burnt';

export type MuzzlePart = 'none' | 'bayonet' | 'quiet' | 'brake';
export type UnderPart = 'none' | 'bipod' | 'grip' | 'lamp';
export type MagazinePart = 'none' | 'drum' | 'short' | 'taped';

export interface HeroKit {
  readonly head: HeadPiece;
  readonly back: BackPiece;
  readonly shoulders: ShoulderPiece;
  readonly chest: ChestPiece;
  readonly legs: LegPiece;
  readonly belt: BeltPiece;
  /** Second colour: cloth, second row of plates, camouflage. */
  readonly second: string;
  readonly camo: Camouflage;
  readonly mark: PaintMark;
  readonly wear: WearLevel;
  readonly muzzle: MuzzlePart;
  readonly under: UnderPart;
  readonly magazine: MagazinePart;
}

export type KitPartKey = Exclude<keyof HeroKit, 'second'>;

export interface KitOption<T extends string = string> {
  readonly id: T;
  readonly label: string;
  /** Where it comes from, or what it does when it is a weapon part. */
  readonly note: string;
  /** Closest original piece, for whoever only knows the five first choices. */
  readonly like?: string;
}

export const HEAD_OPTIONS: readonly KitOption<HeadPiece>[] = [
  { id: 'spartan', label: 'Casco de dique', note: 'El que reparten en el Muro. Pesa más por la tarde.' },
  { id: 'reaper', label: 'Capucha de trinchera', note: 'Lona encerada sobre el casco. No suena con la lluvia.' },
  { id: 'cyber', label: 'Escafandra de zapa', note: 'Un ojo de buey y aire para seis minutos.' },
  { id: 'knight', label: 'Visera de vigía', note: 'Ranura en cruz. Se ve poco, se aguanta mucho.' },
  { id: 'oni', label: 'Careta de asalto', note: 'Chapa remachada y malla en la boca, contra las esquirlas.' },
  { id: 'gasmask', label: 'Máscara de pozo', note: 'Dos cristales y un filtro. El filtro caducó hace años.', like: 'cyber' },
  { id: 'crew', label: 'Casco de tripulante', note: 'Cuero acolchado y gafas. Venía dentro de un carro.', like: 'reaper' },
  { id: 'bell', label: 'Campana', note: 'Acero de asedio. Cuando le dan, se oye en toda la zanja.', like: 'knight' },
  { id: 'brim', label: 'Casco de ala', note: 'Tapa los hombros de lo que cae de arriba.', like: 'spartan' },
  { id: 'wrapped', label: 'Vendas', note: 'Mara apretó de más. Dejó libre lo que hacía falta.', like: 'reaper' },
];

export const BACK_OPTIONS: readonly KitOption<BackPiece>[] = [
  { id: 'jetpack', label: 'Bombonas', note: 'Dos cilindros de aire a presión.' },
  { id: 'cape', label: 'Capote', note: 'Sirve de manta, de camilla y de despedida.' },
  { id: 'katana', label: 'Machetes cruzados', note: 'De abrir maleza, cuando había maleza.' },
  { id: 'halo_ring', label: 'Bobina de cable', note: 'Trescientos metros de línea para hablar con nadie.' },
  { id: 'core', label: 'Radio de campaña', note: 'Una caja, una aleta y una luz que no se apaga.' },
  { id: 'bedroll', label: 'Petate', note: 'Todo lo que tienes, enrollado.', like: 'core' },
  { id: 'shovel', label: 'Pala y pico', note: 'Para entrar y para enterrar.', like: 'katana' },
  { id: 'beltbox', label: 'Caja de cinta', note: 'Cuatrocientas balas que nadie ha contado bien.', like: 'jetpack' },
  { id: 'stretcher', label: 'Camilla plegada', note: 'Siempre se lleva. Casi nunca llega.', like: 'katana' },
  { id: 'lantern', label: 'Farol de guardia', note: 'Aceite para una noche. Las noches son más largas.', like: 'core' },
];

export const SHOULDER_PIECES: readonly KitOption<ShoulderPiece>[] = [
  { id: 'heavy', label: 'Placa remachada', note: 'Doble chapa con faldón.' },
  { id: 'scarf', label: 'Bufanda de lana', note: 'Tejida por alguien que esperaba.' },
  { id: 'spiked', label: 'Alambre de espino', note: 'Enrollado sobre la chapa. Nadie te da la mano.' },
  { id: 'sleek', label: 'Hombrera lisa', note: 'La de instrucción.' },
  { id: 'fur', label: 'Zalea', note: 'Piel de oveja del último invierno.', like: 'scarf' },
  { id: 'rope', label: 'Soga al hombro', note: 'Doce metros. Aguanta a dos.', like: 'scarf' },
  { id: 'shield', label: 'Escudete', note: 'Un solo lado, el que se enseña al enemigo.', like: 'heavy' },
  { id: 'bare', label: 'Sin placas', note: 'Tela y nada más.', like: 'sleek' },
];

export const CHEST_OPTIONS: readonly KitOption<ChestPiece>[] = [
  { id: 'line', label: 'Peto de línea', note: 'La plancha de reglamento.' },
  { id: 'vest', label: 'Chaleco de carga', note: 'Seis bolsillos, todos llenos.' },
  { id: 'tunic', label: 'Guerrera', note: 'Paño grueso con botones de latón.' },
  { id: 'bands', label: 'Láminas', note: 'Tiras de acero que se mueven contigo.' },
  { id: 'apron', label: 'Mandil de cuero', note: 'De la Forja. Huele a Korvus.' },
  { id: 'bandolier', label: 'Cananas cruzadas', note: 'Latón en equis sobre el pecho.' },
  { id: 'welded', label: 'Coraza soldada', note: 'Tres chapas de compuerta y mala soldadura.' },
];

export const LEG_OPTIONS: readonly KitOption<LegPiece>[] = [
  { id: 'line', label: 'Botas de dique', note: 'Suela de clavos.' },
  { id: 'waders', label: 'Botas de agua', note: 'Goma hasta el muslo.' },
  { id: 'puttees', label: 'Vendas de marcha', note: 'Vuelta sobre vuelta, como enseñó Reyes.' },
  { id: 'greaves', label: 'Grebas', note: 'Chapa hasta la rodilla.' },
  { id: 'skirt', label: 'Faldón blindado', note: 'Placas colgadas del cinturón.' },
];

export const BELT_OPTIONS: readonly KitOption<BeltPiece>[] = [
  { id: 'line', label: 'Cinturón de línea', note: 'Hebilla y una bolsa.' },
  { id: 'grenades', label: 'Granadas de palo', note: 'De ejercicio. Casi todas.' },
  { id: 'tags', label: 'Chapas', note: 'Las que alguien tenía que devolver.' },
  { id: 'tools', label: 'Herramientas', note: 'Llave, alicate y martillo.' },
  { id: 'canteen', label: 'Cantimplora', note: 'Abollada por el lado bueno.' },
];

export const MARK_OPTIONS: readonly KitOption<PaintMark>[] = [
  { id: 'none', label: 'Sin marca', note: 'Nada que leer.' },
  { id: 'three', label: 'El tres', note: 'Tu número, a brocha.' },
  { id: 'stripe', label: 'Franja', note: 'De arriba abajo, para que no te disparen los tuyos.' },
  { id: 'bell', label: 'La campana', note: 'La de Amarra.' },
  { id: 'key', label: 'La llave', note: 'De una puerta que ya no está.' },
  { id: 'gear', label: 'El engranaje', note: 'Gente de la Forja.' },
  { id: 'wave', label: 'La marea', note: 'Tres olas. En la costa lo entienden.' },
  { id: 'tally', label: 'Las cuentas', note: 'Cuatro rayas y una que las cruza.' },
  { id: 'cross', label: 'La cruz', note: 'De enfermería. Mara te miró raro.' },
];

export const CAMO_OPTIONS: readonly KitOption<Camouflage>[] = [
  { id: 'plain', label: 'Liso', note: 'Un solo color.' },
  { id: 'bands', label: 'Bandas', note: 'Brocha ancha, en diagonal.' },
  { id: 'splinter', label: 'Astillas', note: 'Cortes rectos, de taller.' },
  { id: 'blotch', label: 'Manchas', note: 'A trapo.' },
  { id: 'mud', label: 'Barro', note: 'Sube desde los pies.' },
  { id: 'snow', label: 'Cal', note: 'Encalado por arriba, para la nieve.' },
  { id: 'checks', label: 'Ajedrez', note: 'Marcas de obra.' },
];

export const WEAR_OPTIONS: readonly KitOption<WearLevel>[] = [
  { id: 'issue', label: 'De almacén', note: 'Todavía huele a grasa.' },
  { id: 'used', label: 'Usado', note: 'Cantos vistos.' },
  { id: 'battered', label: 'Castigado', note: 'Golpes, óxido y un remiendo.' },
  { id: 'burnt', label: 'Quemado', note: 'Hollín hasta el pecho.' },
];

export const MUZZLE_OPTIONS: readonly KitOption<MuzzlePart>[] = [
  { id: 'none', label: 'Boca limpia', note: 'El arma como viene.' },
  { id: 'bayonet', label: 'Bayoneta calada', note: '[F] pega un 35 % más y llega más lejos. Matar con ella mete 2 balas en el cargador. Tus disparos llegan un 15 % menos.' },
  { id: 'quiet', label: 'Apagallamas', note: 'Tras 1,2 s sin disparar, el primer tiro hace un 50 % más. Dispara un 10 % más lento.' },
  { id: 'brake', label: 'Freno de boca', note: 'El arma empuja menos y se calienta un 35 % menos. Cada tiro hace un 8 % menos.' },
];

export const UNDER_OPTIONS: readonly KitOption<UnderPart>[] = [
  { id: 'none', label: 'Sin nada', note: 'Menos peso, menos ayuda.' },
  { id: 'bipod', label: 'Bípode', note: 'Quieto medio segundo, haces un 25 % más. En marcha, un 8 % menos.' },
  { id: 'grip', label: 'Empuñadura', note: 'Disparar ya no te frena. Recargar cuesta un 10 % más.' },
  { id: 'lamp', label: 'Linterna de carburo', note: 'Lo que hieres a menos de 220 pasos queda señalado para todos. El arma se calienta un 20 % más.' },
];

export const MAGAZINE_OPTIONS: readonly KitOption<MagazinePart>[] = [
  { id: 'none', label: 'Cargador de serie', note: 'Lo que cabe, cabe.' },
  { id: 'drum', label: 'Tambor', note: '60 % más de balas. Recargar cuesta un 30 % más. En armas de energía, un 25 % menos de calor.' },
  { id: 'short', label: 'Peine corto', note: 'Un tercio menos de balas y recarga un 40 % más rápida.' },
  { id: 'taped', label: 'Cargadores atados', note: 'Una recarga de cada dos tarda la mitad. La otra tarda un 15 % más.' },
];

export const KIT_OPTIONS: Readonly<Record<KitPartKey, readonly KitOption[]>> = {
  head: HEAD_OPTIONS,
  back: BACK_OPTIONS,
  shoulders: SHOULDER_PIECES,
  chest: CHEST_OPTIONS,
  legs: LEG_OPTIONS,
  belt: BELT_OPTIONS,
  camo: CAMO_OPTIONS,
  mark: MARK_OPTIONS,
  wear: WEAR_OPTIONS,
  muzzle: MUZZLE_OPTIONS,
  under: UNDER_OPTIONS,
  magazine: MAGAZINE_OPTIONS,
};

/** Every so many deaths a notch is cut on the weapon, up to two fives. */
export const NOTCH_RULES = { killsPerNotch: 25, maxNotches: 10 } as const;

export interface KitSwatch {
  readonly id: string;
  readonly label: string;
  readonly hex: string;
}

/** Paints of the front, for the second colour. */
export const SECOND_SWATCHES: readonly KitSwatch[] = [
  { id: 'steel', label: 'Acero', hex: '#6f7a88' },
  { id: 'bone', label: 'Hueso', hex: '#b9ad93' },
  { id: 'khaki', label: 'Caqui', hex: '#8f8257' },
  { id: 'olive', label: 'Oliva', hex: '#66713f' },
  { id: 'moss', label: 'Musgo', hex: '#4f6b52' },
  { id: 'rust', label: 'Óxido', hex: '#96573a' },
  { id: 'brick', label: 'Ladrillo', hex: '#8a4038' },
  { id: 'mustard', label: 'Mostaza', hex: '#b58a35' },
  { id: 'navy', label: 'Marino', hex: '#40587a' },
  { id: 'soot', label: 'Hollín', hex: '#3f434a' },
];
