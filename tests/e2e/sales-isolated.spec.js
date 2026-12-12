import { test, expect } from '@playwright/test';
test.describe('Vendas/PDV — operações isoladas',()=>{
  test.beforeEach(async({page})=>{
    await page.goto('/tests/e2e/fixtures/sales-harness.html');
    await expect(page.getByRole('heading',{name:'Venda',exact:true})).toBeVisible();
    await expect(page.getByText('Carregando produtos...')).toHaveCount(0);
  });
  test('abre no modo padrão e carrega o catálogo fictício',async({page})=>{
    await expect(page.getByRole('button',{name:/Venda padrão/})).toHaveAttribute('aria-pressed','true');
    await expect(page.getByText('Quadro Teste',{exact:true})).toBeVisible();
  });
  test('bloqueia produto sem preço de varejo',async({page})=>{
    await page.getByRole('button',{name:/Quadro sem preço/}).click();
    await expect(page.getByText(/sem preço de varejo cadastrado/)).toBeVisible();
    await expect(page.getByText('Quadro sem preço',{exact:true})).toBeVisible();
  });
  test('adiciona produto com preço ao carrinho',async({page})=>{
    await page.getByRole('button',{name:/Quadro Teste/}).click();
    await expect(page.getByText('Subtotal')).toBeVisible();
    await expect(page.getByText('R\$ 20,00')).toBeVisible();
  });
  test('valida código de barras não cadastrado',async({page})=>{
    await page.getByLabel('Leitura com leitor USB').locator('..').getByRole('textbox').fill('CODIGO-INEXISTENTE');
    await page.getByRole('button',{name:'Adicionar',exact:true}).click();
    await expect(page.getByText(/não encontrado/)).toBeVisible();
  });
  test('alterna para atacado e exige seleção de lojista para finalizar',async({page})=>{
    await page.getByRole('button',{name:/Atacadista/}).click();
    await expect(page.getByLabel('Parceiro \/ lojista')).toBeVisible();
    await expect(page.getByRole('combobox',{name:'Parceiro \/ lojista'})).toBeVisible();
  });
});
