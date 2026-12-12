const clone = value => JSON.parse(JSON.stringify(value));
const state = {
 financial_accounts:[
  {id:'acc-cash',name:'Caixa físico',account_type:'cash'},
  {id:'acc-pix',name:'Conta PIX',account_type:'pix'},
  {id:'acc-bank',name:'Banco',account_type:'bank'},
  {id:'acc-debit',name:'Cartões débito',account_type:'debit_card'},
  {id:'acc-credit',name:'Cartões crédito',account_type:'credit_card'},
  {id:'acc-other',name:'Outras movimentações',account_type:'other'}
 ],
 financial_categories:[
  {id:'cat-income',name:'Recebimentos diversos',entry_type:'income'},
  {id:'cat-expense',name:'Despesas operacionais',entry_type:'expense'}
 ],
 financial_entries:[
  {id:'entry-1',entry_type:'income',description:'Venda balcão teste',amount:50,status:'paid',account_id:'acc-cash',entry_date:'2026-12-11',payment_date:'2026-12-11'},
  {id:'entry-2',entry_type:'expense',description:'Conta de luz',amount:20,status:'pending',due_date:'2026-12-20',entry_date:'2026-12-11'}
 ],
 financial_transfers:[], sales:[{id:'sale-1',status:'completed',total_amount:100,created_at:'2026-12-11'}],
 sale_payments:[{id:'sp-1',sale_id:'sale-1',payment_method:'pix',amount:100,payment_date:'2026-12-11'}],
 payment_fee_settings:[], purchases:[],purchase_payments:[],
 consignment_sales:[],consignment_payments:[]
};
let seq=0;
window.__financeMockWrites=[];
window.__financeMockState=state;
class Query{
 constructor(table){this.table=table;this.filters=[];this.operation='select';this.payload=null;this.columns='*';this.one=false;}
 select(columns='*'){this.columns=columns;return this;}
 order(){return this;} eq(k,v){this.filters.push([k,v]);return this;} neq(k,v){this.filters.push([k,'!'+v]);return this;}
 insert(payload){this.operation='insert';this.payload=payload;return this;}
 upsert(payload){this.operation='upsert';this.payload=payload;return this;}
 update(payload){this.operation='update';this.payload=payload;return this;}
 delete(){this.operation='delete';return this;} single(){this.one=true;return this;}
 async execute(){
  let rows=state[this.table]||[];
  const matches=row=>this.filters.every(([k,v])=>String(v).startsWith('!')?row[k]!==String(v).slice(1):row[k]===v);
  if(this.operation==='select') return {data:clone(rows.filter(matches)),error:null};
  window.__financeMockWrites.push({table:this.table,operation:this.operation,payload:clone(this.payload)});
  if(this.operation==='insert'||this.operation==='upsert'){
   const vals=Array.isArray(this.payload)?this.payload:[this.payload];
   const inserted=vals.map(v=>{const row={id:'mock-'+(++seq),...v};rows.push(row);return row;});
   return {data:this.one?clone(inserted[0]):clone(inserted),error:null};
  }
  if(this.operation==='update'){const found=rows.filter(matches);found.forEach(r=>Object.assign(r,this.payload));return {data:this.one?clone(found[0]):clone(found),error:null};}
  if(this.operation==='delete'){state[this.table]=rows.filter(r=>!matches(r));return {data:null,error:null};}
  return {data:null,error:null};
 }
 then(resolve,reject){return this.execute().then(resolve,reject);}
}
export const supabase={
 auth:{getUser:async()=>({data:{user:{id:'test-user'}},error:null})},
 from(table){return new Query(table);}
};
