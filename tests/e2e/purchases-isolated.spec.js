import {test,expect} from '@playwright/test';
test.describe('Compras — operações em ambiente isolado',()=>{
  test.beforeEach(async({page})=>{
    await page.goto('/tests/e2e/fixtures/purchases-harness.html');
    await expect(page.getByRole('heading',{name:'Compras',exact:true})).toBeVisible();
    await expect(page.getByText('Carregando compras...')).toHaveCount(0);
  });
  test('carrega histórico, fornecedor, status e indicadores',async({page})=>{
    await expect(page.getByText('#101')).toBeVisible();
    await expect(page.getByText('Fornecedor Alfa')).toBeVisible();
    await expect(page.locator('.mini-stats').getByText('Compras aguardando recebimento').locator('..').locator('b')).toHaveText('1');
    await expect(page.getByText('R$ 110,00').first()).toBeVisible();
  });
  test('pesquisa por número, fornecedor e status',async({page})=>{
    const search=page.getByPlaceholder('Buscar compra...');
    await search.fill('101'); await expect(page.getByText('#101')).toBeVisible();
    await search.fill('Fornecedor Alfa'); await expect(page.getByText('#101')).toBeVisible();
    await search.fill('Aguardando recebimento'); await expect(page.getByText('#101')).toBeVisible();
    await search.fill('inexistente'); await expect(page.getByText('Nenhuma compra encontrada')).toBeVisible();
  });
  test('valida item obrigatório e quantidade positiva sem gravar compra',async({page})=>{
    await page.getByRole('button',{name:'Nova compra'}).first().click();
    // Desativa a validação HTML nativa para exercitar a validação customizada do componente.
    await page.locator('.modal-form').last().evaluate(form => { form.noValidate = true; });
    await page.locator('.modal-form select').nth(2).selectOption('');
    await page.getByRole('button',{name:'Cadastrar compra'}).click();
    await expect(page.evaluate(()=>window.__purchaseMockWrites)).resolves.toEqual([]);
    await expect(page.evaluate(()=>window.__lastPurchaseNotice)).resolves.toContain('Confira os itens');
    await page.locator('.modal-form select').nth(2).selectOption('material-1');
    await page.getByLabel('Quantidade').fill('0');
    await page.getByRole('button',{name:'Cadastrar compra'}).click();
    await expect(page.evaluate(()=>window.__purchaseMockWrites)).resolves.toEqual([]);
  });
  test('cadastra compra com frete e desconto e cria item com snapshot',async({page})=>{
    await page.getByRole('button',{name:'Nova compra'}).first().click();
    await page.getByLabel('Fornecedor').selectOption('supplier-1');
    await page.locator('.modal-form select').nth(2).selectOption('material-1');
    await page.getByLabel('Quantidade').fill('3');
    await page.getByLabel('Valor total da embalagem (R$)').fill('36');
    await expect(page.getByText(/Custo calculado:.*R\$ 12,00 por folha/)).toBeVisible();
    await page.getByLabel('Frete (R$)').fill('5');
    await page.getByLabel('Desconto (R$)').fill('2');
    await expect(page.getByText('R$ 39,00').last()).toBeVisible();
    await page.getByRole('button',{name:'Cadastrar compra'}).click();
    await expect(page.getByText('#102')).toBeVisible();
    const writes=await page.evaluate(()=>window.__purchaseMockWrites);
    expect(writes.map(x=>x.table)).toEqual(['purchases','purchase_items']);
    expect(writes[0].payload).toMatchObject({user_id:'test-user',supplier_id:'supplier-1',status:'pending',subtotal:36,freight:5,discount:2,total_amount:39});
    expect(writes[1].payload[0]).toMatchObject({item_type:'raw_material',raw_material_id:'material-1',product_name_snapshot:'Papel fotográfico Ultra',quantity:3,unit_cost:12});
    await expect(page.evaluate(()=>window.__purchaseMockAuthCalls)).resolves.toBe(1);
  });
  test('registra recebimento parcial e pagamento sem exceder saldo',async({page})=>{
    await page.getByRole('button',{name:'Detalhes'}).click();
    await page.getByRole('button',{name:'Receber'}).click();
    await page.getByLabel('Quantidade recebida').fill('2');
    await page.getByLabel('Observações').last().fill('Recebimento parcial teste');
    await page.getByRole('button',{name:'Confirmar recebimento'}).click();
    await expect(page.getByText('Recebimento registrado! O estoque será atualizado pelo banco.')).toHaveCount(0);
    await expect(page.getByText('Recebimento parcial teste')).toBeVisible();
    await page.getByRole('button',{name:'Registrar pagamento'}).click();
    await page.getByLabel('Valor pago (R$)').fill('999');
    await page.locator('.modal-form').last().evaluate(form => { form.noValidate = true; });
    await page.getByRole('button',{name:'Salvar pagamento'}).click();
    const writes=await page.evaluate(()=>window.__purchaseMockWrites);
    expect(writes.some(x=>x.table==='purchase_receipts')).toBe(true);
    expect(writes.some(x=>x.table==='purchase_payments')).toBe(false);
    await expect(page.evaluate(()=>window.__lastPurchaseNotice)).resolves.toContain('Informe um pagamento maior que zero e até');
  });
});
