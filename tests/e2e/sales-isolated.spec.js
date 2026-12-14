import { test, expect } from '@playwright/test';

async function chooseMode(page, mode = 'Venda padrão') {
  await page.getByRole('button', { name: new RegExp(mode) }).click();
  await expect(page.locator('.sales-workspace')).toBeVisible();
}

test.describe('Vendas/PDV — operações isoladas', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/sales-harness.html');
    await expect(page.getByRole('heading', { name: 'Venda', exact: true })).toBeVisible();
    await expect(page.getByText('Carregando produtos...')).toHaveCount(0);
  });

  test('abre na seleção de modo e carrega o catálogo fictício no modo padrão', async ({ page }) => {
    await expect(page.getByRole('button', { name: /Venda padrão/ })).toBeVisible();
    await expect(page.locator('.sales-pdv-product')).toHaveCount(0);
    await chooseMode(page);
    await page.getByLabel('Buscar produto ou ler código de barras').fill('Quadro');
    await expect(page.getByText('Quadro Teste', { exact: true })).toBeVisible();
    await expect(page.getByText('Quadro sem preço', { exact: true })).toBeVisible();
  });

  test('impede adicionar produto sem preço de varejo', async ({ page }) => {
    await chooseMode(page);
    await page.getByLabel('Buscar produto ou ler código de barras').fill('Quadro sem preço');
    const product = page.locator('.sales-pdv-product').filter({ hasText: 'Quadro sem preço' });
    await expect(product).toBeVisible();
    const selectButton = product.locator('.sales-pdv-product-select');
    await expect(selectButton).toBeDisabled();
    await expect(selectButton).toHaveAttribute('title', /preço de varejo/);
  });

  test('adiciona produto com preço ao carrinho', async ({ page }) => {
    await chooseMode(page);
    await page.getByLabel('Buscar produto ou ler código de barras').fill('Quadro Teste');
    const product = page.locator('.sales-pdv-product').filter({ hasText: 'Quadro Teste' });
    await expect(product).toBeVisible();
    await product.getByRole('button', { name: /Adicionar Quadro Teste ao carrinho/ }).click();
    await expect(page.getByText('Subtotal')).toBeVisible();
    const cartItem = page.locator('.sales-pdv-cart-item').filter({ hasText: 'Quadro Teste' });
    await expect(cartItem).toBeVisible();
    await expect(cartItem).toContainText('R$ 20,00');
  });

  test('valida código de barras não cadastrado pelo campo unificado', async ({ page }) => {
    await chooseMode(page);
    const search = page.getByLabel('Buscar produto ou ler código de barras');
    await search.fill('CODIGO-INEXISTENTE');
    await search.press('Enter');
    await expect(page.locator('.sales-pdv-alert.error')).toContainText('não foi encontrado');
  });

  test('alterna para atacado e apresenta a seleção de lojista', async ({ page }) => {
    await chooseMode(page, 'Atacadista');
    await expect(page.getByLabel(/Parceiro \/ lojista/)).toBeVisible();
    await expect(page.getByRole('combobox', { name: /Parceiro \/ lojista/ })).toBeVisible();
  });
});
