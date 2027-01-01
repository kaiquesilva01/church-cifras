import { useMemo, useState } from 'react';
import {
  collapseRepeats,
  type ClassifiedLine,
  composeCifraText,
  KEY_OPTIONS,
  parseKey,
  removeCapo,
  resolveShapeKey,
  type CifraClubCandidate,
} from '@cifras/chords';
import type { CatalogApi } from '../../catalog/catalogApi';
import { MAX_TEXT, validateArtist, validateTitle } from '../../catalog/songText';
import { parseStoredText } from '../../viewer/textCifra';
import { decisionBanner } from '../decisionCopy';
import { saveCifraClubText, type SaveOutcome } from './save';
import { CifraEditorDialog } from './CifraEditorDialog';
import { useCifraClubLookup } from './useCifraClubLookup';
import type { ImportedPage } from './useCifraClubSearch';

const PARTIAL_MESSAGE = 'Algumas informações não vieram da página: confira título, cantor e tom.';
const PREVIEW_LINES = 3;

function composeFrom(page: ImportedPage, body: ClassifiedLine[], keepCapo: boolean) {
  return composeCifraText({
    tone: page.tone,
    key: page.key,
    capo: page.capo,
    lines: body,
    keepCapo,
  });
}

export interface SavedCifra {
  songId: string;
  key: string;
}

interface Props {
  api: CatalogApi;
  page: ImportedPage;
  candidate: CifraClubCandidate;
  partial: boolean;
  onSaved?: (saved: SavedCifra) => void;
  /** Volta à lista de candidatos (sem perder a busca). */
  onBack?: () => void;
}

