import {test,expect} from '@playwright/test';
test.describe('Financeiro — ambiente isolado',()=>{
 test.beforeEach(async({page})=>{await page.goto('/tests/e2e/fixtures/finance-harness.html');await expect(page.getByRole('heading',{name:'Financeiro'})).toBeVisible();await page.evaluate(()=>{window.__financeMockWrites=[];});});
 test('carrega resumo e calcula entradas, saídas e contas',async({page})=>{
  await expect(page.getByText('Entradas recebidas').first()).toBeVisible();
  await expect(page.getByText('R$ 150,00').first()).toBeVisible();
  await expect(page.getByText('Conta de luz')).toHaveCount(0);
  await expect(page.getByText('Caixa físico')).toBeVisible();
 });
 test('navega entre fluxo, contas a pagar, receber, contas e categorias',async({page})=>{
  await page.getByRole('button',{name:'Fluxo de caixa'}).click();
  await expect(page.getByText('Venda concluída no PDV')).toBeVisible();
  await page.getByRole('button',{name:'Contas a pagar'}).click();
  await expect(page.getByText('Conta de luz')).toBeVisible();
  await page.getByRole('button',{name:'Contas a receber'}).click();
  await expect(page.getByText('Vendas informadas em consignação')).toBeVisible();
  await page.getByRole('button',{name:'Contas',exact:true}).click();
  await expect(page.getByText(/saldo inicial é um registro de abertura/i)).toBeVisible();
  await page.getByRole('button',{name:'Categorias'}).click();
  await expect(page.getByText('Despesas operacionais')).toBeVisible();
 });
 test('valida lançamento sem descrição ou valor',async({page})=>{
  await page.getByRole('button',{name:'Despesa'}).click();
  await page.locator('.finance-modal-body').evaluate(f=>f.noValidate=true);
  await page.getByRole('button',{name:'Salvar lançamento'}).click();
  await expect(page.getByTestId('notice')).toContainText('Informe uma descrição e um valor válido.');
  expect(await page.evaluate(()=>window.__financeMockWrites)).toEqual([]);
 });
 test('registra despesa manual paga com conta associada',async({page})=>{
  await page.getByRole('button',{name:'Despesa'}).click();
  await page.getByLabel('Descrição').fill('Embalagens teste');
  await page.getByLabel('Valor (R$)').fill('3500');
  await page.getByRole('button',{name:'Salvar lançamento'}).click();
  await expect(page.getByTestId('notice')).toContainText('Lançamento salvo com sucesso.');
  const writes=await page.evaluate(()=>window.__financeMockWrites);
  expect(writes.some(x=>x.table==='financial_entries'&&x.operation==='insert'&&x.payload.description==='Embalagens teste'&&x.payload.amount===35&&x.payload.account_id)).toBe(true);
 });
 test('impede transferência para a mesma conta',async({page})=>{
  await page.getByRole('button',{name:'Transferir'}).click();
  const selects=page.locator('.finance-modal-body select');
  await selects.nth(0).selectOption('acc-cash');await selects.nth(1).selectOption('acc-cash');
  await page.getByLabel('Valor (R$)').fill('1000');
  await page.locator('.finance-modal-body').evaluate(f=>f.noValidate=true);
  await page.getByRole('button',{name:'Confirmar transferência'}).click();
  await expect(page.getByTestId('notice')).toContainText('Confira as contas e informe um valor válido.');
  expect(await page.evaluate(()=>window.__financeMockWrites)).toEqual([]);
 });
});
