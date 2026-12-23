import { test, expect } from '@playwright/test';

test.describe('Estoque — operações em ambiente isolado', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/stock-harness.html');
    await expect(page.getByRole('heading', { name: 'Estoque', exact: true })).toBeVisible();
    await expect(page.getByText('Carregando estoque...')).toHaveCount(0);
  });

  test('carrega variações, saldos e indicadores', async ({ page }) => {
    await expect(page.getByRole('table').getByText('Quadro Levi').first()).toBeVisible();
    await expect(page.getByRole('table').getByText('Quadro Naruto')).toBeVisible();
    await expect(page.getByRole('table').getByText('Quadro One Piece')).toBeVisible();
    await expect(page.locator('.mini-stats').getByText('Variações com controle de estoque').locator('..').locator('b')).toHaveText('4');
    await expect(page.locator('.mini-stats').getByText('Unidades em estoque').locator('..').locator('b')).toHaveText('12');
    await expect(page.locator('.mini-stats').getByText('Estoque negativo').locator('..').locator('b')).toHaveText('1');
    await expect(page.locator('.mini-stats').getByText('Estoque baixo').locator('..').locator('b')).toHaveText('1');
    await expect(page.locator('.mini-stats').getByText('Sem estoque').locator('..').locator('b')).toHaveText('1');
  });

  test('pesquisa por produto, código, SKU e acabamento', async ({ page }) => {
    const search = page.getByPlaceholder('Buscar produto, código ou acabamento...');
    await search.fill('Naruto');
    await expect(page.getByRole('table').getByText('Quadro Naruto')).toBeVisible();
    await expect(page.getByRole('table').getByText('Quadro One Piece')).toHaveCount(0);

    await search.fill('QD-006-02');
    await expect(page.getByRole('table').getByText('Holográfico')).toBeVisible();
    await expect(page.getByRole('table').getByText('Quadro Naruto')).toHaveCount(0);

    await search.fill('BL-OP-01');
    await expect(page.getByRole('table').getByText('Quadro One Piece')).toBeVisible();

    await search.fill('Holográfico');
    await expect(page.getByRole('table').getByText('QD-006-02')).toBeVisible();
  });

  test('filtra disponíveis, estoque baixo, zerados e negativos', async ({ page }) => {
    await page.getByRole('button', { name: 'Disponíveis' }).click();
    await expect(page.getByRole('table').getByText('QD-006-01')).toBeVisible();
    await expect(page.getByRole('table').getByText('QD-010-01')).toHaveCount(0);

    await page.getByRole('button', { name: 'Estoque baixo' }).click();
    await expect(page.getByRole('table').getByText('QD-010-01')).toBeVisible();
    await expect(page.getByRole('table').getByText('QD-006-01')).toHaveCount(0);

    await page.getByRole('button', { name: 'Zerados' }).click();
    await expect(page.getByRole('table').getByText('QD-015-01')).toBeVisible();

    await page.getByRole('button', { name: /Negativos/ }).click();
    await expect(page.getByRole('table').getByText('QD-006-02')).toBeVisible();
    await expect(page.getByRole('table').getByText('QD-015-01')).toHaveCount(0);
  });

  test('abre e fecha histórico e apresenta movimentações existentes', async ({ page }) => {
    await page.getByRole('button', { name: 'Ver histórico' }).click();
    await expect(page.getByText('Reposição inicial')).toBeVisible();
    await expect(page.getByText('Peça danificada')).toBeVisible();
    await expect(page.getByText('Entrada', { exact: true })).toBeVisible();
    await expect(page.getByText('Perda', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Ocultar detalhes' }).click();
    await expect(page.getByText('Reposição inicial')).toHaveCount(0);
  });

  test('valida quantidade e não grava movimentação inválida', async ({ page }) => {
    await page.getByRole('button', { name: 'Movimentar' }).first().click();
    await expect(page.getByRole('heading', { name: 'Movimentar estoque' })).toBeVisible();
    await page.getByLabel('Quantidade').fill('0');
    await page.getByRole('button', { name: 'Registrar movimentação' }).click();
    await expect(page.evaluate(() => window.__stockMockWrites)).resolves.toEqual([]);
    await expect(page.evaluate(() => window.__lastStockNotice)).resolves.toContain('quantidade válida');
  });

  test('registra entrada, atualiza saldo e registra histórico', async ({ page }) => {
    const targetRow = page.locator('.table-panel').first().locator('tbody tr').filter({ hasText: 'QD-006-01' });
    await targetRow.getByRole('button', { name: 'Movimentar' }).click();
    await page.getByLabel('Quantidade').fill('3');
    await page.getByLabel('Motivo / observação').fill('Entrada de teste');
    await page.getByRole('button', { name: 'Registrar movimentação' }).click();

    await expect(page.getByRole('heading', { name: 'Movimentar estoque' })).toHaveCount(0);
    await expect(page.locator('.table-panel').first().locator('tbody tr').filter({ hasText: 'QD-006-01' })).toContainText('15');
    await page.getByRole('button', { name: 'Ver histórico' }).click();
    await expect(page.getByText('Entrada de teste')).toBeVisible();
    await expect(page.evaluate(() => window.__stockMockWrites)).resolves.toEqual([
      { table: 'stock_movements', operation: 'insert', payload: {
        user_id: 'test-user', variant_id: 'variant-1', movement_type: 'entry', quantity: 3, description: 'Entrada de teste'
      }}
    ]);
    await expect(page.evaluate(() => window.__stockMockAuthCalls)).resolves.toBe(1);
  });

  test('impede quantidade negativa em saída e em entrada', async ({ page }) => {
    await page.getByRole('button', { name: 'Movimentar' }).first().click();
    await page.getByLabel('Tipo de movimentação').selectOption('sale');
    await page.getByLabel('Quantidade').fill('-2');
    await page.getByRole('button', { name: 'Registrar movimentação' }).click();
    await expect(page.evaluate(() => window.__stockMockWrites)).resolves.toEqual([]);
    await expect(page.evaluate(() => window.__lastStockNotice)).resolves.toContain('Para saídas');

    await page.getByLabel('Tipo de movimentação').selectOption('entry');
    await page.getByLabel('Quantidade').fill('-2');
    await page.getByRole('button', { name: 'Registrar movimentação' }).click();
    await expect(page.evaluate(() => window.__stockMockWrites)).resolves.toEqual([]);
    await expect(page.evaluate(() => window.__lastStockNotice)).resolves.toContain('Para entradas');
  });

  test('registra ajuste positivo e negativo, inclusive saldo negativo', async ({ page }) => {
    const targetRow = page.locator('.table-panel').first().locator('tbody tr').filter({ hasText: 'QD-006-02' });
    await targetRow.getByRole('button', { name: 'Movimentar' }).click();
    await page.getByLabel('Tipo de movimentação').selectOption('adjustment');
    await page.getByLabel('Quantidade').fill('-4');
    await page.getByRole('button', { name: 'Registrar movimentação' }).click();

    await expect(page.locator('.table-panel').first().locator('tbody tr').filter({ hasText: 'QD-006-02' })).toContainText('-6');
    await expect(page.evaluate(() => window.__stockMockWrites)).resolves.toEqual([
      { table: 'stock_movements', operation: 'insert', payload: {
        user_id: 'test-user', variant_id: 'variant-4', movement_type: 'adjustment', quantity: -4, description: null
      }}
    ]);
  });

  test('exibe cartões sem rolagem horizontal e mantém a movimentação acessível no celular', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const cards = page.locator('.stock-mobile-card');
    await expect(cards).toHaveCount(4);
    await expect(cards.first()).toContainText('Quadro Levi');
    await expect(cards.first()).toContainText('Código / SKU');
    await expect(cards.first()).toContainText('Saldo atual');
    await expect(cards.first()).toContainText('Saldo mínimo');
    await expect(page.locator('.stock-control-panel > .table-wrap')).toBeHidden();

    const dimensions = await page.evaluate(() => ({
      client: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth
    }));
    expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.client + 1);

    await cards.first().getByRole('button', { name: 'Movimentar estoque' }).click();
    await expect(page.getByRole('heading', { name: 'Movimentar estoque' })).toBeVisible();
  });
});
