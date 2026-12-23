import { test, expect } from '@playwright/test';

test.describe('Produção — operações em ambiente isolado', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/production-harness.html');
    await expect(page.getByRole('heading', { name: 'Produção', exact: true })).toBeVisible();
    await expect(page.getByText('Carregando ordens...')).toHaveCount(0);
  });

  test('carrega ordens e indicadores', async ({ page }) => {
    await expect(page.getByText('#101')).toBeVisible();
    await expect(page.getByText('#100')).toBeVisible();
    await expect(page.getByText('Ordens em andamento')).toBeVisible();
    await expect(page.getByText('Ordens prontas')).toBeVisible();
    await expect(page.getByText('Unidades solicitadas')).toBeVisible();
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
    await page.getByText('Destino da produção', { exact: true }).locator('..').locator('select').selectOption('Reposição para atacado');
    await page.getByText('Data de confirmação', { exact: true }).locator('..').locator('input').fill('2026-12-12');
    await page.getByText('Prazo (opcional)', { exact: true }).locator('..').locator('input').fill('2026-12-18');
    await page.getByText('Observações (opcional)', { exact: true }).locator('..').locator('textarea').fill('Ordem criada no teste');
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
    await page.getByText('Produto / acabamento', { exact: true }).locator('..').locator('select').selectOption('variant-2');
    await page.getByText('Quantidade solicitada', { exact: true }).locator('..').locator('input').fill('3');
    await page.getByText('Observação do item (opcional)', { exact: true }).locator('..').locator('input').fill('Prioridade alta');
    await page.getByRole('button', { name: 'Adicionar item' }).click();
    await expect(page.getByText('Quadro Mikasa', { exact: true })).toBeVisible();
    await expect(page.evaluate(() => window.__productionMockWrites)).resolves.toEqual([
      { table: 'production_items', operation: 'insert', payload: {
        user_id: 'test-user', production_order_id: 'order-1', variant_id: 'variant-2',
        quantity_requested: 3, quantity_produced: 0, unit_cost_snapshot: 3, notes: 'Prioridade alta'
      }}
    ]);
  });

  test('não permite adicionar item com quantidade zero', async ({ page }) => {
    await page.getByRole('button', { name: 'Abrir' }).first().click();
    await page.getByText('Produto / acabamento', { exact: true }).locator('..').locator('select').selectOption('variant-1');
    const quantityInput = page.getByText('Quantidade solicitada', { exact: true }).locator('..').locator('input');
    await quantityInput.fill('0');
    expect(await quantityInput.evaluate(element => element.checkValidity())).toBe(false);
    await page.getByRole('button', { name: 'Adicionar item' }).click();
    await expect(page.evaluate(() => window.__productionMockWrites)).resolves.toEqual([]);
  });

  test('salva prazo somente quando o banco confirma a atualização', async ({ page }) => {
    await page.getByRole('button', { name: 'Abrir' }).first().click();
    await page.getByText('Prazo de entrega', { exact: true }).locator('..').locator('input').fill('2026-12-20');
    await expect(page.evaluate(() => window.__productionMockWrites)).resolves.toEqual([
      { table: 'production_orders', operation: 'update', payload: { due_date: '2026-12-20' }, filters: [['id', 'order-1']] }
    ]);
    await expect(page.evaluate(() => window.__productionLastNotice)).resolves.toContain('Prazo atualizado');
  });

  test('informa quando o banco não confirma a atualização do prazo', async ({ page }) => {
    await page.evaluate(() => { window.__productionMockSuppressUpdates = true; });
    await page.getByRole('button', { name: 'Abrir' }).first().click();
    await page.getByText('Prazo de entrega', { exact: true }).locator('..').locator('input').fill('2026-12-20');
    await expect(page.evaluate(() => window.__productionLastNotice)).resolves.toContain('O banco não confirmou a atualização do prazo');
  });

  test('atualiza status da ordem', async ({ page }) => {
    await page.getByRole('button', { name: 'Abrir' }).first().click();
    await page.getByText('Status da ordem', { exact: true }).locator('..').locator('select').selectOption('in_production');
    await expect(page.evaluate(() => window.__productionMockWrites)).resolves.toEqual([
      { table: 'production_orders', operation: 'update', payload: { status: 'in_production' }, filters: [['id', 'order-1']] }
    ]);
  });

  test('informa quando o banco não confirma a atualização da quantidade', async ({ page }) => {
    await page.evaluate(() => { window.__productionMockSuppressUpdates = true; });
    await page.getByRole('button', { name: 'Abrir' }).first().click();
    await page.getByLabel('Quantidade produzida').fill('6');
    await page.getByTitle('Salvar quantidades').first().click();
    await expect(page.evaluate(() => window.__productionLastNotice)).resolves.toContain('O banco não confirmou a atualização deste item');
    await expect(page.evaluate(() => window.__productionMockWrites)).resolves.toHaveLength(1);
  });

  test('informa quando o banco não confirma a alteração do status', async ({ page }) => {
    await page.evaluate(() => { window.__productionMockSuppressUpdates = true; });
    await page.getByRole('button', { name: 'Abrir' }).first().click();
    await page.getByText('Status da ordem', { exact: true }).locator('..').locator('select').selectOption('in_production');
    await expect(page.evaluate(() => window.__productionLastNotice)).resolves.toContain('O banco não confirmou a alteração do status');
  });

  test('salva quantidade produzida válida em ordem aberta', async ({ page }) => {
    await page.getByRole('button', { name: 'Abrir' }).first().click();
    const producedInput = page.getByLabel('Quantidade produzida');
    await expect(producedInput).toHaveValue('4');
    await producedInput.fill('6');
    await page.getByTitle('Salvar quantidades').first().click();

    await expect(page.evaluate(() => window.__productionMockWrites)).resolves.toEqual([
      {
        table: 'production_items',
        operation: 'update',
        payload: { quantity_produced: 6 },
        filters: [['id', 'item-1']]
      }
    ]);
    await expect(page.evaluate(() => window.__productionLastNotice)).resolves.toContain('Produção salva');
    await expect(producedInput).toHaveValue('6');
  });

  test('bloqueia salvamento quando não existe ficha técnica de materiais', async ({ page }) => {
    await page.evaluate(() => { window.__productionMockBomItems.length = 0; });
    await page.getByRole('button', { name: 'Abrir' }).first().click();
    await page.getByLabel('Quantidade produzida').fill('6');
    await page.getByTitle('Salvar quantidades').first().click();
    await expect(page.evaluate(() => window.__productionMockWrites)).resolves.toEqual([]);
    await expect(page.evaluate(() => window.__productionLastNotice)).resolves.toContain('Ficha técnica de materiais não cadastrada');
  });

  test('impede quantidade produzida maior que a solicitada', async ({ page }) => {
    await page.getByRole('button', { name: 'Abrir' }).first().click();
    await page.getByLabel('Quantidade produzida').fill('11');
    await page.getByTitle('Salvar quantidades').first().click();
    await expect(page.evaluate(() => window.__productionMockWrites)).resolves.toEqual([]);
    await expect(page.evaluate(() => window.__productionLastNotice)).resolves.toContain('não pode ser maior');
  });

  test('não permite excluir item com produção registrada', async ({ page }) => {
    await page.getByRole('button', { name: 'Abrir' }).first().click();
    await expect(page.getByTitle('Remover item').first()).toBeDisabled();
    await expect(page.evaluate(() => window.__productionMockWrites)).resolves.toEqual([]);
  });

  test('não oferece produtos de revenda para produção', async ({ page }) => {
    await page.getByRole('button', { name: 'Abrir' }).first().click();
    const options = await page.getByText('Produto / acabamento', { exact: true }).locator('..').locator('select option').allTextContents();
    expect(options.join(' ')).not.toContain('Caneca pronta');
  });
});
