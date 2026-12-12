import { test, expect } from '@playwright/test';

test.describe('Produção — operações em ambiente isolado', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/production-harness.html');
    await expect(page.getByRole('heading', { name: 'Produção', exact: true })).toBeVisible();
    await expect(page.getByText('Carregando ordens...')).toHaveCount(0);
  });

  test('carrega ordens, indicadores, produtos e quantidades', async ({ page }) => {
    await expect(page.getByText('#101')).toBeVisible();
    await expect(page.getByText('#100')).toBeVisible();
    await expect(page.getByText('Ordens em andamento')).toBeVisible();
    await expect(page.getByText('Ordens prontas')).toBeVisible();
    await expect(page.getByText('Unidades solicitadas')).toBeVisible();
    await expect(page.getByText('10', { exact: true })).toBeVisible();
  });

  test('pesquisa ordens por número, destino e observação', async ({ page }) => {
    const search = page.getByPlaceholder('Buscar ordem, produto ou destino...');
    await search.fill('101');
    await expect(page.getByText('#101')).toBeVisible();
    await expect(page.getByText('#100')).toHaveCount(0);
    await search.fill('Pedido de cliente');
    await expect(page.getByText('#100')).toBeVisible();
    await expect(page.getByText('#101')).toHaveCount(0);
    await search.fill('urgente');
    await expect(page.getByText('#100')).toBeVisible();
  });

  test('filtra ordens por status', async ({ page }) => {
    await page.locator('select').first().selectOption('ready');
    await expect(page.getByText('#100')).toBeVisible();
    await expect(page.getByText('#101')).toHaveCount(0);
  });

  test('cria ordem com destino, datas e observação', async ({ page }) => {
    await page.getByRole('button', { name: 'Nova ordem' }).click();
    await expect(page.getByRole('heading', { name: 'Nova ordem de produção' })).toBeVisible();
    await page.getByLabel('Destino da produção').selectOption('Reposição para atacado');
    await page.getByLabel('Data de confirmação').fill('2026-12-12');
    await page.getByLabel('Prazo (opcional)').fill('2026-12-18');
    await page.getByLabel('Observações (opcional)').fill('Ordem criada no teste');
    await page.getByRole('button', { name: 'Criar ordem' }).click();
    await expect(page.getByRole('heading', { name: 'Ordem #102' })).toBeVisible();
    await expect(page.evaluate(() => window.__productionMockWrites)).resolves.toEqual([
      { table: 'production_orders', operation: 'insert', payload: {
        user_id: 'test-user', status: 'waiting', confirmation_date: '2026-12-12',
        destination: 'Reposição para atacado', due_date: '2026-12-18', notes: 'Ordem criada no teste'
      }}
    ]);
  });

  test('abre ordem e adiciona item com custo unitário congelado', async ({ page }) => {
    await page.getByRole('button', { name: 'Abrir' }).first().click();
    await page.getByLabel('Produto / acabamento').selectOption('variant-2');
    await page.getByLabel('Quantidade solicitada').fill('3');
    await page.getByLabel('Observação do item (opcional)').fill('Prioridade alta');
    await page.getByRole('button', { name: 'Adicionar item' }).click();
    await expect(page.getByText('Item adicionado à ordem!')).toHaveCount(0);
    await expect(page.evaluate(() => window.__productionMockWrites)).resolves.toEqual([
      { table: 'production_items', operation: 'insert', payload: {
        user_id: 'test-user', production_order_id: 'order-1', variant_id: 'variant-2',
        quantity_requested: 3, quantity_produced: 0, unit_cost_snapshot: 3, notes: 'Prioridade alta'
      }}
    ]);
  });

  test('não permite adicionar item com quantidade zero', async ({ page }) => {
    await page.getByRole('button', { name: 'Abrir' }).first().click();
    await page.getByLabel('Produto / acabamento').selectOption('variant-1');
    await page.getByLabel('Quantidade solicitada').fill('0');
    await page.getByRole('button', { name: 'Adicionar item' }).click();
    await expect(page.evaluate(() => window.__productionMockWrites)).resolves.toEqual([]);
    await expect(page.evaluate(() => window.__productionLastNotice)).resolves.toContain('maior que zero');
  });

  test('atualiza status da ordem', async ({ page }) => {
    await page.getByRole('button', { name: 'Abrir' }).first().click();
    await page.locator('select').filter({ has: page.locator('option[value="in_production"]') }).selectOption('in_production');
    await expect(page.evaluate(() => window.__productionMockWrites)).resolves.toEqual([
      { table: 'production_orders', operation: 'update', payload: { status: 'in_production' }, filters: [['id', 'order-1']] }
    ]);
  });

  test('impede quantidade produzida maior que a solicitada', async ({ page }) => {
    await page.getByRole('button', { name: 'Abrir' }).first().click();
    await page.getByLabel('Quantidade produzida').fill('11');
    await page.getByLabel('Quantidade produzida').press('Tab');
    await expect(page.evaluate(() => window.__productionMockWrites)).resolves.toEqual([]);
    await expect(page.evaluate(() => window.__productionLastNotice)).resolves.toContain('não pode ser maior');
  });

  test('não permite excluir item com produção registrada', async ({ page }) => {
    await page.getByRole('button', { name: 'Abrir' }).first().click();
    await page.getByTitle('Remover item').first().click();
    await expect(page.evaluate(() => window.__productionMockWrites)).resolves.toEqual([]);
    await expect(page.evaluate(() => window.__productionLastNotice)).resolves.toContain('não pode ser excluído');
  });

  test('não oferece produtos de revenda para produção', async ({ page }) => {
    await page.getByRole('button', { name: 'Abrir' }).first().click();
    const options = await page.getByLabel('Produto / acabamento').locator('option').allTextContents();
    expect(options.join(' ')).not.toContain('Caneca pronta');
  });
});
