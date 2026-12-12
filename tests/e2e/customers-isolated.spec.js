import { test, expect } from '@playwright/test';

test.describe('Clientes — operações em ambiente isolado', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/customers-harness.html');
    await expect(page.getByRole('heading', { name: 'Clientes', exact: true })).toBeVisible();
    await expect(page.getByText('Carregando cadastros...')).toHaveCount(0);
  });

  test('carrega clientes, lojistas e indicadores corretos', async ({ page }) => {
    await expect(page.getByText('Ana Silva')).toBeVisible();
    await expect(page.getByText('Loja Geek')).toBeVisible();
    await expect(page.getByText('Loja Otaku')).toBeVisible();
    await expect(page.getByText('Loja Bloqueada')).toBeVisible();
    await expect(page.getByText('Total de cadastros').locator('..').locator('strong')).toHaveText('4');
    await expect(page.locator('.blc-stat').filter({ hasText: 'Clientes' }).locator('strong')).toHaveText('1');
    await expect(page.getByText('Aguardando aprovação: 1')).toBeVisible();
  });

  test('busca por nome, documento e cidade e aplica filtros de tipo e status', async ({ page }) => {
    const search = page.getByPlaceholder('Buscar por nome, documento, telefone ou cidade...');
    await search.fill('Ana Silva');
    await expect(page.getByText('Ana Silva')).toBeVisible();
    await expect(page.getByText('Loja Geek')).toHaveCount(0);

    await search.fill('12.345.678');
    await expect(page.getByText('Loja Geek')).toBeVisible();
    await expect(page.getByText('Loja Otaku')).toHaveCount(0);

    await search.fill('Sumaré');
    await expect(page.getByText('Ana Silva')).toBeVisible();
    await expect(page.getByText('Loja Otaku')).toBeVisible();
    await expect(page.getByText('Loja Geek')).toHaveCount(0);

    await search.fill('');
    await page.locator('.blc-toolbar select').nth(0).selectOption('business');
    await expect(page.getByText('Ana Silva')).toHaveCount(0);
    await expect(page.getByText('Loja Geek')).toBeVisible();

    await page.locator('.blc-toolbar select').nth(1).selectOption('pending');
    await expect(page.getByText('Loja Geek')).toBeVisible();
    await expect(page.getByText('Loja Otaku')).toHaveCount(0);
    await expect(page.getByText('Loja Bloqueada')).toHaveCount(0);
  });

  test('exige nome e cadastra cliente com campos opcionais vazios', async ({ page }) => {
    await page.getByRole('button', { name: 'Novo cliente' }).click();
    const name = page.getByLabel('Nome completo');
    await expect(name).toBeVisible();

    await page.getByRole('button', { name: 'Cadastrar', exact: true }).click();
    await expect(name).toHaveJSProperty('validity.valid', false);
    await expect(page.evaluate(() => window.__customersMockWrites)).resolves.toEqual([]);

    await name.fill('Cliente Teste Isolado');
    await page.getByRole('button', { name: 'Cadastrar', exact: true }).click();

    await expect(page.getByText('Cliente Teste Isolado')).toBeVisible();
    await expect(page.evaluate(() => window.__customersMockWrites)).resolves.toEqual([
      { table: 'customers', operation: 'insert' }
    ]);
  });

  test('cadastra lojista com situação pendente e mantém o status no catálogo', async ({ page }) => {
    await page.getByRole('button', { name: 'Novo lojista' }).click();
    await page.getByLabel('Nome da loja').fill('Loja Teste Atacado');
    await page.getByLabel('Situação do lojista').selectOption('pending');
    await page.getByRole('button', { name: 'Cadastrar', exact: true }).click();

    const row = page.locator('.blc-customer').filter({ hasText: 'Loja Teste Atacado' });
    await expect(row).toBeVisible();
    await expect(row.getByText('Aguardando aprovação')).toBeVisible();
    await expect(page.evaluate(() => window.__customersMockWrites)).resolves.toEqual([
      { table: 'customers', operation: 'insert' }
    ]);
  });

  test('edita cadastro preservando campos não alterados', async ({ page }) => {
    await page.getByRole('button', { name: 'Editar Ana Silva' }).click();
    await page.getByLabel('Nome completo').fill('Ana Silva Atualizada');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();

    const row = page.locator('.blc-customer').filter({ hasText: 'Ana Silva Atualizada' });
    await expect(row).toBeVisible();
    await expect(row).toContainText('(19) 1111-1111');
    await expect(page.evaluate(() => window.__customersMockWrites)).resolves.toEqual([
      { table: 'customers', operation: 'update' }
    ]);
  });

  test('bloqueia exclusão quando existem registros vinculados', async ({ page }) => {
    await page.evaluate(() => {
      window.__customersMockRelations['customer-2'] = ['vendas', 'consignações'];
    });
    await page.getByRole('button', { name: 'Excluir Loja Geek' }).click();
    await expect(page.getByRole('heading', { name: 'Excluir cadastro?' })).toBeVisible();
    await page.getByRole('button', { name: 'Confirmar exclusão' }).click();

    await expect(page.getByText('Loja Geek')).toBeVisible();
    await expect(page.evaluate(() => window.__customersMockWrites)).resolves.toEqual([]);
    await expect(page.evaluate(() => window.__customersMockRpcCalls)).resolves.toEqual([
      { name: 'check_customer_delete_dependencies', args: { p_customer_id: 'customer-2' } }
    ]);
  });

  test('exclui cadastro sem vínculos somente após confirmação', async ({ page }) => {
    await page.getByRole('button', { name: 'Excluir Ana Silva' }).click();
    await expect(page.getByRole('heading', { name: 'Excluir cadastro?' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(page.getByText('Ana Silva')).toBeVisible();
    await expect(page.evaluate(() => window.__customersMockWrites)).resolves.toEqual([]);

    await page.getByRole('button', { name: 'Excluir Ana Silva' }).click();
    await page.getByRole('button', { name: 'Confirmar exclusão' }).click();
    await expect(page.getByText('Ana Silva')).toHaveCount(0);
    await expect(page.evaluate(() => window.__customersMockWrites)).resolves.toEqual([
      { table: 'customers', operation: 'delete' }
    ]);
  });
});
