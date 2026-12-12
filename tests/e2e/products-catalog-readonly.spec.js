import { test, expect } from '@playwright/test';

test.describe('Produtos — catálogo em ambiente isolado e somente leitura', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/products-catalog-harness.html');
    await expect(page.getByRole('heading', { name: 'Produtos', exact: true })).toBeVisible();
    await expect(page.getByText('Carregando produtos...')).toHaveCount(0);
  });

  test('carrega produtos, categorias e indicadores do catálogo', async ({ page }) => {
    await expect(page.getByText('Quadro Demon Slayer')).toBeVisible();
    await expect(page.getByText('Quadro Batman')).toBeVisible();
    await expect(page.getByText('Anime', { exact: true })).toBeVisible();
    await expect(page.getByText('HQ', { exact: true })).toBeVisible();
    await expect(page.getByText('Produtos cadastrados').locator('..').locator('strong')).toHaveText('2');
    await expect(page.getByText('Categorias disponíveis').locator('..').locator('strong')).toHaveText('2');
  });

  test('busca por nome e por código', async ({ page }) => {
    const search = page.getByPlaceholder('Buscar por nome ou código...');

    await search.fill('Demon Slayer');
    await expect(page.getByText('Quadro Demon Slayer')).toBeVisible();
    await expect(page.getByText('Quadro Batman')).toHaveCount(0);

    await search.fill('QD-002');
    await expect(page.getByText('Quadro Batman')).toBeVisible();
    await expect(page.getByText('Quadro Demon Slayer')).toHaveCount(0);
  });

  test('mostra estado vazio quando a busca não encontra resultados', async ({ page }) => {
    await page.getByPlaceholder('Buscar por nome ou código...').fill('produto inexistente');
    await expect(page.getByText('Nenhum produto encontrado')).toBeVisible();
  });

  test('abre e fecha as variações sem alterar os dados', async ({ page }) => {
    await page.getByRole('button', { name: 'Ver 2' }).click();

    await expect(page.getByText('Variações de Quadro Demon Slayer')).toBeVisible();
    await expect(page.getByText('QD-001-01')).toBeVisible();
    await expect(page.getByText('BL-TEST-001')).toBeVisible();
    await expect(page.getByText('Estoque:').first()).toBeVisible();
    await expect(page.getByText('Imagens de teste').first()).toBeVisible();

    await page.getByRole('button', { name: 'Ocultar' }).click();
    await expect(page.getByText('Variações de Quadro Demon Slayer')).toHaveCount(0);
    await expect(page.evaluate(() => window.__productsMockWrites)).resolves.toEqual([]);
  });

  test('atualiza o catálogo sem executar operações de escrita', async ({ page }) => {
    await page.getByRole('button', { name: 'Atualizar' }).click();
    await expect(page.getByText('Quadro Demon Slayer')).toBeVisible();
    await expect(page.evaluate(() => window.__productsMockWrites)).resolves.toEqual([]);
  });
});
