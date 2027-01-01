import { expect, test as base, type Browser, type Page, type TestInfo } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createGoogleUser, ensureHajaluz, TEAM, waitForUserDoc } from './emulator';
import { lettersTag } from './names';

export { expect };

export const ADMIN = TEAM.admin;
export const MEMBER = TEAM.member;

/**
 * Papel de quem entra: 'member' (membro do Haja Luz), 'admin' (admin do Haja Luz e da app, a conta
 * ADMIN), 'appAdmin' (admin da app: a mesma conta ADMIN, que também é do Haja Luz) e 'none' (conta
 * sem vínculo, que vê a escolha de ministério).
 */
export type Papel = 'member' | 'admin' | 'appAdmin' | 'none';

/** Selos de papel do perfil (Mais, `.role-badge`). ADMIN mostra dois: use o texto para escolher. */
export const LABEL = {
  member: 'Haja Luz · Membro',
  admin: 'Haja Luz · Admin',
  appAdmin: 'Admin da app',
} as const;

export interface Account {
  email: string;
  name: string;
}

export function newAccount(label: string): Account {
  const tag = lettersTag().toLowerCase();
  return { email: `${label}-${tag}@e2e.local`, name: `${label} ${tag}` };
}

/**
 * Signs in through the real Google popup of the Auth emulator: "Add new account", fill the form,
 * submit. Waits until the app shows the signed-in bottom bar (`'nav'`, the default) or, for an
 * account without a ministry, the entry screen (`'access'`). `'nav'` skips the first-access
 * onboarding if the account still has it; `'onboarding'` stops there; `'nav-only'` never expects it.
 */
export async function signInWithPopup(
  page: Page,
  account: Account,
  wait: 'nav' | 'access' | 'onboarding' | 'nav-only' = 'nav',
): Promise<void> {
  // Any sign-in may be the first of the run (the projects share one worker): the team must exist.
  await ensureHajaluz();
  await page.goto('/');
  const popupPromise = page.waitForEvent('popup');
  const enter = page.getByRole('button', { name: 'Entrar com Google' });
  await enter.click();
  const popup = await popupPromise;
  await popup.waitForLoadState('domcontentloaded');
  await popup.locator('#accounts-list').waitFor();
  // Accounts that signed in before (the admin, across tests) are listed: reuse them.
  const existing = popup.locator('.js-reuse-account', { hasText: account.email }).first();
  if ((await existing.count()) > 0) {
    await existing.click();
  } else {
    await popup.getByRole('button', { name: /add new account/i }).click();
    await popup.getByLabel(/email/i).fill(account.email);
    await popup.getByLabel(/display name/i).fill(account.name);
    await popup.getByRole('button', { name: /sign in with google/i }).click();
  }
  if (wait === 'access') {
    await expect(page.getByRole('heading', { name: 'Escolha seu ministério' })).toBeVisible();
  } else {
    const nav = page.getByRole('navigation', { name: 'Principal' });
    const welcome = page.getByRole('heading', { name: 'Tudo do louvor em um só app' });
    if (wait === 'onboarding') {
      await expect(welcome).toBeVisible();
      return;
    }
    if (wait === 'nav') {
      await expect(nav.or(welcome)).toBeVisible();
      if (await welcome.isVisible()) await page.getByRole('button', { name: 'Pular' }).click();
    }
    await expect(nav).toBeVisible();
  }
}

/** Signs in with an account that has no ministry: the entry screen is what it sees. */
export async function signInToAccessScreen(page: Page, account: Account): Promise<void> {
  await signInWithPopup(page, account, 'access');
}

/**
 * Creates a Google account in the Auth emulator and waits for its users/{uid} doc. It has no
 * ministry: the entry screen ("Escolha seu ministério") is all it can see until an admin approves.
 */
export async function registerVisitor(label: string): Promise<Account> {
  await ensureHajaluz();
  const account = newAccount(label);
  await waitForUserDoc(await createGoogleUser(account.email, account.name));
  return account;
}

/**
 * Pela escolha de ministério, a conta pede entrada no Haja Luz e chega à tela "Pedido enviado".
 * Espera a tela de pedido, não a de aprovação.
 */
export async function requestHajaluzAccess(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Pedir para entrar em Haja Luz, São Paulo' }).click();
  await page.getByRole('button', { name: 'Pedir para entrar', exact: true }).click();
  await expect(page.getByText('Pedido enviado', { exact: true })).toBeVisible();
}

