const sales = [
  {
    id:'sale-1', sale_number:1001, sale_mode:'standard', status:'completed', fulfillment_status:'pending',
    created_at:'2026-12-12T12:00:00.000Z', subtotal:20, discount:0, total_amount:20, notes:'', customer_id:'customer-1',
    customers:{id:'customer-1',name:'Cliente Teste',whatsapp:'11999990000',phone:'11999990000'},
    sale_items:[{id:'item-1',product_name_snapshot:'Quadro Teste',variant_description_snapshot:'A4 · Normal',quantity:1,unit_price:20}],
    sale_payments:[{id:'payment-1',payment_method:'cash',amount:20,notes:'Recebido: R$ 25,00; Troco: R$ 5,00',payment_date:'2026-12-12',fee_rate:0,fee_amount:0,net_amount:20,payment_channel:null,card_brand:null}]
  },
  {
    id:'sale-2', sale_number:1000, sale_mode:'wholesale', status:'draft', fulfillment_status:'pending',
    created_at:'2026-12-11T12:00:00.000Z', subtotal:180, discount:0, total_amount:180, notes:'', customer_id:'customer-1',
    customers:{id:'customer-1',name:'Cliente Teste',whatsapp:'11999990000',phone:'11999990000'},
    sale_items:[{id:'item-2',product_name_snapshot:'Quadro Anime',variant_description_snapshot:'A4 · Especial',quantity:15,unit_price:12}],
    sale_payments:[]
  }
];
const tables = {
  sales,
  sale_payments:sales.flatMap(sale=>sale.sale_payments),
  sales_activity_log:[],
  payment_fee_settings:[{id:'fee-1',payment_method:'credit_card',payment_channel:'infinite_tap',card_brand:'Visa',fee_rate:2.5,is_active:true}]
};
const clone=value=>JSON.parse(JSON.stringify(value));
window.__salesHistoryState=tables;
window.__salesHistoryWrites=[];
class Query {
  constructor(table){this.table=table;this.operation='select';this.payload=null;this.filters=[];this.ordering=null;this.max=null;this.one=false;}
  select(){return this;}
  eq(key,value){this.filters.push(row=>row[key]===value);return this;}
  order(key,opts={}){this.ordering={key,ascending:opts.ascending!==false};return this;}
  limit(value){this.max=value;return this;}
  insert(payload){this.operation='insert';this.payload=payload;return this;}
  update(payload){this.operation='update';this.payload=payload;return this;}
  single(){this.one=true;return this;}
  maybeSingle(){this.one=true;return this;}
  execute(){
    const rows=tables[this.table]||[];
    let result=rows.filter(row=>this.filters.every(fn=>fn(row)));
    if(this.operation==='select'){
      result=result.map(clone);
      if(this.ordering){const {key,ascending}=this.ordering;result.sort((a,b)=>String(a[key]||'').localeCompare(String(b[key]||''))*(ascending?1:-1));}
      if(this.max!=null) result=result.slice(0,this.max);
      return {data:this.one?(result[0]||null):result,error:null};
    }
    window.__salesHistoryWrites.push({table:this.table,operation:this.operation,payload:clone(this.payload)});
    if(this.operation==='update') result.forEach(row=>Object.assign(row,clone(this.payload)));
    if(this.operation==='insert'){
      const values=(Array.isArray(this.payload)?this.payload:[this.payload]).map((value,index)=>({id:this.table+'-'+(rows.length+index+1),created_at:new Date().toISOString(),...clone(value)}));
      rows.push(...values);result=values;
    }
    return {data:this.one?(result[0]||null):result.map(clone),error:null};
  }
  then(resolve,reject){return Promise.resolve(this.execute()).then(resolve,reject);}
}

const addActivity = (saleId, action, previousValue, newValue) => {
  const entry = {
    id: 'activity-' + (tables.sales_activity_log.length + 1),
    user_id: 'test-user',
    sale_id: saleId,
    action,
    previous_value: clone(previousValue),
    new_value: clone(newValue),
    created_at: new Date().toISOString()
  };
  tables.sales_activity_log.unshift(entry);
};
const rpc = async (name, args) => {
  const sale = sales.find(row => row.id === args.p_sale_id);
  if (!sale) return { data: null, error: new Error('Venda não encontrada.') };
  if (name === 'cancel_draft_sale_with_activity') {
    if (sale.status !== 'draft') return { data: null, error: new Error('Rascunho não encontrado ou não pode ser cancelado.') };
    sale.status = 'cancelled';
    addActivity(sale.id, 'draft_sale_cancelled', { status: 'draft' }, { status: 'cancelled' });
    return { data: null, error: null };
  }
  if (name === 'update_sale_fulfillment_with_activity') {
    if (sale.status !== 'completed') return { data: null, error: new Error('Venda não permite alteração do andamento.') };
    const previous = sale.fulfillment_status || 'pending';
    sale.fulfillment_status = args.p_next_status;
    addActivity(sale.id, 'fulfillment_status_changed', { fulfillment_status: previous }, { fulfillment_status: args.p_next_status });
    return { data: null, error: null };
  }
  if (name === 'update_sale_payment_method_with_activity') {
    const payment = (sale.sale_payments || []).find(row => row.id === args.p_payment_id);
    if (!payment) return { data: null, error: new Error('Pagamento não encontrado.') };
    const previous = { payment_method: payment.payment_method, fee_rate: payment.fee_rate || 0, notes: payment.notes || null };
    Object.assign(payment, {
      payment_method: args.p_payment_method,
      payment_channel: args.p_payment_channel,
      card_brand: args.p_card_brand,
      fee_rate: args.p_fee_rate,
      fee_amount: args.p_fee_amount,
      net_amount: args.p_net_amount,
      notes: args.p_notes
    });
    addActivity(sale.id, 'payment_method_changed', previous, {
      payment_method: args.p_payment_method,
      fee_rate: args.p_fee_rate
    });
    return { data: null, error: null };
  }
  return { data: null, error: new Error('RPC não implementado no mock: ' + name) };
};

export const supabase={from:table=>new Query(table),rpc,auth:{getUser:async()=>({data:{user:{id:'test-user'}},error:null})}};
