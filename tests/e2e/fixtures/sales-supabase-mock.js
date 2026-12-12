const initial = {
  product_variants: [
    { id:'variant-1', sku:'QD-TEST-01', barcode:'BL-TEST-001', size:'A4', finish:'Normal', style:'Padrão', stock_quantity:5, retail_price:20, wholesale_price:12, unit_cost:3, itp_unit_cost:3, products:{id:'product-1',name:'Quadro Teste',code:'QD-TEST'} },
    { id:'variant-2', sku:'QD-TEST-02', barcode:'BL-TEST-002', size:'A4', finish:'Especial', style:'Dourado', stock_quantity:0, retail_price:0, wholesale_price:0, unit_cost:5, itp_unit_cost:5, products:{id:'product-2',name:'Quadro sem preço',code:'QD-TEST-2'} }
  ],
  customers:[{id:'partner-1',name:'Loja Geek Teste',customer_type:'business',city:'Campinas',whatsapp:'',phone:'',notes:''}],
  payment_fee_settings:[], sales_events:[], sales_register_sessions:[],
  consignment_shipments:[],consignment_items:[],consignment_sales:[],consignment_returns:[],consignment_payments:[]
};
export const writes = [];
function clone(value){ return JSON.parse(JSON.stringify(value)); }
class Query {
  constructor(table){ this.table=table; this.filters=[]; this.operation='select'; this.payload=null; this.singleMode=false; this.columns='*'; }
  select(columns){ this.columns=columns||'*'; return this; }
  insert(payload){ this.operation='insert'; this.payload=payload; return this; }
  update(payload){ this.operation='update'; this.payload=payload; return this; }
  delete(){ this.operation='delete'; return this; }
  eq(k,v){ this.filters.push([k,v]); return this; }
  in(k,v){ this.filters.push([k,v]); return this; }
  order(){ return this; }
  single(){ this.singleMode=true; return this; }
  maybeSingle(){ this.singleMode=true; return this; }
  then(resolve,reject){ return Promise.resolve(this.execute()).then(resolve,reject); }
  execute(){
    let rows=clone(initial[this.table]||[]);
    for(const [key,value] of this.filters) rows=rows.filter(row=>Array.isArray(value)?value.includes(row[key]):row[key]===value);
    if(this.operation==='select') return {data:this.singleMode?(rows[0]||null):rows,error:null};
    writes.push({table:this.table,operation:this.operation,payload:clone(this.payload),filters:clone(this.filters)});
    if(this.operation==='insert'){
      const values=(Array.isArray(this.payload)?this.payload:[this.payload]).map((row,i)=>({id:row.id||'mock-'+(writes.length)+'-'+i,...row}));
      return {data:this.singleMode?(values[0]||null):values,error:null};
    }
    return {data:null,error:null};
  }
}
export const supabase={
  auth:{getUser:async()=>({data:{user:{id:'test-user'}},error:null})},
  from:(table)=>new Query(table),
  rpc:async()=>({data:null,error:null})
};
if(typeof window!=='undefined') window.__salesMockWrites=writes;