/** Formulário da aba Buscar (§4 "Formulário", D4, D5, D6, D23): título, cantor, tom, capotraste e prévia. */
export function CifraClubForm({ api, page, candidate, partial, onSaved, onBack }: Props) {
  // Linhas com as estrofes repetidas colapsadas: a versão que se exibe e se grava (D3).
  const body = useMemo(() => collapseRepeats(page.lines).lines, [page]);
  const composeFor = (keepCapo: boolean) => composeFrom(page, body, keepCapo);

  // Informações que não dependem do toggle: suposição, tom das formas e tom soante.
  const info = useMemo(() => {
    const shape = resolveShapeKey(page.tone, page.key);
    const real =
      shape && page.capo !== null
        ? removeCapo({ capo: page.capo, shapeKey: shape.shapeKey, lines: body })
        : null;
    return {
      shapeName: shape?.shapeKey.name ?? null,
      shapeAssumed: shape?.assumed ?? false,
      realName: real?.key.name ?? null,
      capoRemovable: composeFrom(page, body, true).capoRemovable,
    };
  }, [page, body]);

  const [title, setTitle] = useState(candidate.title);
  const [artist, setArtist] = useState(candidate.artist);
  const [keepCapo, setKeepCapo] = useState(true);
  const [{ keyName, text }, setComposed] = useState(() => {
    const first = composeFor(true);
    return { keyName: first.key?.name ?? '', text: first.text };
  });
  const [minor, setMinor] = useState(() => parseKey(keyName)?.minor ?? false);
  // `edited`: o texto foi editado na tela cheia e não é mais o canônico do toggle atual.
  // `pendingCapo`: troca de capotraste esperando a confirmação da pessoa (não recompõe ainda).
  const [edited, setEdited] = useState(false);
  const [pendingCapo, setPendingCapo] = useState<boolean | null>(null);
  const [editing, setEditing] = useState(false);
  // Callback ref em estado (e não useRef lido no render): o diálogo recebe o botão que o abriu.
  const [editButton, setEditButton] = useState<HTMLButtonElement | null>(null);
  const [saving, setSaving] = useState(false);
  const [outcome, setOutcome] = useState<SaveOutcome | null>(null);

  const titleError = validateTitle(title);
  const artistError = validateArtist(artist);
  const keyError = keyName ? null : 'Escolha o tom.';
  const valid = !titleError && !artistError && !keyError;

  const lookup = useCifraClubLookup(
    api,
    valid ? { title: title.trim(), artist: artist.trim(), key: keyName } : null,
  );
  const decision = lookup.state.status === 'done' ? lookup.state.decision : null;
  const lookingUp = lookup.state.status === 'checking';
  const banner = decision
    ? decisionBanner(decision, { keyLabel: keyName, blockedKey: keyName })
    : null;
  const keys = minor ? KEY_OPTIONS.minor : KEY_OPTIONS.major;
  const buttonLabel =
    decision === 'add-key'
      ? `Adicionar tom ${keyName}`
      : decision === 'replace-generated'
        ? `Substituir tom ${keyName}`
        : 'Salvar cifra';
  const disabled = !valid || saving || lookingUp || decision === null || decision === 'blocked';

  // Toggle: recompõe o tom e o texto a partir da página (D5, D6). Se a pessoa editou o texto,
  // a troca espera confirmação (pendingCapo): só então a edição é substituída.
  const applyCapo = (keep: boolean) => {
    const next = composeFor(keep);
    setKeepCapo(keep);
    setComposed({ keyName: next.key?.name ?? '', text: next.text });
    setEdited(false);
    setPendingCapo(null);
  };
  const chooseCapo = (keep: boolean) => {
    if (keep === keepCapo) {
      setPendingCapo(null);
      return;
    }
    if (edited) {
      setPendingCapo(keep);
      return;
    }
    applyCapo(keep);
  };

  const onSave = async () => {
    setSaving(true);
    setOutcome(null);
    const result = await saveCifraClubText(api, { title, artist, keyName, text });
    setSaving(false);
    if (result.status === 'saved') {
      onSaved?.({ songId: result.songId, key: result.key });
      return;
    }
    setOutcome(result);
  };

  // Prévia só do corpo: as linhas Tom:/Capotraste: do cabeçalho não aparecem.
  const preview = parseStoredText(text)
    .lines.slice(0, PREVIEW_LINES)
    .map((l) => l.text)
    .join('\n');

  const capoConfirm = pendingCapo !== null && (
    <div role="status" className="banner banner-warn">
      <p>Trocar agora substitui o texto editado por uma nova versão gerada a partir da página.</p>
      <button type="button" className="btn" onClick={() => setPendingCapo(null)}>
        Cancelar
      </button>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => {
          if (pendingCapo !== null) applyCapo(pendingCapo);
        }}
      >
        Trocar mesmo assim
      </button>
    </div>
  );

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled) void onSave();
      }}
    >
      {onBack && (
        <button type="button" className="link-btn" onClick={onBack}>
          ‹ Voltar à lista
        </button>
      )}
      <div className="field-head">
        <span className="badge">· lido do Cifra Club</span>
      </div>

      {partial && (
        <p role="status" className="banner banner-warn">
          {PARTIAL_MESSAGE}
        </p>
      )}

      <div className="field">
        <label htmlFor="cc-title">Música</label>
        <input
          id="cc-title"
          className="input"
          value={title}
          maxLength={MAX_TEXT}
          aria-invalid={titleError ? true : undefined}
          onChange={(e) => setTitle(e.target.value)}
        />
        {titleError && <p className="field-error">{titleError}</p>}
      </div>

      <div className="field">
        <label htmlFor="cc-artist">Cantor</label>
        <input
          id="cc-artist"
          className="input"
          value={artist}
          maxLength={MAX_TEXT}
          aria-invalid={artistError ? true : undefined}
          onChange={(e) => setArtist(e.target.value)}
        />
        {artistError && <p className="field-error">{artistError}</p>}
      </div>

      <div className="field">
        <label htmlFor="cc-key">Tom</label>
        <div className="key-row">
          <select
            id="cc-key"
            className="input"
            value={keyName}
            onChange={(e) => {
              setComposed((c) => ({ ...c, keyName: e.target.value }));
              setMinor(parseKey(e.target.value)?.minor ?? minor);
            }}
          >
            <option value="">Escolha…</option>
            {keys.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
          <div role="group" aria-label="Modo do tom" className="mode">
            {[
              { label: 'Maior', value: false },
              { label: 'Menor', value: true },
            ].map((mode) => (
              <button
                key={mode.label}
                type="button"
                className="btn"
                aria-pressed={minor === mode.value}
                onClick={() => {
                  if (minor === mode.value) return;
                  setMinor(mode.value);
                  setComposed((c) => ({ ...c, keyName: '' }));
                }}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>
        {keyError && <p className="field-error">{keyError}</p>}
      </div>

      {page.capo !== null && (
        <div className="field">
          <div className="field-head">
            <span>Capotraste: {page.capo}</span>
          </div>
          <div role="group" aria-label="Capotraste" className="mode">
            <button
              type="button"
              className="btn"
              aria-pressed={keepCapo}
              onClick={() => chooseCapo(true)}
            >
              Manter
            </button>
            <button
              type="button"
              className="btn"
              aria-pressed={!keepCapo}
              disabled={!info.capoRemovable}
              onClick={() => chooseCapo(false)}
            >
              Remover
            </button>
          </div>
          {info.shapeAssumed && info.shapeName && (
            <p className="muted">O tom das formas veio do cabeçalho: {info.shapeName}.</p>
          )}
        </div>
      )}

      <div className="field">
        <pre className="muted input--mono">{preview}</pre>
        <button
          ref={setEditButton}
          type="button"
          className="link-btn"
          onClick={() => setEditing(true)}
        >
          Editar texto completo
        </button>
      </div>

      {/* Com a tela cheia aberta, o aviso de troca aparece dentro dela (não duplicado aqui). */}
      {!editing && capoConfirm}

      {banner && (
        <p role="status" className="banner banner-warn">
          {banner}
        </p>
      )}
      {lookup.state.status === 'error' && (
        <div role="alert" className="error">
          <p>Não foi possível verificar a música.</p>
          <button type="button" className="link-btn" onClick={lookup.retry}>
            Tentar de novo
          </button>
        </div>
      )}
      {outcome?.status === 'blocked' && (
        <p role="alert" className="error">
          {decisionBanner('blocked', { keyLabel: keyName, blockedKey: keyName })}
        </p>
      )}
      {outcome?.status === 'invalid' && (
        <p role="alert" className="error">
          {outcome.message}
        </p>
      )}
      {outcome?.status === 'conflict' && (
        <p role="alert" className="error">
          Esse tom acabou de ser salvo por outra pessoa.
        </p>
      )}
      {outcome?.status === 'failed' && (
        <p role="alert" className="error">
          Não foi possível salvar. Tente de novo.
        </p>
      )}

      <div className="sticky-bar">
        <button type="submit" className="btn btn-primary btn-block" disabled={disabled}>
          {saving ? 'Salvando…' : lookingUp ? 'Verificando…' : buttonLabel}
        </button>
      </div>

      {editing && (
        <CifraEditorDialog
          text={text}
          capo={page.capo}
          keepCapo={keepCapo}
          capoRemovable={info.capoRemovable}
          shapeKeyName={info.shapeName}
          realKeyName={info.realName}
          onKeepCapo={chooseCapo}
          pendingCapo={pendingCapo}
          onConfirmCapo={() => {
            if (pendingCapo !== null) applyCapo(pendingCapo);
          }}
          onCancelCapo={() => setPendingCapo(null)}
          opener={editButton}
          onUse={(next) => {
            setComposed((c) => ({ ...c, text: next }));
            setEdited(next !== composeFor(keepCapo).text);
            setEditing(false);
          }}
          onClose={() => setEditing(false)}
        />
      )}
    </form>
  );
}
