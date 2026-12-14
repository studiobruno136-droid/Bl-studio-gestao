import { test, expect } from '@playwright/test';

test.describe('Dashboard e Atributos — ambiente isolado', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/dashboard-attributes-harness.html');
    await expect(page.getByRole('button', { name: 'Dashboard' })).toBeVisible();
  });

  test('Dashboard carrega contagens e atalhos', async ({ page }) => {
    await page.getByRole('button', { name: 'Dashboard' }).click();
    await expect(page.getByRole('heading', { name: 'Visão geral' })).toBeVisible();
    await expect(page.getByText('Produtos cadastrados')).toBeVisible();
    await expect(page.locator('.stat-card .stat-label').filter({ hasText: /^Matérias-primas$/ })).toBeVisible();
    await expect(page.getByText('Ordens de produção')).toBeVisible();
    await expect(page.getByText('Vendas registradas')).toBeVisible();
    await expect(page.locator('.stat-card').nth(0).locator('.stat-value')).toHaveText('12');
    await expect(page.locator('.stat-card').nth(1).locator('.stat-value')).toHaveText('5');
    await expect(page.locator('.stat-card').nth(2).locator('.stat-value')).toHaveText('3');
    await expect(page.locator('.stat-card').nth(3).locator('.stat-value')).toHaveText('8');
  });

  test('Dashboard atalhos navegam para os módulos', async ({ page }) => {
    await page.getByRole('button', { name: 'Dashboard' }).click();
    await page.getByRole('button', { name: /Cadastrar matéria-prima/ }).click();
    await expect(page.getByRole('heading', { name: 'Matérias-primas' })).toBeVisible();
    await page.getByRole('button', { name: 'Dashboard' }).click();
    await page.getByRole('button', { name: /Registrar venda/ }).click();
    await expect(page.getByRole('heading', { name: 'Venda', exact: true })).toBeVisible();
    await page.getByRole('button', { name: /Venda padrão/ }).click();
    await expect(page.locator('.sales-workspace')).toBeVisible();
    await expect(page.locator('.sales-workspace').getByRole('heading', { name: 'Venda padrão' })).toBeVisible();
  });

  test('Atributos carrega biblioteca, opções e indicadores', async ({ page }) => {
    await page.getByRole('button', { name: 'Atributos' }).click();
    await expect(page.getByRole('heading', { name: 'Atributos', exact: true })).toBeVisible();
    await expect(page.getByText('Cor', { exact: true })).toBeVisible();
    await expect(page.getByText('Tamanho', { exact: true })).toBeVisible();
    await expect(page.getByText('Preto', { exact: true })).toBeVisible();
    await expect(page.locator('.mini-stats').getByText('Atributos ativos').locator('..').locator('b')).toHaveText('2');
    await expect(page.locator('.mini-stats').getByText('Opções cadastradas e ativas').locator('..').locator('b')).toHaveText('3');
  });

  test('Atributos pesquisa por nome e opção', async ({ page }) => {
    await page.getByRole('button', { name: 'Atributos' }).click();
    await page.getByPlaceholder('Buscar atributo ou opção...').fill('Preto');
    await expect(page.getByText('Cor', { exact: true })).toBeVisible();
    await expect(page.getByText('Tamanho', { exact: true })).toHaveCount(0);
    await page.getByPlaceholder('Buscar atributo ou opção...').fill('Tamanho');
    await expect(page.getByText('Tamanho', { exact: true })).toBeVisible();
    await expect(page.getByText('Cor', { exact: true })).toHaveCount(0);
  });

  test('cadastra atributo e adiciona opção', async ({ page }) => {
    await page.getByRole('button', { name: 'Atributos' }).click();
    await page.getByRole('button', { name: 'Novo atributo' }).click();
    await page.getByLabel('Nome do atributo').fill('Acabamento');
    await page.getByRole('button', { name: 'Salvar atributo' }).click();
    await expect(page.getByText('Acabamento', { exact: true })).toBeVisible();
    await page.getByLabel('Nova opção para Acabamento').fill('Dourado');
    const optionForm = page.locator('form').filter({ has: page.getByLabel('Nova opção para Acabamento') });
    await optionForm.getByRole('button', { name: 'Adicionar opção' }).click();
    await expect(page.getByText('Dourado', { exact: true })).toBeVisible();
    await expect(page.evaluate(() => window.__dashboardAttributesWrites.map(item => item.table))).resolves.toEqual(['attributes', 'attribute_options']);
  });

  test('edita atributo e arquiva e reativa opção', async ({ page }) => {
    await page.getByRole('button', { name: 'Atributos' }).click();
    const cor = page.locator('section').filter({ has: page.getByText('Cor', { exact: true }) }).first();
    await cor.getByRole('button', { name: 'Editar nome' }).click();
    await page.getByLabel('Nome do atributo').fill('Cor principal');
    await page.getByRole('button', { name: 'Salvar atributo' }).click();
    await expect(page.getByText('Cor principal', { exact: true })).toBeVisible();

    page.once('dialog', dialog => dialog.accept());
    await page.getByTitle('Arquivar opção').first().click();
    await expect(page.getByText('Arquivada')).toBeVisible();

    page.once('dialog', dialog => dialog.accept());
    await page.getByTitle('Reativar opção').first().click();
    await expect(page.getByTitle('Arquivar opção').first()).toBeVisible();
  });
});
