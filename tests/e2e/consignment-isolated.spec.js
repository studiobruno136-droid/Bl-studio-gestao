import { test, expect } from '@playwright/test';

test.describe('Consignação — operações em ambiente isolado', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/consignment-harness.html');
    await expect(page.getByRole('heading', { name: 'Consignação', exact: true })).toBeVisible();
    await expect(page.getByText('Carregando dados da consignação...')).toHaveCount(0);
    await page.locator('select').first().selectOption('partner-1');
  });

  test('carrega lojista, remessa e indicadores financeiros', async ({ page }) => {
    await expect(page.locator('select').first()).toHaveValue('partner-1');
    await expect(page.getByText('Remessa #101')).toBeVisible();
    await expect(page.getByText('Saldo pendente', { exact: true })).toBeVisible();
    await expect(page.getByText('Total recebido', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Valor devido pelos quadros', { exact: true })).toBeVisible();
    await expect(page.getByText('Quadros não devolvidos', { exact: true })).toBeVisible();
  });

  test('mostra saldo físico na visão geral e permite pesquisar', async ({ page }) => {
    await page.getByRole('button', { name: /Quadros em consignação/ }).click();
    await expect(page.getByRole('heading', { name: 'Quadros atualmente em consignação' })).toBeVisible();
    await expect(page.getByText('Quadro Levi', { exact: true })).toBeVisible();
    await expect(page.getByPlaceholder('Buscar quadro, código ou loja...')).toBeVisible();
    await page.getByPlaceholder('Buscar quadro, código ou loja...').fill('inexistente');
    await expect(page.getByText('Nenhum quadro corresponde à sua busca.')).toBeVisible();
  });

  test('registra venda informada sem exceder quantidade disponível', async ({ page }) => {
    await page.getByRole('button', { name: /Remessa #101/ }).click();
    await page.locator('input[type="number"]').last().fill('2');
    await page.getByRole('button', { name: 'Registrar vendidos' }).click();
    await expect(page.getByRole('status')).toContainText('Venda informada registrada apenas no controle');
    await expect(page.evaluate(() => window.__consignmentWrites.some(x => x.table === 'consignment_sales' && x.operation === 'insert'))).resolves.toBe(true);
  });

  test('aceita pagamento acima do saldo e registra o excedente como crédito', async ({ page }) => {
    await page.getByLabel('Valor recebido (R$)').fill('999');
    await page.getByRole('button', { name: 'Registrar pagamento' }).click();
    await expect(page.getByRole('status')).toContainText('Pagamento de R$ 999,00 registrado');
    await expect(page.evaluate(() => window.__consignmentWrites.some(x => x.table === 'consignment_payments' && x.operation === 'insert' && Number(x.payload.amount) === 999))).resolves.toBe(true);
    await expect(page.getByText('Saldo em haver', { exact: true })).toBeVisible();
  });

  test('registra pagamento válido no mock', async ({ page }) => {
    await page.getByLabel('Valor recebido (R$)').fill('10');
    await page.getByRole('button', { name: 'Registrar pagamento' }).click();
    await expect(page.getByRole('status')).toContainText('Pagamento de R$ 10,00 registrado');
    await expect(page.evaluate(() => window.__consignmentWrites.some(x => x.table === 'consignment_payments' && x.operation === 'insert'))).resolves.toBe(true);
  });
});
