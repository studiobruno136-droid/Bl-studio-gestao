import { test, expect } from '@playwright/test';

test.describe('Auditoria aprofundada — Criação de variantes', () => {
  test.beforeEach(async ({page})=>{
    await page.goto('/tests/e2e/fixtures/add-variant-harness.html');
    await page.getByRole('button',{name:'Adicionar variante'}).click();
  });

  test('exige ao menos um atributo antes de criar variante', async ({page})=>{
    page.on('dialog',dialog=>dialog.accept());
    await page.getByRole('button',{name:'Salvar nova variante'}).click();
    await expect(page.evaluate(()=>window.__variantWrites)).resolves.toEqual([]);
  });

  test('cria variante, vincula somente atributos ausentes e grava opções', async ({page})=>{
    page.on('dialog',dialog=>dialog.accept());
    await page.locator('select').nth(0).selectOption('size-a4');
    await page.locator('select').nth(1).selectOption('finish-gold');
    await page.locator('input[type="number"]').nth(0).fill('3');
    await page.locator('input[type="number"]').nth(1).fill('1');
    await page.locator('input[type="number"]').nth(2).fill('4');
    await page.locator('input[type="number"]').nth(3).fill('20');
    await page.locator('input[type="number"]').nth(4).fill('12');
    await page.getByRole('button',{name:'Salvar nova variante'}).click();
    const state=await page.evaluate(()=>window.__variantState);
    const writes=await page.evaluate(()=>window.__variantWrites);
    expect(state.product_variants).toHaveLength(1);
    expect(state.product_variants[0]).toMatchObject({
      product_id:'product-1',size:'A4',finish:'Dourado',stock_quantity:3,
      minimum_stock:1,unit_cost:4,retail_price:20,wholesale_price:12
    });
    expect(writes.find(row=>row.table==='product_attributes').payload).toEqual([
      {product_id:'product-1',attribute_id:'attr-finish'}
    ]);
    expect(state.variant_attribute_values).toHaveLength(2);
    expect(await page.evaluate(()=>window.__variantCallback.sku)).toBe('QD-TEST-02');
  });

  test('impede estoque inicial negativo pela validação do formulário', async ({page})=>{
    await page.locator('select').nth(0).selectOption('size-a4');
    await page.locator('input[type="number"]').nth(0).fill('-1');
    await page.getByRole('button',{name:'Salvar nova variante'}).click();
    await expect(page.evaluate(()=>window.__variantWrites)).resolves.toEqual([]);
  });

  test('remove a variante recém-criada se falhar a gravação dos atributos', async ({page})=>{
    page.on('dialog',dialog=>dialog.accept());
    await page.evaluate(()=>{window.__failAttributeValues=true;});
    await page.locator('select').nth(0).selectOption('size-a4');
    await page.locator('select').nth(1).selectOption('finish-gold');
    await page.getByRole('button',{name:'Salvar nova variante'}).click();
    const state=await page.evaluate(()=>window.__variantState);
    const writes=await page.evaluate(()=>window.__variantWrites);
    expect(state.product_variants).toHaveLength(0);
    expect(writes.some(row=>row.table==='product_variants'&&row.operation==='delete')).toBe(true);
  });
});
