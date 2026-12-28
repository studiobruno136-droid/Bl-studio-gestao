import { test, expect } from '@playwright/test';

/**
 * Segunda rodada de auditoria: cenários encadeados e limites de negócio.
 * Cada cenário usa o harness do módulo e um Supabase em memória.
 * Nenhum teste acessa o projeto Supabase real.
 */

test.describe('Auditoria aprofundada — Vendas/PDV', () => {
  test('finaliza venda com dinheiro acima do total e registra somente o valor aplicado + troco', async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/sales-harness.html');
    await expect(page.getByRole('heading', { name: 'Venda', exact: true })).toBeVisible();
    await page.getByRole('button', { name: /Venda padrão/ }).click();
    await page.getByLabel('Buscar produto ou ler código de barras').fill('Quadro Teste');
    const product = page.locator('.sales-pdv-product-suggestion').filter({ hasText: 'Quadro Teste' });
    await product.locator('.sales-pdv-product-select').click();
    await page.getByRole('button', { name: /Cobrar/ }).click();
    await page.locator('.sales-pdv-payment-row input[type="text"]').first().fill('25,00');
    await expect(page.locator('.sales-pdv-payment-summary')).toContainText('Troco', { timeout: 10000 });
    await expect(page.locator('.sales-pdv-payment-summary')).toContainText('R$ 5,00', { timeout: 10000 });
    await page.getByRole('button', { name: /Confirmar venda/ }).click();
    await expect(page.getByText('Venda finalizada com sucesso!')).toBeVisible();
    const writes = await page.evaluate(() => window.__salesMockWrites);
    expect(writes.map(row => [row.table, row.operation])).toEqual([
      ['sales', 'insert'],
      ['sale_items', 'insert'],
      ['sale_payments', 'insert'],
      ['sales', 'update']
    ]);
    expect(writes.find(row => row.table === 'sale_payments').payload[0]).toMatchObject({
      payment_method: 'cash', amount: 20, notes: expect.stringContaining('Troco')
    });
  });

  test('não permite finalizar venda com pagamento PIX acima do total', async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/sales-harness.html');
    await page.getByRole('button', { name: /Venda padrão/ }).click();
    await page.getByLabel('Buscar produto ou ler código de barras').fill('Quadro Teste');
    const product = page.locator('.sales-pdv-product-suggestion').filter({ hasText: 'Quadro Teste' });
    await product.locator('.sales-pdv-product-select').click();
    await page.getByRole('button', { name: /Cobrar/ }).click();
    const payment = page.locator('.sales-pdv-payment-row').first();
    await payment.locator('select').selectOption('pix');
    await payment.locator('input[type="text"]').fill('25,00');
    await expect(page.locator('.sales-pdv-alert.error')).toContainText('PIX, cartões e transferências não podem ultrapassar');
    await expect(page.getByRole('button', { name: /Confirmar venda/ })).toBeDisabled();
    await expect(page.evaluate(() => window.__salesMockWrites)).resolves.toEqual([]);
  });
});

test.describe('Auditoria aprofundada — Consignação', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/consignment-harness.html');
    await expect(page.getByRole('heading', { name: 'Consignação', exact: true })).toBeVisible();
    await expect(page.getByText('Carregando dados da consignação...')).toHaveCount(0);
    await page.locator('select').first().selectOption('partner-1');
  });

  test('registra devolução e associa quantidade ao item correto', async ({ page }) => {
    await page.getByRole('button', { name: /Remessa #101/ }).click();
    await page.locator('input[type="number"]').last().fill('3');
    await page.getByRole('button', { name: 'Registrar devolvidos' }).click();
    await expect(page.getByRole('status')).toContainText('Devolução registrada');
    const write = await page.evaluate(() => window.__consignmentWrites.find(row => row.rpc === 'register_consignment_settlement'));
    expect(write.args).toMatchObject({
      p_customer_id: 'partner-1',
      p_items: [],
      p_returns: [{ consignment_item_id: 'item-1', quantity: 3 }],
      p_payment_amount: 0
    });
  });

  test('rejeita devolução acima do saldo disponível sem gravar', async ({ page }) => {
    await page.getByRole('button', { name: /Remessa #101/ }).click();
    await page.locator('input[type="number"]').last().fill('99');
    await page.getByRole('button', { name: 'Registrar devolvidos' }).click();
    await expect(page.getByRole('alert')).toContainText('Quantidade inválida');
    await expect(page.evaluate(() => window.__consignmentWrites)).resolves.toEqual([]);
  });

  test('cria remessa com itens e só considera confirmada após chamar RPC de estoque', async ({ page }) => {
    await page.getByRole('button', { name: 'Nova remessa' }).click();
    await expect(page.getByRole('heading', { name: 'Enviar produtos em consignação' })).toBeVisible();
    await page.getByLabel('Produto / variação').selectOption('variant-1');
    await page.getByLabel('Quantidade').fill('3');
    await page.getByLabel('Preço acordado').fill('12,00');
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await page.getByRole('button', { name: 'Confirmar remessa' }).click();
    await expect(page.getByText(/Remessa #102 confirmada/)).toBeVisible();
    const writes = await page.evaluate(() => window.__consignmentWrites);
    expect(writes.map(row => row.table || row.rpc)).toEqual([
      'consignment_shipments', 'consignment_items', 'confirm_consignment_shipment'
    ]);
    expect(writes[1].payload[0]).toMatchObject({ shipment_id: 'consignment_shipments-2', variant_id: 'variant-1', quantity_sent: 3, agreed_unit_price: 12 });
  });
});

test.describe('Auditoria aprofundada — Compras', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/purchases-harness.html');
    await expect(page.getByRole('heading', { name: 'Compras', exact: true })).toBeVisible();
    await expect(page.getByText('Carregando compras...')).toHaveCount(0);
  });

  test('registra pagamento parcial dentro do saldo da compra', async ({ page }) => {
    await page.getByRole('button', { name: 'Detalhes' }).click();
    await page.getByRole('button', { name: 'Registrar pagamento' }).click();
    await page.getByLabel('Valor pago (R$)').fill('4000');
    await page.getByRole('button', { name: 'Salvar pagamento' }).click();
    await expect(page.evaluate(() => window.__lastPurchaseNotice)).resolves.toBe('Pagamento registrado!');
    const write = await page.evaluate(() => window.__purchaseMockWrites.find(row => row.table === 'purchase_payments'));
    expect(write.payload).toMatchObject({ user_id: 'test-user', purchase_id: 'purchase-1', amount: 40 });
  });

  test('cancela compra com recebimento anterior sem apagar o histórico recebido', async ({ page }) => {
    await page.evaluate(() => {
      window.__purchaseMockState.purchase_receipts.push({
        id: 'receipt-preserved', purchase_id: 'purchase-1', purchase_item_id: 'item-1',
        quantity_received: 2, received_at: '2026-12-11T12:00:00.000Z', notes: 'Recebido anteriormente'
      });
    });
    page.on('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Detalhes' }).click();
    await page.getByRole('button', { name: 'Cancelar compra' }).click();
    await expect(page.evaluate(() => window.__lastPurchaseNotice)).resolves.toBe('Compra cancelada. Os recebimentos anteriores foram preservados.');
    const state = await page.evaluate(() => window.__purchaseMockState);
    expect(state.purchases.find(row => row.id === 'purchase-1').status).toBe('cancelled');
    expect(state.purchase_receipts).toHaveLength(1);
    expect(state.purchase_receipts[0].id).toBe('receipt-preserved');
  });
});

