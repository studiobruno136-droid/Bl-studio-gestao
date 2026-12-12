const localToday = () => { const d = new Date(); d.setHours(12,0,0,0); return d.toISOString(); };
const today = localToday();
const state = {
 sales:[{id:'sale-1',sale_number:'V-001',status:'completed',created_at:today,total_amount:100,subtotal:100,discount:0,sale_mode:'standard',channel:'store'}],
 sale_items:[{id:'item-1',sale_id:'sale-1',product_name_snapshot:'Quadro teste',variant_description_snapshot:'A4 Normal',quantity:2,unit_price:50,line_total:100}],
 sale_payments:[{id:'payment-1',sale_id:'sale-1',payment_method:'pix',amount:100,payment_date:today,created_at:today,fee_amount:2,net_amount:98}],
 production_orders:[{id:'order-1',order_number:'OP-001',status:'in_production',created_at:today,confirmation_date:today,due_date:today,destination:'Cliente teste'},{id:'order-2',order_number:'OP-002',status:'ready',created_at:today,destination:'Cliente pronto'}],
 production_items:[{id:'prod-item-1',production_order_id:'order-1',variant_id:'variant-1',quantity_requested:5,quantity_produced:3}],
 product_variants:[{id:'variant-1',product_id:'product-1',stock_quantity:4,minimum_stock:5,sku:'QD-TESTE-01'},{id:'variant-2',product_id:'product-1',stock_quantity:0,minimum_stock:2,sku:'QD-TESTE-02'},{id:'variant-3',product_id:'product-1',stock_quantity:-1,minimum_stock:1,sku:'QD-TESTE-03'}],
 products:[{id:'product-1',name:'Quadro teste',code:'QD-TESTE'}],
 stock_movements:[{id:'movement-1',variant_id:'variant-1',movement_type:'entry',quantity:4,created_at:today},{id:'movement-2',variant_id:'variant-2',movement_type:'sale',quantity:-2,created_at:today}],
 financial_entries:[{id:'entry-income',entry_type:'income',description:'Receita manual teste',amount:10,status:'paid',entry_date:today,payment_date:today},{id:'entry-expense',entry_type:'expense',description:'Despesa teste',amount:20,status:'paid',entry_date:today,payment_date:today},{id:'entry-pending',entry_type:'expense',description:'Despesa pendente',amount:999,status:'pending',entry_date:today}],
 purchases:[{id:'purchase-1',status:'received',total_amount:15,purchase_date:today}],
 purchase_payments:[{id:'purchase-payment-1',purchase_id:'purchase-1',amount:15,payment_date:today,created_at:today}],
 consignment_payments:[{id:'consignment-payment-1',amount:5,payment_date:today,created_at:today}]
};
window.__reportsMockState=state;
window.__reportsMockReads=[];
class Query {
 constructor(table){this.table=table;this.filters=[];this.columns='*';}
 select(columns='*'){this.columns=columns;return this;}
 order(column,options){this.orderBy={column,options};return this;}
 neq(column,value){this.filters.push([column,'neq',value]);return this;}
 async execute(){
  window.__reportsMockReads.push(this.table);
  let rows=[...(state[this.table]||[])];
  rows=rows.filter(row=>this.filters.every(([key,op,value])=>op==='neq'?row[key]!==value:true));
  if(this.orderBy){const {column,options}=this.orderBy;rows.sort((a,b)=>String(a[column]||'').localeCompare(String(b[column]||''))*(options?.ascending===false?-1:1));}
  return {data:rows,error:null,count:rows.length};
 }
 then(resolve,reject){return this.execute().then(resolve,reject);}
}
export const supabase={from(table){return new Query(table);}};
