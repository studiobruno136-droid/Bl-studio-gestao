import { test, expect } from '@playwright/test';

const email = process.env.E2E_TEST_EMAIL;
const password = process.env.E2E_TEST_PASSWORD;

test('módulo Produtos: abre, carrega catálogo, pesquisa e atualiza sem alterar dados', async ({ page }) => {
  test.skip(
    !email || !password,
    'Configure E2E_TEST_EMAIL e E2E_TEST_PASSWORD nos Secrets do GitHub para executar o teste autenticado.'
  );

  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');

  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(password);
  await page.getByRole('button', { name: 'Entrar na minha loja' }).click();

  await expect(page.getByRole('button', { name: 'Produtos', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Produtos', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Produtos', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Novo produto/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Imprimir etiquetas/ })).toBeVisible();

  const search = page.getByPlaceholder('Buscar por nome ou código...');
  await expect(search).toBeVisible();
  await expect(page.getByText('Carregando produtos...')).toBeHidden();

  await search.fill('consulta-e2e-sem-resultados-7f31c9');
  await expect(page.getByText('Nenhum produto encontrado')).toBeVisible();

  await search.clear();
  await expect(search).toHaveValue('');

  await page.getByRole('button', { name: 'Atualizar', exact: true }).click();
  await expect(page.getByText('Carregando produtos...')).toBeHidden();

  expect(pageErrors).toEqual([]);
});
