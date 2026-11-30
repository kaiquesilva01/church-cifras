// BPM na cifra e botão do metrônomo (#159). Cobre só UI e estado.
//
// Não cobre, por não serem verificáveis em CI: o áudio do clique (acento no tempo 1, agendamento
// no relógio do AudioContext, volume), a luz de 12 px no tempo, o comportamento com o Pad ligado,
// a chave de silêncio do iPhone e a tela bloqueada. Esses ficam no roteiro manual de teste no
// celular (docs/superpowers/plans/2026-11-30-159-metronomo-cifra.md, "Roteiro de teste no celular").

import { chip, expect, shot, signInAs, test } from './fixtures/app';
import { seedSong } from './fixtures/emulator';
import { lettersTag } from './fixtures/names';

const LIGAR = { name: 'Ligar metrônomo', exact: true };
const PARAR = { name: 'Parar metrônomo', exact: true };

test('membro liga e desliga o metrônomo de uma música com BPM', async ({ page }, testInfo) => {
  const tag = lettersTag();
  const song = await seedSong(`Com Andamento ${tag}`, `Cantor Teste ${tag}`, [{ key: 'C' }], {
    bpm: 120,
  });
  await signInAs(page, 'member');
  await page.goto(`/musicas/${song.id}`);
  await expect(page.getByRole('heading', { name: song.title })).toBeVisible();

  await expect(page.getByText('120 BPM', { exact: true })).toBeVisible();
  const botao = page.getByRole('button', LIGAR);
  await expect(botao).toHaveAttribute('aria-pressed', 'false');
  await shot(page, testInfo, 'bpm-1-membro-cifra-com-bpm');

  await botao.click();
  await expect(page.getByRole('button', PARAR)).toHaveAttribute('aria-pressed', 'true');
  await shot(page, testInfo, 'bpm-2-metronomo-ligado');

  await page.getByRole('button', PARAR).click();
  await expect(page.getByRole('button', LIGAR)).toHaveAttribute('aria-pressed', 'false');
});

test('membro não vê pílula de BPM nem botão do metrônomo sem andamento', async ({
  page,
}, testInfo) => {
  const tag = lettersTag();
  const song = await seedSong(`Sem Andamento ${tag}`, `Cantor Teste ${tag}`, [{ key: 'G' }]);
  await signInAs(page, 'member');
  await page.goto(`/musicas/${song.id}`);
  await expect(page.getByRole('heading', { name: song.title })).toBeVisible();

  await expect(page.getByText(/\d+ BPM/)).toHaveCount(0);
  await expect(page.getByRole('button', LIGAR)).toHaveCount(0);
  await expect(page.getByRole('button', PARAR)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Gerenciar' })).toHaveCount(0);
  await shot(page, testInfo, 'bpm-3-membro-cifra-sem-bpm');
});

test('admin define, troca e remove o BPM pela folha Gerenciar', async ({ page }, testInfo) => {
  const tag = lettersTag();
  const song = await seedSong(`Definir Andamento ${tag}`, `Cantor Teste ${tag}`, [{ key: 'D' }]);
  await signInAs(page, 'admin');
  await page.goto(`/musicas/${song.id}`);
  await expect(page.getByRole('heading', { name: song.title })).toBeVisible();

  // Valor fora da faixa: a folha mostra o erro e não fecha.
  await page.getByRole('button', { name: 'Gerenciar' }).click();
  await page.getByRole('button', { name: 'Definir BPM', exact: true }).click();
  const definir = page.getByRole('dialog', { name: 'Definir BPM' });
  await definir.getByLabel('BPM', { exact: true }).fill('300');
  await definir.getByRole('button', { name: 'Salvar' }).click();
  await expect(definir.getByText('Use um valor de 40 a 220.')).toBeVisible();
  await shot(page, testInfo, 'bpm-4-faixa-invalida');

  // Valor válido: salva, mostra o status e a pílula.
  await definir.getByLabel('BPM', { exact: true }).fill('130');
  await definir.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'BPM salvo.' })).toBeVisible();
  await expect(page.getByText('130 BPM', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', LIGAR)).toHaveAttribute('aria-pressed', 'false');
  await shot(page, testInfo, 'bpm-5-definido');

  // Editar e remover: a pílula some.
  await page.getByRole('button', { name: 'Gerenciar' }).click();
  await page.getByRole('button', { name: 'Editar BPM', exact: true }).click();
  const editar = page.getByRole('dialog', { name: 'Editar BPM' });
  await editar.getByRole('button', { name: 'Remover BPM' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'BPM removido.' })).toBeVisible();
  await expect(page.getByText('130 BPM', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', LIGAR)).toHaveCount(0);
  await expect(chip(page, song.title, 'D')).toBeVisible();
  await shot(page, testInfo, 'bpm-6-removido');
});