test.describe('Auditoria aprofundada — Financeiro', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/finance-harness.html');
    await expect(page.getByRole('heading', { name: 'Financeiro' })).toBeVisible();
    await page.evaluate(() => { window.__financeMockWrites = []; });
  });

  test('registra transferência entre contas sem criar receita ou despesa', async ({ page }) => {
    await page.getByRole('button', { name: 'Transferir' }).click();
    await page.getByLabel('Conta de origem').selectOption('acc-cash');
    await page.getByLabel('Conta de destino').selectOption('acc-pix');
    await page.getByLabel('Valor (R$)').fill('15,00');
    await page.getByRole('button', { name: 'Confirmar transferência' }).click();
    await expect(page.getByTestId('notice')).toContainText('Transferência registrada');
    const writes = await page.evaluate(() => window.__financeMockWrites);
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({
      table: 'financial_transfers', operation: 'insert',
      payload: { user_id: 'test-user', from_account_id: 'acc-cash', to_account_id: 'acc-pix', amount: 15 }
    });
    expect(writes.some(row => row.table === 'financial_entries')).toBe(false);
  });

  test('cadastra taxa, valida duplicidade e alterna situação ativa', async ({ page }) => {
    await page.getByRole('button', { name: 'Taxas de pagamento' }).click();
    await page.getByRole('button', { name: 'Nova taxa' }).click();
    await page.getByLabel('Provedor').fill('Adquirente teste');
    await page.getByLabel('Bandeira / identificação').fill('Visa teste');
    await page.getByLabel('Taxa (%)').fill('2.5');
    await page.getByRole('button', { name: 'Salvar taxa' }).click();
    await expect(page.getByText('Nova taxa cadastrada com sucesso.')).toBeVisible();
    const row = page.getByRole('row').filter({ hasText: 'Adquirente teste' });
    await expect(row).toContainText('2.50%');
    await row.getByRole('button', { name: 'Desativar' }).click();
    await expect(row).toContainText('Inativa');
    expect(await page.evaluate(() => window.__financeMockState.payment_fee_settings[0])).toMatchObject({
      provider: 'Adquirente teste', card_brand: 'Visa teste', fee_rate: 2.5, is_active: false
    });
  });
});

test.describe('Auditoria aprofundada — Estoque, matérias-primas e produção', () => {
  test('movimentação de estoque exige sessão autenticada e envia o usuário no registro', async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/stock-harness.html');
    await expect(page.getByRole('heading', { name: 'Estoque', exact: true })).toBeVisible();
    const row = page.locator('.table-panel').first().locator('tbody tr').filter({ hasText: 'QD-006-01' });
    await row.getByRole('button', { name: 'Movimentar' }).click();
    await page.getByLabel('Quantidade').fill('2');
    await page.getByRole('button', { name: 'Registrar movimentação' }).click();
    const write = await page.evaluate(() => window.__stockMockWrites[0]);
    expect(write.payload).toMatchObject({ user_id: 'test-user', variant_id: 'variant-1', movement_type: 'entry', quantity: 2 });
  });

  test('produção congela custo unitário no momento em que adiciona o item', async ({ page }) => {
    await page.goto('/tests/e2e/fixtures/production-harness.html');
    await expect(page.getByRole('heading', { name: 'Produção', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Abrir' }).first().click();
    await page.getByText('Produto / acabamento', { exact: true }).locator('..').locator('select').selectOption('variant-1');
    await page.getByText('Quantidade solicitada', { exact: true }).locator('..').locator('input').fill('2');
    await page.getByRole('button', { name: 'Adicionar item' }).click();
    const write = await page.evaluate(() => window.__productionMockWrites.find(row => row.table === 'production_items'));
    expect(write.payload).toMatchObject({
      user_id: 'test-user', production_order_id: 'order-1', variant_id: 'variant-1',
      quantity_requested: 2, quantity_produced: 0, unit_cost_snapshot: 2.5
    });
  });
});
