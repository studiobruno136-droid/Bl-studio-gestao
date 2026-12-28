import { test, expect } from '@playwright/test';

test.describe('Matérias-primas — operações em ambiente isolado', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/materials-harness.html');
    await expect(page.getByRole('heading', { name: 'Matérias-primas', exact: true })).toBeVisible();
    await expect(page.getByText('Carregando matérias-primas...')).toHaveCount(0);
  });

  test('carrega materiais, indicadores, saldos e custos unitários', async ({ page }) => {
    await expect(page.getByText('Papel fotográfico Ultra')).toBeVisible();
    await expect(page.getByText('MDF A4 3mm')).toBeVisible();
    await expect(page.getByText('Vinil holográfico')).toBeVisible();
    await expect(page.locator('.mini-stats').getByText('Materiais cadastrados').locator('..').locator('b')).toHaveText('3');
    await expect(page.locator('.mini-stats').getByText('Estoque baixo / zerado').locator('..').locator('b')).toHaveText('1');
    await expect(page.getByText('R$ 0,48')).toBeVisible();
  });

  test('pesquisa por nome, categoria e unidade', async ({ page }) => {
    const search = page.getByPlaceholder('Buscar material...');
    await search.fill('holográfico');
    await expect(page.getByText('Vinil holográfico')).toBeVisible();
    await expect(page.getByText('MDF A4 3mm')).toHaveCount(0);
    await search.fill('wood');
    await expect(page.getByText('MDF A4 3mm')).toBeVisible();
    await expect(page.getByText('Papel fotográfico Ultra')).toHaveCount(0);
    await search.fill('sheet');
    await expect(page.getByText('Papel fotográfico Ultra')).toBeVisible();
  });

  test('abre cadastro e exige nome do material', async ({ page }) => {
    await page.getByRole('button', { name: 'Nova matéria-prima' }).click();
    await expect(page.getByRole('heading', { name: 'Cadastrar matéria-prima' })).toBeVisible();
    await page.getByRole('button', { name: 'Salvar material' }).click();
    await expect(page.evaluate(() => window.__materialsMockWrites)).resolves.toEqual([]);
    await expect(page.getByRole('heading', { name: 'Cadastrar matéria-prima' })).toBeVisible();
  });

  test('cadastra material com campos opcionais vazios e estoque inicial zero', async ({ page }) => {
    await page.getByRole('button', { name: 'Nova matéria-prima' }).click();
    await page.getByLabel('Nome do material').fill('Fita kraft teste');
    await page.getByRole('button', { name: 'Salvar material' }).click();
    await expect(page.getByRole('heading', { name: 'Cadastrar matéria-prima' })).toHaveCount(0);
    await expect(page.getByText('Fita kraft teste')).toBeVisible();
    await expect(page.evaluate(() => window.__materialsMockWrites)).resolves.toEqual([
      { table: 'raw_materials', operation: 'insert', payload: {
        user_id: 'test-user', name: 'Fita kraft teste', category: 'general', unit: 'unit',
        minimum_stock: 0, package_quantity: null, package_price: null, notes: null
      }}
    ]);
    await expect(page.evaluate(() => window.__materialsMockAuthCalls)).resolves.toBe(1);
  });

  test('digita valores em sequência no teclado financeiro sem deslocar o cursor', async ({ page }) => {
    await page.getByRole('button', { name: 'Nova matéria-prima' }).click();
    await page.getByLabel('Nome do material').fill('Teste máscara BRL');
    const price = page.getByLabel('Preço do pacote (R$)');
    await price.click();
    await price.pressSequentially('1500');
    await expect(price).toHaveValue('R$ 15,00');
    await page.getByRole('button', { name: 'Salvar material' }).click();
    await expect(page.getByText('Teste máscara BRL')).toBeVisible();
    await expect(page.evaluate(() => window.__materialsMockWrites[0])).resolves.toMatchObject({
      table: 'raw_materials',
      operation: 'insert',
      payload: { name: 'Teste máscara BRL', package_price: 15 }
    });
  });

  test('calcula custo unitário a partir do preço e quantidade do pacote', async ({ page }) => {
    await page.getByRole('button', { name: 'Nova matéria-prima' }).click();
    await page.getByLabel('Nome do material').fill('Adesivo teste');
    await page.getByLabel('Quantidade por pacote').fill('40');
    await page.getByLabel('Preço do pacote (R$)').fill('56.44');
    await page.getByRole('button', { name: 'Salvar material' }).click();
    await expect(page.getByText('Adesivo teste')).toBeVisible();
    await expect(page.getByText('R$ 1,41')).toBeVisible();
  });

  test('rejeita quantidade zero sem registrar movimentação', async ({ page }) => {
    const row = page.locator('tbody tr').filter({ hasText: 'Papel fotográfico Ultra' });
    await row.getByRole('button', { name: 'Movimentar' }).click();
    await page.getByLabel('Quantidade').fill('0');
    await page.getByRole('button', { name: 'Registrar movimentação' }).click();
    await expect(page.evaluate(() => window.__materialsMockWrites)).resolves.toEqual([]);
    await expect(page.evaluate(() => window.__materialsLastNotice)).resolves.toContain('quantidade válida');
  });

  test('registra entrada, atualiza saldo e envia custo e descrição', async ({ page }) => {
    const row = page.locator('tbody tr').filter({ hasText: 'Papel fotográfico Ultra' });
    await row.getByRole('button', { name: 'Movimentar' }).click();
    await page.getByLabel('Quantidade').fill('10');
    await page.getByLabel('Custo unitário (R$)').fill('0,50');
    await page.getByLabel('Descrição').fill('Reposição de teste');
    await page.getByRole('button', { name: 'Registrar movimentação' }).click();
    await expect(page.locator('tbody tr').filter({ hasText: 'Papel fotográfico Ultra' })).toContainText('29');
    await expect(page.evaluate(() => window.__materialsMockWrites)).resolves.toEqual([
      { table: 'raw_material_movements', operation: 'insert', payload: {
        user_id: 'test-user', raw_material_id: 'material-1', movement_type: 'entry',
        quantity: 10, unit_cost: 0.5, description: 'Reposição de teste'
      }}
    ]);
  });

  test('registra consumo e reduz o saldo', async ({ page }) => {
    const row = page.locator('tbody tr').filter({ hasText: 'MDF A4 3mm' });
    await row.getByRole('button', { name: 'Movimentar' }).click();
    await page.getByLabel('Tipo de movimentação').selectOption('consumption');
    await page.getByLabel('Quantidade').fill('4');
    await page.getByRole('button', { name: 'Registrar movimentação' }).click();
    await expect(page.locator('tbody tr').filter({ hasText: 'MDF A4 3mm' })).toContainText('46');
    await expect(page.evaluate(() => window.__materialsMockWrites)).resolves.toEqual([
      { table: 'raw_material_movements', operation: 'insert', payload: {
        user_id: 'test-user', raw_material_id: 'material-2', movement_type: 'consumption',
        quantity: 4, unit_cost: null, description: null
      }}
    ]);
  });

  test('permite ajuste negativo e atualiza o saldo', async ({ page }) => {
    const row = page.locator('tbody tr').filter({ hasText: 'MDF A4 3mm' });
    await row.getByRole('button', { name: 'Movimentar' }).click();
    await page.getByLabel('Tipo de movimentação').selectOption('adjustment');
    await page.getByLabel('Quantidade').fill('-55');
    await page.getByRole('button', { name: 'Registrar movimentação' }).click();
    await expect(page.locator('tbody tr').filter({ hasText: 'MDF A4 3mm' })).toContainText('-5');
  });

  test('edita os dados cadastrais sem alterar o saldo do material', async ({ page }) => {
    const row = page.locator('tbody tr').filter({ hasText: 'MDF A4 3mm' });
    await row.getByRole('button', { name: 'Editar' }).click();
    await expect(page.getByRole('heading', { name: 'Editar matéria-prima' })).toBeVisible();
    await page.getByLabel('Nome do material').fill('MDF A4 3mm revisado');
    await page.getByLabel('Preço do pacote (R$)').fill('6000');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    const updatedRow = page.locator('tbody tr').filter({ hasText: 'MDF A4 3mm revisado' });
    await expect(updatedRow).toBeVisible();
    await expect(updatedRow).toContainText('50');
    await expect(page.evaluate(() => window.__materialsMockWrites[0])).resolves.toMatchObject({
      table: 'raw_materials', operation: 'update',
      payload: { name: 'MDF A4 3mm revisado', package_price: 60 }
    });
  });

  test('exclui material sem saldo e sem vínculos', async ({ page }) => {
    page.on('dialog', dialog => dialog.accept());
    const row = page.locator('tbody tr').filter({ hasText: 'Vinil holográfico' });
    await row.getByRole('button', { name: 'Excluir' }).click();
    await expect(page.locator('tbody tr').filter({ hasText: 'Vinil holográfico' })).toHaveCount(0);
    await expect(page.evaluate(() => window.__materialsMockWrites.at(-1))).resolves.toMatchObject({
      table: 'raw_materials', operation: 'delete', filters: [['id', 'material-3']]
    });
  });

  test('bloqueia exclusão quando há vínculo em compras', async ({ page }) => {
    await page.evaluate(() => {
      window.__materialsMockMaterials.find(item => item.id === 'material-3').stock_quantity = 0;
      window.__materialsMockLinks.purchase_items = [{ id: 'purchase-item-1', raw_material_id: 'material-3' }];
    });
    page.on('dialog', dialog => dialog.accept());
    const row = page.locator('tbody tr').filter({ hasText: 'Vinil holográfico' });
    await row.getByRole('button', { name: 'Excluir' }).click();
    await expect(page.evaluate(() => window.__materialsLastNotice)).resolves.toContain('compras');
    await expect(page.locator('tbody tr').filter({ hasText: 'Vinil holográfico' })).toBeVisible();
    await expect(page.evaluate(() => window.__materialsMockWrites)).resolves.toEqual([]);
  });

});
