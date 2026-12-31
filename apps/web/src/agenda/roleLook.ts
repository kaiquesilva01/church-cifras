import type { Role, RoleIconId, RoleSection } from './types';

export const SECTION_LABEL: Record<RoleSection, string> = {
  voz: 'Voz & Liderança',
  banda: 'Banda',
};
export const ROLE_SECTIONS = Object.keys(SECTION_LABEL) as RoleSection[];

/** Ícones que a função pode ter, na ordem do seletor. Os ids são os que a Rule `validRoleLook` aceita. */
export const ICON_LABEL: Record<RoleIconId, string> = {
  microfone: 'Microfone',
  coroa: 'Coroa',
  coral: 'Coral',
  guitarra: 'Guitarra',
  violao: 'Violão',
  baixo: 'Baixo',
  bateria: 'Bateria',
  teclado: 'Teclado',
  sopro: 'Sopro',
  cordas: 'Violino',
  biblia: 'Bíblia',
  som: 'Mesa de som',
  fone: 'Fone',
  projecao: 'Projeção',
  camera: 'Câmera',
  luz: 'Iluminação',
  nota: 'Nota musical',
};
export const ROLE_ICONS = Object.keys(ICON_LABEL) as RoleIconId[];

export const isRoleSection = (value: unknown): value is RoleSection =>
  typeof value === 'string' && Object.hasOwn(SECTION_LABEL, value);
export const isRoleIcon = (value: unknown): value is RoleIconId =>
  typeof value === 'string' && Object.hasOwn(ICON_LABEL, value);

const LEAD = /(^|-)(ministr[oa]s?|lider|lideres|lideranca|dirigente)(-|$)/;
const VOICE =
  /(^|-)(voz|vozes|vocal|vocais|vocalistas?|back|backs|backing|cantor|cantora|cantores|soprano|contralto|tenor|baritono|coral|coro)(-|$)/;

/** Pelo começo de uma palavra do id (sem acento): `guitarr` pega guitarra e guitarrista. Vale o primeiro. */
const ICON_GUESS: readonly (readonly [RegExp, RoleIconId])[] = [
  [LEAD, 'coroa'],
  [/(^|-)(coral|coro)(-|$)/, 'coral'],
  [VOICE, 'microfone'],
  [/(^|-)guitarr/, 'guitarra'],
  [/(^|-)(viola(o|oes)?|violonistas?|ukulele|cavaquinho|cavaco)(-|$)/, 'violao'],
  [/(^|-)(baix|contrabaix)/, 'baixo'],
  [/(^|-)(bater|percuss|cajon)/, 'bateria'],
  [/(^|-)(teclad|pian|sanfon|acorde)/, 'teclado'],
  [/(^|-)(sax|flaut|tromp|trombon|clarinet|sopro|metais)/, 'sopro'],
  [/(^|-)(violin|violoncel|cello|cordas)/, 'cordas'],
  [/(^|-)(biblia|palavra|pregad|pastor|leitura|oracao)/, 'biblia'],
  [/(^|-)(som|sonoplast|audio|mesa)/, 'som'],
  [/(^|-)(monitor|retorno|produt)/, 'fone'],
  [/(^|-)(projec|projet|slide|telao|letra|midia)/, 'projecao'],
  [/(^|-)(camer|transmiss|video|filmag|foto|live)/, 'camera'],
  [/(^|-)(ilumina|luz)/, 'luz'],
];

/** Seção e ícone pelo nome normalizado: valem para a função criada antes dos campos e como sugestão. */
export function guessLook(id: string): { section: RoleSection; icon: RoleIconId } {
  return {
    section: LEAD.test(id) || VOICE.test(id) ? 'voz' : 'banda',
    icon: ICON_GUESS.find(([pattern]) => pattern.test(id))?.[1] ?? 'nota',
  };
}

type Look = Pick<Role, 'id' | 'section' | 'icon'>;
export const sectionOf = (role: Look): RoleSection => role.section ?? guessLook(role.id).section;
export const iconOf = (role: Look): RoleIconId => role.icon ?? guessLook(role.id).icon;

export interface RoleSectionGroup {
  section: RoleSection;
  label: string;
  roles: Role[];
}

/** As funções por seção, sem as vazias. Quem lidera vem antes; o resto fica na ordem recebida. */
export function rolesBySection(roles: readonly Role[]): RoleSectionGroup[] {
  return ROLE_SECTIONS.map((section) => ({
    section,
    label: SECTION_LABEL[section],
    roles: roles
      .filter((role) => sectionOf(role) === section)
      .sort((a, b) => Number(LEAD.test(b.id)) - Number(LEAD.test(a.id))),
  })).filter((group) => group.roles.length > 0);
}
