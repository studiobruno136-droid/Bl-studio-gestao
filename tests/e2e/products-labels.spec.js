import { test, expect } from '@playwright/test';

test.describe('Produtos — impressão de etiquetas em ambiente isolado', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/barcode-printer-harness.html');
    await expect(page.getByRole('heading', { name: 'Imprimir etiquetas' })).toBeVisible();
  });

  test('exibe somente variações com código de barras', async ({ page }) => {
    await expect(page.getByText('Variações com código de barras')).toBeVisible();
    await expect(page.getByText('BL-TEST-001')).toBeVisible();
    await expect(page.getByText('BL-TEST-002')).toBeVisible();
    await expect(page.getByText('BL-TEST-004')).toBeVisible();
    await expect(page.getByText('QD-TEST-003')).toHaveCount(0);
    await expect(page.getByText('3', { exact: true })).toBeVisible();
  });

  test('filtra por nome, SKU e código de barras', async ({ page }) => {
    const search = page.getByPlaceholder('Buscar produto, variação, SKU ou código...');

    await search.fill('BL-TEST-002');
    await expect(page.getByText('BL-TEST-002')).toBeVisible();
    await expect(page.getByText('BL-TEST-001')).toHaveCount(0);

    await search.fill('QD-TEST-004');
    await expect(page.getByText('BL-TEST-004')).toBeVisible();
    await expect(page.getByText('BL-TEST-002')).toHaveCount(0);

    await search.fill('Quadro de teste A');
    await expect(page.getByText('BL-TEST-001')).toBeVisible();
    await expect(page.getByText('BL-TEST-004')).toHaveCount(0);
  });

  test('calcula etiquetas e folhas, limita quantidade e limpa seleção', async ({ page }) => {
    const quantityInputs = page.getByLabel('Quantidade');

    await expect(page.getByText('Etiquetas selecionadas')).toBeVisible();
    await expect(page.getByText('Folhas necessárias')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Imprimir 0 etiqueta(s)' })).toBeDisabled();

    await quantityInputs.nth(0).fill('34');
    await expect(page.getByText('34', { exact: true })).toBeVisible();
    await expect(page.getByText('2', { exact: true })).toBeVisible();

    await quantityInputs.nth(0).fill('99999');
    await expect(quantityInputs.nth(0)).toHaveValue('3300');

    await page.getByRole('button', { name: 'Limpar seleção' }).click();
    await expect(page.getByRole('button', { name: 'Imprimir 0 etiqueta(s)' })).toBeDisabled();
  });

  test('seleciona os resultados e permite fechar a tela', async ({ page }) => {
    await page.getByRole('button', { name: 'Selecionar resultados' }).click();
    await expect(page.getByRole('button', { name: 'Imprimir 3 etiqueta(s)' })).toBeEnabled();

    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.locator('#closed')).toHaveText('Tela fechada');
  });
});
