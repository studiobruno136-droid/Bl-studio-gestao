import {test,expect} from '@playwright/test';
test.describe('Relatórios — ambiente isolado',()=>{
 test.beforeEach(async({page})=>{
  await page.goto('/tests/e2e/fixtures/reports-harness.html');
  await expect(page.getByRole('heading',{name:'Relatórios'})).toBeVisible();
  await expect(page.getByText('Carregando indicadores do Supabase...')).toHaveCount(0);
 });
 test('carrega indicadores calculados a partir de dados fictícios',async({page})=>{
  await expect(page.getByText('Faturamento concluído')).toBeVisible();
  await expect(page.getByText('R$ 100,00').first()).toBeVisible();
  await expect(page.getByText('Vendas concluídas', { exact: true })).toBeVisible();
  await expect(page.getByText('Produtos mais vendidos')).toBeVisible();
  await expect(page.getByText('Quadro teste')).toBeVisible();
 });
 test('altera período entre hoje, sete dias, mês e mês anterior',async({page})=>{
  await page.getByRole('button',{name:'Hoje',exact:true}).click();
  await expect(page.getByText('Faturamento concluído')).toBeVisible();
  await page.getByRole('button',{name:'7 dias'}).click();
  await page.getByRole('button',{name:'Este mês'}).click();
  await page.getByRole('button',{name:'Mês anterior'}).click();
  await expect(page.getByText('Faturamento concluído')).toBeVisible();
 });
 test('permite escolher período personalizado',async({page})=>{
  await page.getByRole('button',{name:'Personalizado'}).click();
  await expect(page.getByLabel('Data inicial')).toBeVisible();
  await expect(page.getByLabel('Data final')).toBeVisible();
 });
 test('navega pelas seções de vendas, produção, estoque e resultados',async({page})=>{
  await page.getByRole('button',{name:'Vendas',exact:true}).click();
  await expect(page.getByText('Descontos concedidos')).toBeVisible();
  await page.getByRole('button',{name:'Produção',exact:true}).click();
  await expect(page.getByText('Acompanhamento da produção')).toBeVisible();
  await page.getByRole('button',{name:'Estoque',exact:true}).click();
  await expect(page.getByText('Movimentações por tipo no período')).toBeVisible();
  await page.getByRole('button',{name:'Resultados',exact:true}).click();
  await expect(page.getByText('Composição do resultado')).toBeVisible();
  await expect(page.getByText('Resultado do período')).toBeVisible();
 });
 test('atualiza os dados sem executar gravações',async({page})=>{
  await page.getByRole('button',{name:'Atualizar dados'}).click();
  await expect(page.getByText('R$ 100,00').first()).toBeVisible();
  const writes=await page.evaluate(()=>window.__reportsMockState);
  expect(writes.sales).toHaveLength(1);
 });
 test('mostra mensagem vazia quando período não possui registros',async({page})=>{
  await page.getByRole('button',{name:'Mês anterior'}).click();
  await expect(page.getByText('Sem dados para o período.').first()).toBeVisible();
 });
});
