import { test, expect } from '@playwright/test';

test('a aplicação abre e apresenta a tela de configuração quando o Supabase não está configurado', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');

  await expect(page).toHaveTitle(/B&L Studio/);
  await expect(
    page.getByRole('heading', { name: 'Vamos conectar sua loja' })
  ).toBeVisible();
  await expect(
    page.getByText('O projeto precisa das credenciais públicas do Supabase para iniciar.')
  ).toBeVisible();

  expect(pageErrors).toEqual([]);
});
