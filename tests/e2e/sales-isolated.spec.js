import { test, expect } from '@playwright/test';

test.describe('Vendas/PDV — operações isoladas', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/sales-harness.html');
    await expect(page.getByRole('heading', { name: 'Venda', exact: true })).toBeVisible();
    await expect(page.getByText('Carregando produtos...')).toHaveCount(0);
  });

  test('abre no modo padrão e carrega o catálogo fictício', async ({ page }) => {
    await expect(page.getByRole('button', { name: /Venda padrão/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.sales-pdv-product')).toHaveCount(0);
    await page.getByLabel('Buscar produto manualmente').fill('Quadro');
    await expect(page.getByText('Quadro Teste', { exact: true })).toBeVisible();
    await expect(page.getByText('Quadro sem preço', { exact: true })).toBeVisible();
  });

  test('impede adicionar produto sem preço de varejo', async ({ page }) => {
    await page.getByLabel('Buscar produto manualmente').fill('Quadro sem preço');
    const product = page.locator('.sales-pdv-product').filter({ hasText: 'Quadro sem preço' });
    await expect(product).toBeVisible();
    const selectButton = product.locator('.sales-pdv-product-select');
    await expect(selectButton).toBeDisabled();
    await expect(selectButton).toHaveAttribute('title', /preço de varejo/);
  });

  test('adiciona produto com preço ao carrinho', async ({ page }) => {
    await page.getByLabel('Buscar produto manualmente').fill('Quadro Teste');
    const product = page.locator('.sales-pdv-product').filter({ hasText: 'Quadro Teste' });
    await expect(product).toBeVisible();
    await product.getByRole('button', { name: /Adicionar Quadro Teste/ }).click();
    await expect(page.getByText('Subtotal')).toBeVisible();
    const cartItem = page.locator('.sales-pdv-cart-item').filter({ hasText: 'Quadro Teste' });
    await expect(cartItem).toBeVisible();
    await expect(cartItem).toContainText('R$ 20,00');
  });

  test('valida código de barras não cadastrado', async ({ page }) => {
    await page.getByLabel('Leitura com leitor USB').locator('..').getByRole('textbox').fill('CODIGO-INEXISTENTE');
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(page.getByText(/não encontrado/)).toBeVisible();
  });

  test('alterna para atacado e exige seleção de lojista para finalizar', async ({ page }) => {
    await page.getByRole('button', { name: /Atacadista/ }).click();
    await expect(page.getByLabel('Parceiro \/ lojista')).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Parceiro \/ lojista' })).toBeVisible();
  });
});
