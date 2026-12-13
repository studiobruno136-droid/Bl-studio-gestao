import { test, expect } from '@playwright/test';

test.describe('Embalagens — operações em ambiente isolado', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/rest/v1/**', async route => {
      const url = new URL(route.request().url());
      const table = url.pathname.split('/').pop();
      if (route.request().method() === 'GET') {
        const rows = table === 'company_settings'
          ? [{ shipping_origin_postal_code: '13843196' }]
          : [];
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) });
      }
      return route.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
    });
    await page.goto('/tests/e2e/fixtures/shipping-packages-harness.html');
    await expect(page.getByRole('heading', { name: 'Embalagens', exact: true })).toBeVisible();
    await expect(page.getByText('Carregando embalagens...')).toHaveCount(0);
  });

  test('carrega o CEP de origem e apresenta estado vazio sem pedidos', async ({ page }) => {
    await expect(page.getByText('13843-196', { exact: true })).toBeVisible();
    await expect(page.getByText('Nenhuma embalagem cadastrada')).toBeVisible();
    await expect(page.getByText('Nenhum pedido online registrado')).toBeVisible();
    await expect(page.getByText(/Frete ainda não está ativo/)).toBeVisible();
  });

  test('impede salvar embalagem com dimensões incompletas', async ({ page }) => {
    await page.getByRole('button', { name: 'Nova embalagem' }).click();
    await page.getByLabel('Nome da embalagem').fill('Caixa de teste');
    await page.getByLabel('Comprimento (cm)').fill('30');
    await page.getByRole('button', { name: 'Salvar embalagem' }).click();

    await expect.poll(() => page.evaluate(() => window.__shippingNotice))
      .toBe('Preencha as três dimensões e o peso vazio juntos, ou deixe todos em branco.');
  });

  test('não permite ativar embalagem sem medidas e peso completo', async ({ page }) => {
    await page.getByRole('button', { name: 'Nova embalagem' }).click();
    await expect(page.getByLabel('Disponível para futuras cotações')).toBeDisabled();
  });
});