/**
 * The account asks to join Haja Luz from the entry screen; the admin opens Mais › "Pessoas do
 * ministério" in another session and taps "Aprovar" (no confirmation). Ends when the pending
 * counter of that screen reads 0. The account signs in again afterwards to get the new claims.
 */
export async function promoteToMember(
  browser: Browser,
  testInfo: TestInfo,
  person: Account,
): Promise<void> {
  const asked = await openSession(browser, testInfo);
  try {
    await signInWithPopup(asked.page, person, 'access');
    await requestHajaluzAccess(asked.page);
  } finally {
    await asked.context.close();
  }

  const admin = await openSession(browser, testInfo);
  try {
    await signInWithPopup(admin.page, ADMIN);
    await admin.page
      .getByRole('navigation', { name: 'Principal' })
      .getByRole('link', { name: 'Mais' })
      .click();
    await admin.page.getByRole('link', { name: 'Pessoas do ministério' }).click();
    await expect(admin.page.getByRole('heading', { name: 'Pedidos pendentes' })).toBeVisible();
    await admin.page.getByRole('button', { name: `Aprovar ${person.name}` }).click();
    await expect(admin.page.getByRole('button', { name: `Aprovar ${person.name}` })).toHaveCount(0);
  } finally {
    await admin.context.close();
  }
}

/**
 * Waits until the Mais tab shows the role pill with `label` (the claim and the membership are in
 * place), then goes back to the Músicas tab. Matches by text: ADMIN has two pills.
 */
export async function expectRole(page: Page, label: string): Promise<void> {
  const nav = page.getByRole('navigation', { name: 'Principal' });
  await nav.getByRole('link', { name: 'Mais' }).click();
  await expect(page.locator('.role-badge').filter({ hasText: label })).toBeVisible();
  await nav.getByRole('link', { name: 'Músicas' }).click();
}

/** Saves e2e/artifacts/<project>/<step>.png (git-ignored) for visual inspection. */
export async function shot(page: Page, testInfo: TestInfo, step: string): Promise<void> {
  const dir = join(import.meta.dirname, '..', 'artifacts', testInfo.project.name);
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${step}.png`) });
}

/**
 * Signs in as the papel's test account and checks its role pill. `'none'` creates a new account
 * without ministry and stops at the entry screen. Returns the account used.
 */
export async function signInAs(page: Page, papel: Papel): Promise<Account> {
  await ensureHajaluz();
  if (papel === 'none') {
    const visitor = await registerVisitor('sem-vinculo');
    await signInToAccessScreen(page, visitor);
    return visitor;
  }
  const account = papel === 'member' ? MEMBER : ADMIN;
  await signInWithPopup(page, account);
  await expectRole(page, LABEL[papel]);
  return account;
}

/** The first page canvas is drawn (not blank): some pixel is not white/transparent. */
export async function expectPdfRendered(page: Page): Promise<void> {
  const canvas = page.locator('.pdf-page canvas').first();
  await expect(canvas).toBeVisible();
  await expect
    .poll(
      () =>
        canvas.evaluate((el) => {
          const c = el as HTMLCanvasElement;
          const data = c.getContext('2d')?.getImageData(0, 0, c.width, c.height).data;
          if (!data) return false;
          for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3]! > 0 && (data[i]! < 200 || data[i + 1]! < 200 || data[i + 2]! < 200)) {
              return true;
            }
          }
          return false;
        }),
      { message: 'the PDF page should be painted on the canvas' },
    )
    .toBe(true);
}

export const chip = (page: Page, title: string, key: string) =>
  page.getByRole('link', { name: `${title}, tom ${key}`, exact: true });

// The Firebase SDK pins an "emulator mode" banner to the bottom of the page; it only exists in
// emulator builds and covers bottom-anchored controls (the FAB, the sheet), so tests hide it.
const hideEmulatorBanner = (): void => {
  const style = document.createElement('style');
  style.textContent = '.firebase-emulator-warning { display: none !important; }';
  document.addEventListener('DOMContentLoaded', () => document.head.appendChild(style));
};

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(hideEmulatorBanner);
    await use(page);
  },
});

/**
 * A second, isolated browser session (own storage, so its own sign-in) with the same device and
 * locale settings as the running project. The caller closes `context`.
 */
export async function openSession(browser: Browser, testInfo: TestInfo) {
  const { baseURL, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, locale } =
    testInfo.project.use;
  const context = await browser.newContext({
    baseURL,
    viewport,
    userAgent,
    deviceScaleFactor,
    isMobile,
    hasTouch,
    locale,
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  await page.addInitScript(hideEmulatorBanner);
  return { context, page };
}
