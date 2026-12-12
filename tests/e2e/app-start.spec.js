import { test, expect } from '@playwright/test';

test('a aplicação abre sem erros e apresenta uma tela inicial válida', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  await expect(page).toHaveTitle(/B&L Studio/);

  const setupHeading = page.getByRole('heading', { name: 'Vamos conectar sua loja' });
  const loginHeading = page.getByRole('heading', { name: 'Bem-vindo de volta' });

  if (await setupHeading.isVisible().catch(() => false)) {
    await expect(
      page.getByText('O projeto precisa das credenciais públicas do Supabase para iniciar.')
    ).toBeVisible();
  } else {
    await expect(loginHeading).toBeVisible();
    await expect(page.getByLabel('E-mail')).toBeVisible();
    await expect(page.getByLabel('Senha')).toBeVisible();
  }

  expect(pageErrors).toEqual([]);
});
