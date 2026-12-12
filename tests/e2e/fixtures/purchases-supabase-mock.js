const clone = value => JSON.parse(JSON.stringify(value));
const state = {
  purchases: [{id:'purchase-1',purchase_number:101,supplier_id:'supplier-1',status:'pending',subtotal:100,freight:10,discount:0,total_amount:110,purchase_date:'2026-12-10T12:00:00.000Z',due_date:null,notes:'Compra inicial'}],
  suppliers:[{id:'supplier-1',name:'Fornecedor Alfa'}],
  raw_materials:[{id:'material-1',name:'Papel fotográfico Ultra',unit:'folha',stock_quantity:20,is_active:true}],
  product_variants:[{id:'variant-1',product_id:'product-1',sku:'QD-006-08',size:'A4',finish:'Normal',style:'Normal',stock_quantity:5,unit_cost:8}],
  products:[{id:'product-1',name:'Quadro Levi',code:'QD-006'}],
  purchase_items:[{id:'item-1',purchase_id:'purchase-1',item_type:'raw_material',raw_material_id:'material-1',variant_id:null,product_name_snapshot:'Papel fotográfico Ultra',quantity:10,received_quantity:2,unit_cost:10}],
  purchase_payments:[], purchase_receipts:[]
};
let seq=1;
window.__purchaseMockWrites=[];
window.__purchaseMockAuthCalls=0;
window.__purchaseMockState=state;
class Query {
  constructor(table){this.table=table;this.filters=[];this.operation='select';this.payload=null;this.one=false;}
  select(){return this;}
  order(){return this;}
  eq(key,value){this.filters.push([key,value]);return this;}
  insert(payload){this.operation='insert';this.payload=payload;return this;}
  update(payload){this.operation='update';this.payload=payload;return this;}
  single(){this.one=true;return this;}
  execute(){
    let rows=state[this.table]||[];
    if(this.operation==='select'){
      rows=rows.filter(row=>this.filters.every(([k,v])=>row[k]===v));
      return Promise.resolve({data:clone(rows),error:null});
    }
    window.__purchaseMockWrites.push({table:this.table,operation:this.operation,payload:clone(this.payload)});
    if(this.operation==='insert'){
      const values=Array.isArray(this.payload)?this.payload:[this.payload];
      const inserted=values.map(value=>{
        const row={id:'mock-'+(++seq),...value};
        if(this.table==='purchases') row.purchase_number=102;
        if(this.table==='purchase_items') row.received_quantity=0;
        state[this.table].push(row); return row;
      });
      return Promise.resolve({data:this.one?clone(inserted[0]):clone(inserted),error:null});
    }
    const affected=rows.filter(row=>this.filters.every(([k,v])=>row[k]===v));
    for(const row of affected) Object.assign(row,this.payload);
    return Promise.resolve({data:clone(affected),error:null});
  }
  then(resolve,reject){return this.execute().then(resolve,reject);}
}
export const supabase={
  auth:{getUser:async()=>{window.__purchaseMockAuthCalls++;return {data:{user:{id:'test-user'}},error:null};}},
  from(table){return new Query(table);}
};
