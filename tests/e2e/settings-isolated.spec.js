import { test, expect } from '@playwright/test';

test.describe('Configurações — operações em ambiente isolado', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/settings-harness.html');
    await expect(page.getByRole('heading', { name: 'Configurações', exact: true })).toBeVisible();
    await expect(page.getByText('Carregando dados...')).toHaveCount(0);
  });

  test('carrega dados da empresa e salva alterações no mock', async ({ page }) => {
    await expect(page.locator('input[name="company_name"]')).toHaveValue('B&L Studio');
    await page.locator('input[name="company_name"]').fill('B&L Studio Teste');
    await page.getByRole('button', { name: 'Salvar dados da empresa' }).click();
    await expect(page.getByText('Dados da empresa salvos com sucesso!')).toBeVisible();
    await expect(page.evaluate(() => window.__settingsMockWrites)).resolves.toEqual([
      { table: 'company_settings', operation: 'upsert' }
    ]);
  });

  test('seções avançadas de configurações exibem seus controles', async ({ page }) => {
    await page.locator('.settings-menu-item').filter({ hasText: 'Parâmetros de custos' }).click();
    await expect(page.getByRole('heading', { name: 'Parâmetros de custos' })).toBeVisible();
    await expect(page.getByLabel('Mão de obra por hora (R$)')).toBeVisible();
    await expect(page.getByLabel('Custo da energia elétrica por kWh (R$)')).toBeVisible();

    await page.locator('.settings-menu-item').filter({ hasText: 'Preferências do sistema' }).click();
    await expect(page.getByRole('heading', { name: 'Preferências do sistema' })).toBeVisible();
    await expect(page.getByLabel('Modo padrão ao abrir o PDV')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Salvar preferência' })).toBeVisible();

    await page.locator('.settings-menu-item').filter({ hasText: 'Segurança' }).click();
    await expect(page.getByRole('heading', { name: 'Segurança' })).toBeVisible();
    await expect(page.getByLabel('E-mail atual')).toBeVisible();
    await expect(page.getByLabel('Novo e-mail')).toBeVisible();
    await expect(page.getByLabel('Nova senha', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Confirmar nova senha')).toBeVisible();

    await page.locator('.settings-menu-item').filter({ hasText: 'Histórico de alterações' }).click();
    await expect(page.getByRole('heading', { name: 'Histórico de alterações' })).toBeVisible();
  });

  test('lista equipamentos e apresenta consumo por hora', async ({ page }) => {
    await page.locator('.settings-menu-item').filter({ hasText: 'Equipamentos' }).click();
    await expect(page.getByRole('heading', { name: 'Epson EcoTank' })).toBeVisible();
    await expect(page.getByText('0.0120 kWh')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Prensa térmica' })).toBeVisible();
  });

  test('cadastra equipamento e valida potência obrigatória', async ({ page }) => {
    await page.locator('.settings-menu-item').filter({ hasText: 'Equipamentos' }).click();
    await page.getByRole('button', { name: 'Novo equipamento' }).click();
    const name = page.locator('input[name="name"]');
    const power = page.locator('input[name="power_watts"]');
    await expect(name).toBeVisible();
    await page.getByRole('button', { name: 'Salvar equipamento' }).click();
    await expect(name).toHaveJSProperty('validity.valid', false);
    await name.fill('Laser teste');
    await power.fill('45');
    await page.getByRole('button', { name: 'Salvar equipamento' }).click();
    await expect(page.getByRole('heading', { name: 'Laser teste' })).toBeVisible();
    await expect(page.evaluate(() => window.__settingsMockWrites)).resolves.toContainEqual(
      { table: 'itp_equipment', operation: 'insert' }
    );
  });

  test('edita e alterna o status operacional do equipamento', async ({ page }) => {
    await page.locator('.settings-menu-item').filter({ hasText: 'Equipamentos' }).click();
    const equipment = page.locator('.settings-equipment-item').filter({ hasText: 'Prensa térmica' });
    await equipment.locator('.settings-equipment-actions button').nth(0).click();
    await page.locator('input[name="model"]').fill('Modelo atualizado');
    await page.getByRole('button', { name: 'Salvar equipamento' }).click();
    await expect(page.getByText('Modelo: Modelo atualizado')).toBeVisible();
    const updated = page.locator('.settings-equipment-item').filter({ hasText: 'Prensa térmica' });
    await updated.locator('.settings-equipment-actions button').nth(1).click();
    await expect(page.getByText('Status do equipamento atualizado.')).toBeVisible();
  });

  test('impede excluir equipamento vinculado ao ITP e permite excluir equipamento sem vínculo', async ({ page }) => {
    await page.locator('.settings-menu-item').filter({ hasText: 'Equipamentos' }).click();
    page.on('dialog', dialog => dialog.accept());
    const linked = page.locator('.settings-equipment-item').filter({ hasText: 'Epson EcoTank' });
    await linked.locator('.settings-equipment-actions button').nth(2).click();
    await expect(page.getByText(/já está vinculado a um cálculo do ITP/i)).toBeVisible();
    const unlinked = page.locator('.settings-equipment-item').filter({ hasText: 'Prensa térmica' });
    await unlinked.locator('.settings-equipment-actions button').nth(2).click();
    await expect(page.getByRole('heading', { name: 'Prensa térmica' })).toHaveCount(0);
  });
});
