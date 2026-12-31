import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ConfirmDialog } from '../viewer/ConfirmDialog';
import { initialsOf } from '../ui/initials';
import { TrashIcon } from '../ui/menuIcons';
import type { AgendaApi, MemberEntry } from './agendaApi';
import { EditarFuncaoSheet } from './EditarFuncaoSheet';
import { RoleTile } from './icons';
import { MemberRolesSheet } from './MemberRolesSheet';
import { NovaFuncaoSheet } from './NovaFuncaoSheet';
import { SECTION_LABEL, sectionOf } from './roleLook';
import { roleSummary } from './roles';
import type { Role } from './types';

export interface FuncoesPageProps {
  api: AgendaApi;
  ministryId: string;
  createdBy: string;
  backTo?: string;
}

const DELETE_BODY =
  'Quem já tem essa função marcada continua com ela até você desmarcar. Escalas futuras que a usarem vão precisar de ajuste manual.';
const DELETE_FALLBACK = 'Não foi possível excluir. Tente de novo.';

type Data = { roles: Role[]; members: MemberEntry[] };
type Sheet = 'nova' | { member: MemberEntry } | { role: Role } | null;
type Confirm = { role: Role; opener: HTMLElement | null } | null;

/** Tela Funções: lista de funções, equipe com o resumo de cada pessoa, e as folhas de criação, marcação e exclusão. */
export function FuncoesPage({ api, ministryId, createdBy, backTo = '/' }: FuncoesPageProps) {
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([api.listRoles(ministryId), api.listMembers(ministryId)])
      .then(([roles, members]) => {
        if (active) setData({ roles, members });
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [api, ministryId, attempt]);

  function retry() {
    setLoadError(false);
    setData(null);
    setAttempt((n) => n + 1);
  }

  function reload() {
    setAttempt((n) => n + 1);
  }

  async function confirmDelete() {
    if (!confirm) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.deleteRole(ministryId, confirm.role.id);
      setConfirm(null);
      reload();
    } catch {
      setDeleteError(DELETE_FALLBACK);
    } finally {
      setDeleting(false);
    }
  }

  const roles = data?.roles ?? [];
  const members = data?.members ?? [];
  const existingIds = new Set(roles.map((r) => r.id));

  return (
    <section className="people-screen">
      <Link to={backTo} className="back">
        ‹ Voltar
      </Link>
      <p className="section-eyebrow">Escala</p>
      <h1 className="mn-section-title">Funções</h1>

      {loadError ? (
        <div role="alert" className="error-box">
          <p>Não foi possível carregar. Tente de novo.</p>
          <button type="button" className="btn btn-primary" onClick={retry}>
            Tentar de novo
          </button>
        </div>
      ) : data === null ? (
        <Skeleton />
      ) : (
        <>
          <div className="people-section-head">
            <h2 className="mn-section-title">Funções cadastradas</h2>
            <span className="section-count">{roles.length}</span>
          </div>
          <button
            type="button"
            className="funcao-add"
            onClick={(event) => {
              setSheet('nova');
              setOpener(event.currentTarget);
            }}
          >
            + Nova função
          </button>

          {roles.length === 0 ? (
            <div className="empty-card">
              <p className="empty-card-title">Nenhuma função cadastrada</p>
              <p className="empty-card-text">
                Crie funções como Guitarra, Backing Vocal ou Sonoplastia para escalar a equipe.
              </p>
            </div>
          ) : (
            <ul className="funcao-list">
              {roles.map((role) => (
                <li key={role.id} className="funcao-row">
                  <button
                    type="button"
                    className="funcao-editar"
                    aria-label={`Mudar seção e ícone de ${role.name}`}
                    onClick={(event) => {
                      setSheet({ role });
                      setOpener(event.currentTarget);
                    }}
                  >
                    <RoleTile role={role} />
                    <span className="funcao-editar-texto">
                      <span className="funcao-row-name">{role.name}</span>
                      <span className="funcao-secao">{SECTION_LABEL[sectionOf(role)]}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="funcao-trash"
                    aria-label={`Excluir função ${role.name}`}
                    onClick={(event) => {
                      setDeleteError(null);
                      setConfirm({ role, opener: event.currentTarget });
                    }}
                  >
                    <TrashIcon />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="people-section-head">
            <h2 className="mn-section-title">Equipe</h2>
            <span className="section-count">{members.length}</span>
          </div>
          <ul className="person-list">
            {members.map((member) => {
              const name = member.displayName ?? member.email ?? 'Pessoa';
              const summary = roleSummary(member.roles, roles);
              return (
                <li key={member.uid} className="person-row">
                  <span className="person-row-avatar" aria-hidden="true">
                    {initialsOf(name)}
                  </span>
                  <span className="person-row-text">
                    <span className="person-row-name">{name}</span>
                  </span>
                  <button
                    type="button"
                    className="funcao-summary"
                    aria-label={`Funções de ${name}: ${summary}`}
                    onClick={(event) => {
                      setSheet({ member });
                      setOpener(event.currentTarget);
                    }}
                  >
                    {summary}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {sheet === 'nova' && (
        <NovaFuncaoSheet
          api={api}
          ministryId={ministryId}
          createdBy={createdBy}
          existingIds={existingIds}
          returnTo={opener}
          onClose={() => setSheet(null)}
          onCreated={() => {
            setSheet(null);
            reload();
          }}
        />
      )}

      {sheet !== null && sheet !== 'nova' && 'role' in sheet && (
        <EditarFuncaoSheet
          api={api}
          ministryId={ministryId}
          role={sheet.role}
          returnTo={opener}
          onClose={() => setSheet(null)}
          onSaved={(look) => {
            const { id } = sheet.role;
            // Na hora, sem esperar a releitura: reabrir a função já mostra o que foi salvo.
            setData(
              (prev) =>
                prev && {
                  ...prev,
                  roles: prev.roles.map((r) => (r.id === id ? { ...r, ...look } : r)),
                },
            );
            setSheet(null);
            reload();
          }}
        />
      )}

      {sheet !== null && sheet !== 'nova' && 'member' in sheet && (
        <MemberRolesSheet
          api={api}
          ministryId={ministryId}
          member={sheet.member}
          roles={roles}
          returnTo={opener}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null);
            reload();
          }}
        />
      )}

      {confirm && (
        <ConfirmDialog
          title={`Excluir função "${confirm.role.name}"?`}
          confirmLabel="Excluir"
          busy={deleting}
          error={deleteError}
          opener={confirm.opener}
          onConfirm={() => void confirmDelete()}
          onCancel={() => setConfirm(null)}
        >
          {DELETE_BODY}
        </ConfirmDialog>
      )}
    </section>
  );
}

function Skeleton() {
  return (
    <ul className="person-list" aria-busy="true">
      <li className="sr-only">Carregando…</li>
      {[0, 1, 2].map((i) => (
        <li key={i} className="person-row">
          <span className="skeleton skeleton-avatar" aria-hidden="true" />
          <span className="person-row-text" aria-hidden="true">
            <span className="skeleton skeleton-title" />
            <span className="skeleton skeleton-line" />
          </span>
        </li>
      ))}
    </ul>
  );
}
