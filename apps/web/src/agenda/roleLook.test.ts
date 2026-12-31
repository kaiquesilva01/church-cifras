import { describe, expect, it } from 'vitest';
import { guessLook, iconOf, ROLE_ICONS, rolesBySection, sectionOf } from './roleLook';
import type { Role } from './types';

const role = (id: string, over: Partial<Role> = {}): Role => ({
  id,
  name: id,
  createdAt: null,
  createdBy: 'u',
  ...over,
});

describe('guessLook', () => {
  it.each([
    ['ministro', 'voz', 'coroa'],
    ['lider-de-louvor', 'voz', 'coroa'],
    ['vocal', 'voz', 'microfone'],
    ['backing-vocal', 'voz', 'microfone'],
    ['coral', 'voz', 'coral'],
    ['guitarra', 'banda', 'guitarra'],
    ['guitarrista', 'banda', 'guitarra'],
    ['violao', 'banda', 'violao'],
    ['violino', 'banda', 'cordas'],
    ['baixo', 'banda', 'baixo'],
    ['bateria', 'banda', 'bateria'],
    ['teclado', 'banda', 'teclado'],
    ['saxofone', 'banda', 'sopro'],
    ['leitura-biblica', 'banda', 'biblia'],
    ['sonoplastia', 'banda', 'som'],
    ['transmissao', 'banda', 'camera'],
    ['danca', 'banda', 'nota'],
  ])('%s: seção %s, ícone %s', (id, section, icon) => {
    expect(guessLook(id)).toEqual({ section, icon });
  });
});

describe('sectionOf e iconOf', () => {
  it('o que foi escolhido vale mais que o palpite pelo nome', () => {
    const chosen = role('guitarra', { section: 'voz', icon: 'biblia' });
    expect([sectionOf(chosen), iconOf(chosen)]).toEqual(['voz', 'biblia']);
    expect([sectionOf(role('guitarra')), iconOf(role('guitarra'))]).toEqual(['banda', 'guitarra']);
  });
});

describe('rolesBySection', () => {
  it('voz antes de banda, quem lidera na frente e sem seção vazia', () => {
    const groups = rolesBySection([role('guitarra'), role('backing'), role('ministro')]);
    expect(groups.map((g) => [g.label, g.roles.map((r) => r.id)])).toEqual([
      ['Voz & Liderança', ['ministro', 'backing']],
      ['Banda', ['guitarra']],
    ]);
    expect(rolesBySection([role('baixo')]).map((g) => g.section)).toEqual(['banda']);
  });
});

it('todo ícone tem um desenho próprio', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { createElement } = await import('react');
  const { RoleGlyph } = await import('./icons');
  const drawings = ROLE_ICONS.map((icon) =>
    renderToStaticMarkup(createElement(RoleGlyph, { icon })),
  );
  expect(new Set(drawings).size).toBe(ROLE_ICONS.length);
});
