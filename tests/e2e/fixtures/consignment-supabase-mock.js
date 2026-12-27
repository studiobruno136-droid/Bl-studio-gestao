const customers=[{id:'partner-1',name:'Loja Geek',customer_type:'business',whatsapp:'',phone:'',city:'Campinas',state:'SP',notes:''}];
const products=[{id:'product-1',name:'Quadro Levi',code:'QD-001',stock_control_enabled:true}];
const variants=[{id:'variant-1',sku:'QD-001-01',barcode:'',size:'A4',finish:'Normal',style:'',stock_quantity:10,wholesale_price:12,unit_cost:5,itp_unit_cost:5,products:products[0]}];
const shipments=[{id:'shipment-1',customer_id:'partner-1',shipment_number:101,status:'open',shipment_date:'2026-12-10',notes:'Primeira remessa',stock_posted_at:'2026-12-10T10:00:00Z',created_at:'2026-12-10T10:00:00Z'}];
const items=[{id:'item-1',shipment_id:'shipment-1',variant_id:'variant-1',quantity_sent:10,agreed_unit_price:12,unit_cost_snapshot:5,created_at:'2026-12-10T10:00:00Z'}];
const sales=[{id:'sale-1',consignment_item_id:'item-1',quantity_sold:2,unit_price_snapshot:12,sale_date:'2026-12-11',notes:'Venda inicial'}];
const returns=[];
const payments=[{id:'payment-1',customer_id:'partner-1',amount:12,payment_method:'pix',payment_date:'2026-12-11',notes:'Parcial'}];
const settlements=[];
const tables={customers,product_variants:variants,consignment_shipments:shipments,consignment_items:items,consignment_sales:sales,consignment_returns:returns,consignment_payments:payments,consignment_settlements:settlements};
globalThis.__consignmentWrites=[];
globalThis.__consignmentState=tables;
class Query{
 constructor(table){this.table=table;this.op='select';this.payload=null;this.filters=[];this.orderBy=null;this.singleResult=false;this.max=null;}
 select(){return this;} order(column,opts={}){this.orderBy={column,ascending:opts.ascending!==false};return this;}
 eq(column,value){this.filters.push(row=>row[column]===value);return this;}
 in(column,values){this.filters.push(row=>values.includes(row[column]));return this;}
 limit(value){this.max=value;return this;}
 insert(payload){this.op='insert';this.payload=payload;return this;}
 update(payload){this.op='update';this.payload=payload;return this;}
 delete(){this.op='delete';return this;} single(){this.singleResult=true;return this.execute();}
 async execute(){
 const rows=tables[this.table]||[];let result=[];
 if(this.op==='select'){result=rows.filter(row=>this.filters.every(fn=>fn(row))).map(row=>({...row}));if(this.orderBy){const {column,ascending}=this.orderBy;result.sort((a,b)=>String(a[column]??'').localeCompare(String(b[column]??''))*(ascending?1:-1));}if(this.max!=null)result=result.slice(0,this.max);}
 if(this.op==='insert'){const payloads=Array.isArray(this.payload)?this.payload:[this.payload];result=payloads.map((p,i)=>({id:this.table+'-'+(rows.length+i+1),created_at:new Date().toISOString(),...(this.table==='consignment_shipments'?{shipment_number:Math.max(0,...rows.map(row=>Number(row.shipment_number||0)))+i+1}:{}),...p}));rows.push(...result);globalThis.__consignmentWrites.push({table:this.table,operation:'insert',payload:this.payload});}
 if(this.op==='update'){result=rows.filter(row=>this.filters.every(fn=>fn(row)));result.forEach(row=>Object.assign(row,this.payload));globalThis.__consignmentWrites.push({table:this.table,operation:'update',payload:this.payload});}
 if(this.op==='delete'){result=rows.filter(row=>this.filters.every(fn=>fn(row)));result.forEach(row=>rows.splice(rows.indexOf(row),1));globalThis.__consignmentWrites.push({table:this.table,operation:'delete'});}
 return {data:this.singleResult?(result[0]||null):result,error:null};
 }
 then(resolve,reject){return this.execute().then(resolve,reject);}
}
function registerSettlement(args){
 const partnerShipments=shipments.filter(row=>row.customer_id===args.p_customer_id&&row.stock_posted_at);
 const priorSent=items.filter(item=>partnerShipments.some(shipment=>shipment.id===item.shipment_id)).reduce((sum,item)=>sum+Number(item.quantity_sent)*Number(item.agreed_unit_price),0);
 const priorReturned=returns.filter(row=>items.some(item=>item.id===row.consignment_item_id&&partnerShipments.some(shipment=>shipment.id===item.shipment_id))).reduce((sum,row)=>{const item=items.find(entry=>entry.id===row.consignment_item_id);return sum+Number(row.quantity_returned)*Number(item?.agreed_unit_price||0);},0);
 const priorPaid=payments.filter(row=>row.customer_id===args.p_customer_id).reduce((sum,row)=>sum+Number(row.amount),0);
 const previous_balance=priorSent-priorReturned-priorPaid;
 const returnSnapshots=(args.p_returns||[]).map(row=>{
  const item=items.find(entry=>entry.id===row.consignment_item_id);
  const shipment=shipments.find(entry=>entry.id===item?.shipment_id);
  const variant=variants.find(entry=>entry.id===item?.variant_id);
  const total=Number(row.quantity)*Number(item?.agreed_unit_price||0);
  return {consignment_item_id:row.consignment_item_id,shipment_number:shipment?.shipment_number,product_name:variant?.products?.name||'Produto',sku:variant?.sku||'',finish:variant?.finish||'',size:variant?.size||'',quantity:Number(row.quantity),unit_price:Number(item?.agreed_unit_price||0),line_total:total};
 });
 const itemSnapshots=(args.p_items||[]).map(row=>{
  const variant=variants.find(entry=>entry.id===row.variant_id);
  return {product_name:variant?.products?.name||'Produto',sku:variant?.sku||'',finish:variant?.finish||'',size:variant?.size||'',quantity:Number(row.quantity),unit_price:Number(row.agreed_unit_price),line_total:Number(row.quantity)*Number(row.agreed_unit_price)};
 });
 let shipmentId=null;
 if(itemSnapshots.length){
  shipmentId='shipment-'+(shipments.length+1);
  const shipment={id:shipmentId,customer_id:args.p_customer_id,shipment_number:Math.max(0,...shipments.map(row=>Number(row.shipment_number||0)))+1,status:'open',shipment_date:args.p_shipment_date,notes:args.p_notes||null,stock_posted_at:new Date().toISOString(),created_at:new Date().toISOString()};
  shipments.push(shipment);
  (args.p_items||[]).forEach(row=>{items.push({id:'item-'+(items.length+1),shipment_id:shipmentId,variant_id:row.variant_id,quantity_sent:Number(row.quantity),agreed_unit_price:Number(row.agreed_unit_price),unit_cost_snapshot:5,created_at:new Date().toISOString()});const variant=variants.find(entry=>entry.id===row.variant_id);if(variant)variant.stock_quantity-=Number(row.quantity);});
 }
 const returnIds=(args.p_returns||[]).map((row,index)=>{const id='return-'+(returns.length+index+1);returns.push({id,consignment_item_id:row.consignment_item_id,quantity_returned:Number(row.quantity),return_date:args.p_shipment_date,notes:'Devolução do acerto integrado'});const item=items.find(entry=>entry.id===row.consignment_item_id);const variant=variants.find(entry=>entry.id===item?.variant_id);if(variant)variant.stock_quantity+=Number(row.quantity);return id;});
 const paymentTotal=Number(args.p_payment_amount||0);
 let paymentId=null;
 if(paymentTotal>0){paymentId='payment-'+(payments.length+1);payments.push({id:paymentId,customer_id:args.p_customer_id,amount:paymentTotal,payment_method:args.p_payment_method,payment_date:args.p_payment_date,notes:args.p_payment_notes||null});}
 const sentTotal=itemSnapshots.reduce((sum,row)=>sum+row.line_total,0);
 const returnedTotal=returnSnapshots.reduce((sum,row)=>sum+row.line_total,0);
 const settlement={id:'settlement-'+(settlements.length+1),settlement_number:settlements.length+1,customer_id:args.p_customer_id,shipment_id:shipmentId,payment_id:paymentId,return_ids:returnIds,previous_balance,sent_total:sentTotal,returned_total:returnedTotal,payment_total:paymentTotal,final_balance:previous_balance+sentTotal-returnedTotal-paymentTotal,items_snapshot:itemSnapshots,returns_snapshot:returnSnapshots,payment_method:paymentTotal>0?args.p_payment_method:null,payment_date:paymentTotal>0?args.p_payment_date:null,payment_notes:args.p_payment_notes||null,notes:args.p_notes||null,created_at:new Date().toISOString()};
 settlements.unshift(settlement);
 return settlement;
}
export const supabase={
 from(table){return new Query(table);},
 auth:{async getUser(){return {data:{user:{id:'test-user'}},error:null};}},
 async rpc(name,args){
  globalThis.__consignmentWrites.push({rpc:name,args});
  if(name==='confirm_consignment_shipment'){const row=shipments.find(x=>x.id===args.p_shipment_id);if(row){row.status='open';row.stock_posted_at=new Date().toISOString();}return {data:null,error:null};}
  if(name==='register_consignment_settlement')return {data:registerSettlement(args),error:null};
  return {data:null,error:null};
 }
};
