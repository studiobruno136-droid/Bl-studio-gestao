import { test, expect } from '@playwright/test';

test.describe('Produtos — impressão de etiquetas por estoque disponível', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/barcode-printer-harness.html');
    await expect(page.getByRole('heading', { name: 'Imprimir etiquetas' })).toBeVisible();
  });

  test('estoque atual gera uma etiqueta por unidade vendável', async ({ page }) => {
    await expect(page.getByText('Etiquetas na prévia')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Imprimir 5 etiqueta(s)' })).toBeEnabled();
    await expect(page.getByTestId('label-preview-variant-1').getByText('3', { exact: true })).toBeVisible();
    await expect(page.getByTestId('label-preview-variant-4').getByText('2', { exact: true })).toBeVisible();
    await expect(page.getByText('BL-TEST-002')).toHaveCount(0);
    await expect(page.getByText('BL-CUSTOM-001')).toHaveCount(0);
    await expect(page.getByText(/1 variação\(ões\).*não possuem código de barras/)).toBeVisible();
  });

  test('período busca movimentos de entrada e usa o saldo atual, não a quantidade histórica', async ({ page }) => {
    await page.getByRole('button', { name: 'Por período de entrada' }).click();
    await page.getByLabel('Data inicial').fill('2026-12-01');
    await page.getByLabel('Data final').fill('2026-12-10');
    await page.getByRole('button', { name: 'Buscar lançamentos' }).click();

    await expect(page.getByRole('status').filter({ hasText: 'variação(ões) do período' })).toBeVisible();
    await expect(page.locator('#query-range')).toContainText('2026-12-01T');
    await expect(page.locator('#query-range')).toContainText('2026-12-11T');
    await expect(page.getByRole('button', { name: 'Imprimir 5 etiqueta(s)' })).toBeEnabled();
    await expect(page.getByTestId('label-preview-variant-1').getByText('3', { exact: true })).toBeVisible();
    await expect(page.getByTestId('label-preview-variant-1').getByText('5', { exact: true })).toHaveCount(0);
    await expect(page.getByText('BL-TEST-002')).toHaveCount(0);
    await expect(page.getByText('BL-CUSTOM-001')).toHaveCount(0);
  });

  test('não permite buscar intervalo inválido', async ({ page }) => {
    await page.getByRole('button', { name: 'Por período de entrada' }).click();
    await page.getByLabel('Data inicial').fill('2026-12-10');
    await page.getByLabel('Data final').fill('2026-12-01');
    await page.getByRole('button', { name: 'Buscar lançamentos' }).click();
    await expect(page.getByRole('alert')).toHaveText('Informe um intervalo de datas válido.');
    await expect(page.getByRole('button', { name: 'Imprimir 0 etiqueta(s)' })).toBeDisabled();
  });

  test('pesquisa filtra a prévia e permite fechar a tela', async ({ page }) => {
    await page.getByPlaceholder('Buscar produto, variação, SKU ou código...').fill('BL-TEST-004');
    await expect(page.getByTestId('label-preview-variant-4')).toBeVisible();
    await expect(page.getByTestId('label-preview-variant-1')).toHaveCount(0);
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.locator('#closed')).toHaveText('Tela fechada');
  });
});
