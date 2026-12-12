import { test, expect } from '@playwright/test';
test.describe('ITP — operações em ambiente isolado', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/itp-harness.html');
    await expect(page.getByRole('heading', { name: 'ITP - Índice Técnico de Produção' })).toBeVisible();
    await expect(page.getByText('Carregando dados do ITP...')).toHaveCount(0);
  });
  test('carrega produto, variação, receita, equipamentos e cálculo de custos', async ({ page }) => {
    await expect(page.getByText('Levi teste', { exact:true })).toBeVisible();
    await expect(page.getByText('QD-006-08 • A4 • Normal • Normal', { exact:true })).toBeVisible();
    await expect(page.getByText('Papel fotográfico Ultra', { exact:true })).toBeVisible();
    await expect(page.getByText('Epson L3250', { exact:true })).toBeVisible();
    await expect(page.getByText('Custo técnico congelado')).toBeVisible();
    await expect(page.getByText('R$ 2,10')).toBeVisible();
  });
  test('adiciona uma matéria-prima à composição com usuário autenticado', async ({ page }) => {
    await page.locator('select').nth(2).selectOption('material-2');
    await page.locator('input[type="number"]').first().fill('2');
    await page.getByRole('button', { name:'Adicionar', exact:true }).click();
    await expect(page.getByText('Matéria-prima adicionada à receita.')).toHaveCount(0);
    await expect(page.getByText('MDF A4 3mm', { exact:true })).toBeVisible();
    await expect(page.evaluate(() => window.__itpWrites[0])).resolves.toMatchObject({
      table:'product_bom_items', operation:'insert',
      payload:{ user_id:'test-user', variant_id:'variant-1', raw_material_id:'material-2', quantity_required:2 }
    });
    await expect(page.evaluate(() => window.__itpAuthCalls)).resolves.toBe(1);
  });
  test('impede adicionar matéria-prima com quantidade zero', async ({ page }) => {
    await page.locator('select').nth(2).selectOption('material-2');
    await page.locator('input[type="number"]').first().fill('0');
    await page.getByRole('button', { name:'Adicionar', exact:true }).click();
    await expect(page.evaluate(() => window.__itpWrites)).resolves.toEqual([]);
    await expect(page.evaluate(() => window.__itpLastNotice)).resolves.toContain('maior que zero');
  });
  test('permite editar quantidade da receita e persiste o valor', async ({ page }) => {
    const row = page.locator('tr').filter({ hasText:'Papel fotográfico Ultra' });
    await row.getByRole('button', { name:'Editar' }).click();
    await row.locator('input[type="number"]').fill('3');
    await row.getByRole('button', { name:'Salvar' }).click();
    await expect(page.evaluate(() => window.__itpWrites[0])).resolves.toMatchObject({
      table:'product_bom_items', operation:'update', payload:{ quantity_required:3 }
    });
  });
  test('impede salvar quantidade editada igual a zero', async ({ page }) => {
    const row = page.locator('tr').filter({ hasText:'Papel fotográfico Ultra' });
    await row.getByRole('button', { name:'Editar' }).click();
    await row.locator('input[type="number"]').fill('0');
    await row.getByRole('button', { name:'Salvar' }).click();
    await expect(page.evaluate(() => window.__itpWrites)).resolves.toEqual([]);
  });
  test('salva tempo de produção, lote e margem no perfil', async ({ page }) => {
    const inputs = page.locator('input[type="number"]');
    await inputs.nth(1).fill('12');
    await inputs.nth(2).fill('2');
    await inputs.nth(3).fill('40');
    await page.getByRole('button', { name:'Salvar tempo e margem' }).click();
    await expect(page.evaluate(() => window.__itpWrites[0])).resolves.toMatchObject({
      table:'itp_profiles', operation:'update',
      payload:{ production_time_minutes:12, production_batch_quantity:2, min_margin:40 }
    });
  });
  test('rejeita lote zero e margem de 100% sem gravar alterações', async ({ page }) => {
    const inputs = page.locator('input[type="number"]');
    await inputs.nth(2).fill('0');
    await page.getByRole('button', { name:'Salvar tempo e margem' }).click();
    await expect(page.evaluate(() => window.__itpWrites)).resolves.toEqual([]);
    await inputs.nth(2).fill('1');
    await inputs.nth(3).fill('100');
    await page.getByRole('button', { name:'Salvar tempo e margem' }).click();
    await expect(page.evaluate(() => window.__itpWrites)).resolves.toEqual([]);
  });
});
