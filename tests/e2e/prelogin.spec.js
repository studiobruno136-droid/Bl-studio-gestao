import { test, expect } from '@playwright/test';

test('tela inicial e acesso: verifica a configuração sem entrar na conta', async ({ page }) => {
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
    const email = page.getByLabel('E-mail');
    const password = page.getByLabel('Senha');

    await expect(email).toBeVisible();
    await expect(email).toHaveAttribute('type', 'email');
    await expect(password).toBeVisible();
    await expect(password).toHaveAttribute('type', 'password');
    await expect(page.getByRole('button', { name: 'Entrar na minha loja' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ainda não tenho acesso · Criar conta' })).toBeVisible();
  }

  expect(pageErrors).toEqual([]);
});
