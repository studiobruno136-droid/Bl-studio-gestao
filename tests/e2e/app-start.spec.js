import { test, expect } from '@playwright/test';

test('a aplicação abre sem erros e apresenta uma tela inicial válida', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  await expect(page).toHaveTitle(/B&L Studio/);
  await expect(page.locator('.center-screen, .login-layout, .app-shell').first()).toBeVisible();

  if (await page.locator('.center-screen').isVisible().catch(() => false)) {
    await expect(page.getByRole('heading', { name: 'Vamos conectar sua loja' })).toBeVisible();
    await expect(page.getByText('O projeto precisa das credenciais públicas do Supabase para iniciar.')).toBeVisible();
  } else if (await page.locator('.login-layout').isVisible().catch(() => false)) {
    await expect(page.getByRole('heading', { name: 'Bem-vindo de volta' })).toBeVisible();
    await expect(page.getByLabel('E-mail')).toBeVisible();
    await expect(page.getByLabel('Senha')).toBeVisible();
  } else {
    await expect(page.locator('.app-shell')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Vendas', exact: true })).toBeVisible();
  }

  expect(pageErrors).toEqual([]);
});
