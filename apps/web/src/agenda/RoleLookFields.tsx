import { useId } from 'react';
import type { RoleLook } from './agendaApi';
import { RoleGlyph } from './icons';
import { ICON_LABEL, ROLE_ICONS, ROLE_SECTIONS, SECTION_LABEL } from './roleLook';

export interface RoleLookFieldsProps {
  value: RoleLook;
  disabled: boolean;
  onChange: (look: RoleLook) => void;
}

/** Seção e ícone da função: dois grupos de rádio (setas do teclado funcionam). */
export function RoleLookFields({ value, disabled, onChange }: RoleLookFieldsProps) {
  const base = useId();
  return (
    <>
      <fieldset className="funcao-opcoes" disabled={disabled}>
        <legend>Seção</legend>
        <div className="funcao-secoes">
          {ROLE_SECTIONS.map((section) => (
            <label key={section} className="funcao-opcao">
              <input
                type="radio"
                className="sr-only"
                name={`${base}-section`}
                checked={value.section === section}
                onChange={() => onChange({ ...value, section })}
              />
              <span>{SECTION_LABEL[section]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="funcao-opcoes" disabled={disabled}>
        <legend>
          Ícone: <span className="funcao-icone-nome">{ICON_LABEL[value.icon]}</span>
        </legend>
        <div className="funcao-icones">
          {ROLE_ICONS.map((icon) => (
            <label key={icon} className="funcao-opcao" title={ICON_LABEL[icon]}>
              <input
                type="radio"
                className="sr-only"
                name={`${base}-icon`}
                aria-label={ICON_LABEL[icon]}
                checked={value.icon === icon}
                onChange={() => onChange({ ...value, icon })}
              />
              <span>
                <RoleGlyph icon={icon} size={24} />
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
