const customers=[{id:'partner-1',name:'Loja Geek',customer_type:'business',whatsapp:'',phone:'',city:'Campinas',state:'SP',notes:''}];
const products=[{id:'product-1',name:'Quadro Levi',code:'QD-001'}];
const variants=[{id:'variant-1',sku:'QD-001-01',barcode:'',size:'A4',finish:'Normal',style:'',stock_quantity:10,wholesale_price:12,products:products[0]}];
const shipments=[{id:'shipment-1',customer_id:'partner-1',shipment_number:101,status:'open',shipment_date:'2026-12-10',notes:'Primeira remessa',stock_posted_at:'2026-12-10T10:00:00Z',created_at:'2026-12-10T10:00:00Z'}];
const items=[{id:'item-1',shipment_id:'shipment-1',variant_id:'variant-1',quantity_sent:10,agreed_unit_price:12,created_at:'2026-12-10T10:00:00Z'}];
const sales=[{id:'sale-1',consignment_item_id:'item-1',quantity_sold:2,unit_price_snapshot:12,sale_date:'2026-12-11',notes:'Venda inicial'}];
const returns=[];
const payments=[{id:'payment-1',customer_id:'partner-1',amount:12,payment_method:'pix',payment_date:'2026-12-11',notes:'Parcial'}];
const tables={customers,product_variants:variants,consignment_shipments:shipments,consignment_items:items,consignment_sales:sales,consignment_returns:returns,consignment_payments:payments};
globalThis.__consignmentWrites=[];
class Query{
 constructor(table){this.table=table;this.op='select';this.payload=null;this.filters=[];this.orderBy=null;this.singleResult=false;}
 select(){return this;} order(column,opts={}){this.orderBy={column,ascending:opts.ascending!==false};return this;}
 eq(column,value){this.filters.push(row=>row[column]===value);return this;}
 in(column,values){this.filters.push(row=>values.includes(row[column]));return this;}
 insert(payload){this.op='insert';this.payload=payload;return this;}
 update(payload){this.op='update';this.payload=payload;return this;}
 delete(){this.op='delete';return this;} single(){this.singleResult=true;return this.execute();}
 async execute(){
 const rows=tables[this.table]||[];let result=[];
 if(this.op==='select'){result=rows.filter(row=>this.filters.every(fn=>fn(row))).map(row=>({...row}));if(this.orderBy){const {column,ascending}=this.orderBy;result.sort((a,b)=>String(a[column]??'').localeCompare(String(b[column]??''))*(ascending?1:-1));}}
 if(this.op==='insert'){const payloads=Array.isArray(this.payload)?this.payload:[this.payload];result=payloads.map((p,i)=>({id:this.table+'-'+(rows.length+i+1),created_at:new Date().toISOString(),...(this.table==='consignment_shipments'?{shipment_number:Math.max(0,...rows.map(row=>Number(row.shipment_number||0)))+i+1}:{}),...p}));rows.push(...result);globalThis.__consignmentWrites.push({table:this.table,operation:'insert',payload:this.payload});}
 if(this.op==='update'){result=rows.filter(row=>this.filters.every(fn=>fn(row)));result.forEach(row=>Object.assign(row,this.payload));globalThis.__consignmentWrites.push({table:this.table,operation:'update',payload:this.payload});}
 if(this.op==='delete'){result=rows.filter(row=>this.filters.every(fn=>fn(row)));result.forEach(row=>rows.splice(rows.indexOf(row),1));globalThis.__consignmentWrites.push({table:this.table,operation:'delete'});}
 return {data:this.singleResult?(result[0]||null):result,error:null};
 }
 then(resolve,reject){return this.execute().then(resolve,reject);}
}
export const supabase={from(table){return new Query(table);},auth:{async getUser(){return {data:{user:{id:'test-user'}},error:null};}},async rpc(name,args){globalThis.__consignmentWrites.push({rpc:name,args});if(name==='confirm_consignment_shipment'){const row=shipments.find(x=>x.id===args.p_shipment_id);if(row){row.status='open';row.stock_posted_at=new Date().toISOString();}}return {data:null,error:null};}};
