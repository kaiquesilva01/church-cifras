import {
  expect,
  expectRole,
  LABEL,
  registerVisitor,
  requestHajaluzAccess,
  shot,
  signInAs,
  signInToAccessScreen,
  openSession,
  signInWithPopup,
  test,
} from './fixtures/app';

test('admin aprova o pedido em "Pessoas do ministério" e a pessoa vira membro', async ({
  page,
  browser,
}, testInfo) => {
  const person = await registerVisitor('pessoa');
  const asked = await openSession(browser, testInfo);
  try {
    await signInToAccessScreen(asked.page, person);
    await requestHajaluzAccess(asked.page);
  } finally {
    await asked.context.close();
  }

  await signInAs(page, 'admin');
  await page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: 'Mais' })
    .click();
  await page.getByRole('link', { name: 'Pessoas do ministério' }).click();
  await expect(page.getByRole('heading', { name: 'Pessoas', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pedidos pendentes' })).toBeVisible();
  await expect(page.getByRole('button', { name: `Aprovar ${person.name}` })).toBeVisible();
  await shot(page, testInfo, 'people-1-requests');

  await page.getByRole('button', { name: `Aprovar ${person.name}` }).click();
  await expect(page.getByRole('button', { name: `Aprovar ${person.name}` })).toHaveCount(0);
  await expect(page.getByRole('button', { name: `Papel de ${person.name}: Membro` })).toBeVisible();
  await shot(page, testInfo, 'people-2-approved');

  // The person signs in again (new claims) and now sees the member controls, not the admin ones.
  const member = await openSession(browser, testInfo);
  try {
    await signInWithPopup(member.page, person);
    await expectRole(member.page, LABEL.member);
    // Membro comum não cadastra música ("＋ Nova cifra" é só para canUploadSong): a prova é o selo
    // (acima) e a aba Repertório (abaixo).
    await expect(
      member.page
        .getByRole('navigation', { name: 'Principal' })
        .getByRole('link', { name: 'Repertório' }),
    ).toBeVisible();
    await member.page
      .getByRole('navigation', { name: 'Principal' })
      .getByRole('link', { name: 'Mais' })
      .click();
    await expect(member.page.getByRole('link', { name: 'Pessoas do ministério' })).toHaveCount(0);
    await expect(member.page.getByRole('link', { name: 'Gestão' })).toHaveCount(0);
  } finally {
    await member.context.close();
  }
});
