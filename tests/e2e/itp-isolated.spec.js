import { test, expect } from '@playwright/test';

function fieldInput(page, label) {
  return page.locator('label').filter({ hasText: label }).locator('..').locator('input');
}

test.describe('ITP — operações em ambiente isolado', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/itp-harness.html');
    await expect(page.getByRole('heading', { name: 'ITP - Índice Técnico de Produção' })).toBeVisible();
    await expect(page.getByText('Carregando dados do ITP...')).toHaveCount(0);
  });

  test('carrega ficha compartilhada, materiais, equipamentos e cálculo de custos', async ({ page }) => {
    await expect(page.locator('select').first()).toHaveValue('profile-1');
    await expect(page.locator('div').filter({ hasText: /^Ficha A4 Normal$/ }).last()).toBeVisible();
    await expect(page.getByText('Papel fotográfico Ultra', { exact: true })).toBeVisible();
    await expect(page.getByText('Epson L3250', { exact: true })).toBeVisible();
    await expect(page.getByText('Custo técnico congelado')).toBeVisible();
    await expect(page.getByText('R$ 2,50')).toBeVisible();
  });

  test('adiciona uma matéria-prima à ficha compartilhada com usuário autenticado', async ({ page }) => {
    await page.locator('select').nth(1).selectOption('material-2');
    await page.locator('input[type="number"]').first().fill('2');
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(page.getByText('MDF A4 3mm', { exact: true })).toBeVisible();
    await expect(page.evaluate(() => window.__itpWrites[0])).resolves.toMatchObject({
      table: 'itp_material_items',
      operation: 'insert',
      payload: { user_id: 'test-user', itp_profile_id: 'profile-1', raw_material_id: 'material-2', quantity_required: 2 }
    });
    await expect(page.evaluate(() => window.__itpAuthCalls)).resolves.toBe(1);
  });

  test('impede adicionar matéria-prima com quantidade zero', async ({ page }) => {
    await page.locator('select').nth(1).selectOption('material-2');
    await page.locator('input[type="number"]').first().fill('0');
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(page.evaluate(() => window.__itpWrites)).resolves.toEqual([]);
    await expect(page.evaluate(() => window.__itpLastNotice)).resolves.toContain('maior que zero');
  });

  test('permite editar quantidade da ficha e persiste o valor', async ({ page }) => {
    const row = page.locator('tr').filter({ hasText: 'Papel fotográfico Ultra' });
    await row.getByRole('button', { name: 'Editar' }).click();
    await row.locator('input[type="number"]').fill('3');
    await row.locator('button').first().click();
    await expect(page.evaluate(() => window.__itpWrites[0])).resolves.toMatchObject({
      table: 'itp_material_items', operation: 'update', payload: { quantity_required: 3 }
    });
  });

  test('impede salvar quantidade editada igual a zero', async ({ page }) => {
    const row = page.locator('tr').filter({ hasText: 'Papel fotográfico Ultra' });
    await row.getByRole('button', { name: 'Editar' }).click();
    await row.locator('input[type="number"]').fill('0');
    await row.locator('button').first().click();
    await expect(page.evaluate(() => window.__itpWrites)).resolves.toEqual([]);
  });

  test('salva tempo de produção, lote e margem no perfil compartilhado', async ({ page }) => {
    await fieldInput(page, 'Tempo total de produção (minutos)').fill('12');
    await fieldInput(page, 'Quantidade produzida nesse tempo').fill('2');
    await fieldInput(page, 'Margem desejada sobre o preço de venda (%)').fill('40');
    await page.getByRole('button', { name: 'Salvar tempo e margem' }).click();
    await expect(page.evaluate(() => window.__itpWrites[0])).resolves.toMatchObject({
      table: 'itp_profiles',
      operation: 'update',
      payload: { production_time_minutes: 12, production_batch_quantity: 2, min_margin: 40 }
    });
  });

  test('rejeita lote zero e margem de 100% sem gravar alterações', async ({ page }) => {
    await fieldInput(page, 'Quantidade produzida nesse tempo').fill('0');
    await page.getByRole('button', { name: 'Salvar tempo e margem' }).click();
    await expect(page.evaluate(() => window.__itpWrites)).resolves.toEqual([]);
    await fieldInput(page, 'Quantidade produzida nesse tempo').fill('1');
    await fieldInput(page, 'Margem desejada sobre o preço de venda (%)').fill('100');
    await page.getByRole('button', { name: 'Salvar tempo e margem' }).click();
    await expect(page.evaluate(() => window.__itpWrites)).resolves.toEqual([]);
  });
});
