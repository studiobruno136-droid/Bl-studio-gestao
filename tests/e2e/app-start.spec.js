import { test, expect } from '@playwright/test';

const supabaseConfigured = Boolean(
  process.env.VITE_SUPABASE_URL &&
  process.env.VITE_SUPABASE_ANON_KEY &&
  !process.env.VITE_SUPABASE_ANON_KEY.includes('COLE_AQUI')
);

test('a aplicação abre sem erros e apresenta a tela adequada à configuração', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');

  await expect(page).toHaveTitle(/B&L Studio/);

  if (supabaseConfigured) {
    await expect(page.getByRole('heading', { name: 'Bem-vindo de volta' })).toBeVisible();
  } else {
    await expect(
      page.getByRole('heading', { name: 'Vamos conectar sua loja' })
    ).toBeVisible();
    await expect(
      page.getByText('O projeto precisa das credenciais públicas do Supabase para iniciar.')
    ).toBeVisible();
  }

  expect(pageErrors).toEqual([]);
});
