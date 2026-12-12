import { test, expect } from '@playwright/test';

test.describe('Fornecedores — operações em ambiente isolado', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/suppliers-harness.html');
    await expect(page.getByRole('heading', { name: 'Fornecedores', exact: true })).toBeVisible();
    await expect(page.getByText('Carregando fornecedores...')).toHaveCount(0);
  });

  test('carrega a lista e os indicadores de fornecedores fictícios', async ({ page }) => {
    await expect(page.getByText('Papelaria Alfa')).toBeVisible();
    await expect(page.getByText('MDF Beta')).toBeVisible();
    await expect(page.getByText('Fornecedores cadastrados').locator('..').locator('b')).toHaveText('2');
    await expect(page.getByText('Com telefone').locator('..').locator('b')).toHaveText('2');
    await expect(page.getByText('Com e-mail').locator('..').locator('b')).toHaveText('1');
  });

  test('busca por nome, documento e cidade', async ({ page }) => {
    const search = page.getByPlaceholder('Buscar fornecedor...');
    await search.fill('Papelaria');
    await expect(page.getByText('Papelaria Alfa')).toBeVisible();
    await expect(page.getByText('MDF Beta')).toHaveCount(0);

    await search.fill('12.345.678');
    await expect(page.getByText('MDF Beta')).toBeVisible();
    await expect(page.getByText('Papelaria Alfa')).toHaveCount(0);

    await search.fill('Sumaré');
    await expect(page.getByText('Papelaria Alfa')).toBeVisible();
    await expect(page.getByText('MDF Beta')).toHaveCount(0);
  });

  test('exige nome e cadastra fornecedor com os demais campos opcionais', async ({ page }) => {
    await page.getByRole('button', { name: 'Novo fornecedor' }).click();
    const name = page.getByLabel('Nome / Razão social *');
    await expect(name).toBeVisible();

    await page.getByRole('button', { name: 'Cadastrar fornecedor' }).click();
    await expect(name).toHaveJSProperty('validity.valid', false);
    await expect(page.evaluate(() => window.__suppliersMockWrites)).resolves.toEqual([]);

    await name.fill('Fornecedor Teste Isolado');
    await page.getByRole('button', { name: 'Cadastrar fornecedor' }).click();

    await expect(page.getByText('Fornecedor Teste Isolado')).toBeVisible();
    await expect(page.evaluate(() => window.__suppliersMockWrites)).resolves.toEqual([
      { table: 'suppliers', operation: 'insert' }
    ]);
  });

  test('visualiza e edita fornecedor sem perder campos não alterados', async ({ page }) => {
    const row = page.getByRole('row').filter({ hasText: 'Papelaria Alfa' });
    await row.getByTitle('Visualizar').click();

    const detailsModal = page.locator('.modal').last();
    await expect(detailsModal.getByRole('heading', { name: 'Dados do fornecedor' })).toBeVisible();
    await expect(detailsModal.getByText('contato@alfa.test', { exact: true })).toBeVisible();

    await detailsModal.getByRole('button', { name: 'Editar' }).click();
    const name = page.getByLabel('Nome / Razão social *');
    await name.fill('Papelaria Alfa Atualizada');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();

    await expect(page.getByText('Papelaria Alfa Atualizada')).toBeVisible();
    const updatedRow = page.getByRole('row').filter({ hasText: 'Papelaria Alfa Atualizada' });
    await expect(updatedRow.getByText('contato@alfa.test', { exact: true })).toBeVisible();
    await expect(page.evaluate(() => window.__suppliersMockWrites)).resolves.toEqual([
      { table: 'suppliers', operation: 'update' }
    ]);
  });

  test('exclui apenas após confirmação', async ({ page }) => {
    const row = page.getByRole('row').filter({ hasText: 'MDF Beta' });
    page.on('dialog', dialog => dialog.accept());
    await row.getByTitle('Excluir').click();

    await expect(page.getByText('MDF Beta')).toHaveCount(0);
    await expect(page.evaluate(() => window.__suppliersMockWrites)).resolves.toEqual([
      { table: 'suppliers', operation: 'delete' }
    ]);
  });
});
