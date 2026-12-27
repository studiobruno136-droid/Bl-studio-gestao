import { test, expect } from '@playwright/test';

test.describe('Auditoria aprofundada — Histórico de vendas', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/sales-history-harness.html');
  });

  test('mantém histórico recolhido até o usuário abrir e carrega vendas recentes', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Abrir histórico' })).toBeVisible();
    await expect(page.getByText('Venda nº 1001')).toHaveCount(0);
    await page.getByRole('button', { name: 'Abrir histórico' }).click();
    await expect(page.getByText('Venda nº 1001')).toBeVisible();
    await expect(page.getByText('Venda nº 1000')).toBeVisible();
  });

  test('filtra histórico por cliente e número da venda', async ({ page }) => {
    await page.getByRole('button', { name: 'Abrir histórico' }).click();
    const search=page.getByPlaceholder(/Buscar por número ou cliente/i);
    await search.fill('Cliente Teste');
    await expect(page.getByText('Venda nº 1001')).toBeVisible();
    await search.fill('1000');
    await expect(page.getByText('Venda nº 1000')).toBeVisible();
    await expect(page.getByText('Venda nº 1001')).toHaveCount(0);
  });

  test('exibe detalhes completos, itens, pagamentos, recebido e troco', async ({ page }) => {
    await page.getByRole('button', { name: 'Abrir histórico' }).click();
    await page.getByRole('button', { name: 'Exibir' }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByText('Quadro Teste')).toBeVisible();
    await expect(page.getByText('Recebido: R$ 25,00; Troco: R$ 5,00')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Preparar comprovante no WhatsApp' })).toBeVisible();
  });

  test('atualiza andamento e grava trilha de auditoria', async ({ page }) => {
    await page.getByRole('button', { name: 'Abrir histórico' }).click();
    await page.getByRole('button', { name: 'Exibir' }).first().click();
    await page.getByRole('button', { name: 'Marcar pronto' }).click();
    await expect(page.getByText('Situação do pedido atualizada.')).toBeVisible();
    const state=await page.evaluate(()=>window.__salesHistoryState);
    expect(state.sales[0].fulfillment_status).toBe('ready');
    expect(state.sales_activity_log[0]).toMatchObject({
      action:'fulfillment_status_changed',
      previous_value:{fulfillment_status:'pending'},
      new_value:{fulfillment_status:'ready'}
    });
  });

  test('corrige forma de pagamento, calcula taxa e registra alteração', async ({ page }) => {
    await page.getByRole('button', { name: 'Abrir histórico' }).click();
    await page.getByRole('button', { name: 'Exibir' }).first().click();
    await page.getByRole('button', { name: 'Corrigir forma' }).click();
    await page.locator('.sales-history-edit-payment select').selectOption('credit_card');
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText('Forma de pagamento atualizada. A correção também foi registrada no histórico da venda.')).toBeVisible();
    const state=await page.evaluate(()=>window.__salesHistoryState);
    expect(state.sales[0].sale_payments[0]).toMatchObject({
      payment_method:'credit_card',fee_rate:2.5,fee_amount:0.5,net_amount:19.5
    });
    expect(state.sales_activity_log[0].action).toBe('payment_method_changed');
  });

  test('cancela somente rascunho e preserva registro de auditoria', async ({ page }) => {
    page.on('dialog',dialog=>dialog.accept());
    await page.getByRole('button', { name: 'Abrir histórico' }).click();
    await page.getByRole('button', { name: 'Exibir' }).nth(1).click();
    await page.getByRole('button', { name: 'Cancelar rascunho' }).click();
    await expect(page.getByText('Rascunho cancelado.')).toBeVisible();
    const state=await page.evaluate(()=>window.__salesHistoryState);
    expect(state.sales[1].status).toBe('cancelled');
    expect(state.sales_activity_log[0].action).toBe('draft_sale_cancelled');
  });

  test('prepara comprovante de venda com telefone e texto preenchido no WhatsApp', async ({ page }) => {
    await page.evaluate(()=>{window.__openedUrl='';window.open=(url)=>{window.__openedUrl=url;};});
    await page.getByRole('button', { name: 'Abrir histórico' }).click();
    await page.getByRole('button', { name: 'Exibir' }).first().click();
    await page.getByRole('button', { name: 'Preparar comprovante no WhatsApp' }).click();
    const url=await page.evaluate(()=>window.__openedUrl);
    expect(url).toContain('wa.me/5511999990000');
    expect(decodeURIComponent(url)).toContain('Comprovante da venda nº 1001');
    expect(decodeURIComponent(url)).toContain('Troco: R$ 5,00');
  });
  test('gera comprovante manual de varejo sem alterar a venda', async ({ page }) => {
    await page.evaluate(() => {
      window.__printedReceipt = '';
      window.open = () => ({ document: {
        open() {},
        write(html) { window.__printedReceipt = html; },
        close() {}
      }});
    });
    await page.getByRole('button', { name: 'Abrir histórico' }).click();
    await page.getByRole('button', { name: 'Exibir' }).first().click();
    await page.getByRole('button', { name: 'Gerar comprovante' }).click();
    await expect.poll(() => page.evaluate(() => window.__printedReceipt)).toContain('COMPROVANTE DE VENDA');
    await expect.poll(() => page.evaluate(() => window.__printedReceipt)).toContain('Quadro Teste');
    const state = await page.evaluate(() => window.__salesHistoryState);
    expect(state.sales[0].status).toBe('completed');
  });

  test('gera comprovante manual de atacado com identificação de revendedor', async ({ page }) => {
    await page.evaluate(() => {
      window.__printedReceipt = '';
      window.open = () => ({ document: {
        open() {},
        write(html) { window.__printedReceipt = html; },
        close() {}
      }});
    });
    await page.getByRole('button', { name: 'Abrir histórico' }).click();
    await page.getByRole('button', { name: 'Exibir' }).nth(1).click();
    await page.getByRole('button', { name: 'Gerar comprovante' }).click();
    await expect.poll(() => page.evaluate(() => window.__printedReceipt)).toContain('COMPROVANTE DE VENDA ATACADISTA');
    await expect.poll(() => page.evaluate(() => window.__printedReceipt)).toContain('Atacado / Revendedor');
  });

});
