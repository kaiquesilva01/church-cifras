/** Presença por atribuição (RSVP). Toda atribuição nasce `pending`. */
export type AssignmentStatus = 'pending' | 'confirmed' | 'absent';

/** Parte da equipe em que a função aparece. */
export type RoleSection = 'voz' | 'banda';

/** Ícone da função. Os mesmos ids estão na Rule `validRoleLook`. */
export type RoleIconId =
  | 'microfone'
  | 'coroa'
  | 'coral'
  | 'guitarra'
  | 'violao'
  | 'baixo'
  | 'bateria'
  | 'teclado'
  | 'sopro'
  | 'cordas'
  | 'biblia'
  | 'som'
  | 'fone'
  | 'projecao'
  | 'camera'
  | 'luz'
  | 'nota';

/** `ministries/{mid}/roles/{roleId}`. */
export interface Role {
  /** Nome normalizado (minúsculas, sem acento, `-` no lugar de espaço e pontuação). É o id do documento. */
  id: string;
  /** Nome como o admin digitou (1 a 40 caracteres). */
  name: string;
  /** Sem os dois campos (função de antes da #236), o app deduz pelo nome (`roleLook.ts`). */
  section?: RoleSection;
  icon?: RoleIconId;
  /** `null` enquanto o timestamp do servidor está pendente. */
  createdAt: Date | null;
  /** uid de quem criou a função (para as Security Rules). */
  createdBy: string;
}

/** `ministries/{mid}/unavailability/{memberId}_{date}`. */
export interface Unavailability {
  /** `${memberId}_${date}` */
  id: string;
  memberId: string;
  /** YYYY-MM-DD */
  date: string;
  /** Motivo opcional (até 120 caracteres). */
  reason?: string;
  createdAt: Date | null;
  /** uid de quem registrou a indisponibilidade (para as Security Rules). */
  createdBy: string;
}

/** `ministries/{mid}/schedules/{sid}`. A data é imutável depois de criada. */
export interface Schedule {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm */
  time: string;
  createdAt: Date | null;
  /** uid de quem criou a escala (para as Security Rules). */
  createdBy: string;
}

/** `ministries/{mid}/schedules/{sid}/assignments/{memberId}_{roleId}`. */
export interface Assignment {
  /** `${memberId}_${roleId}` */
  id: string;
  memberId: string;
  roleId: string;
  /** Cópias da escala, para a consulta de grupo de "Minha Escala" (ver índices). */
  ministryId: string;
  scheduleId: string;
  date: string;
  status: AssignmentStatus;
  /** Quando a presença foi respondida. Ausente enquanto `pending`. */
  statusAt?: Date;
  createdAt: Date | null;
  /** uid de quem criou a atribuição (para as Security Rules). */
  createdBy: string;
}

/** Campo `roles` de `ministries/{mid}/members/{uid}`: ids de `roles` que a pessoa exerce. */
export interface MemberRoles {
  roles: string[];
}
