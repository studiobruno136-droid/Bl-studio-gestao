const state={
  product_attributes:[{id:'link-1',product_id:'product-1',attribute_id:'attr-size'}],
  product_variants:[],
  variant_attribute_values:[]
};
const attributes=[{id:'attr-size',name:'Tamanho'},{id:'attr-finish',name:'Acabamento'},{id:'attr-style',name:'Estilo'}];
const options=[
  {id:'size-a4',attribute_id:'attr-size',name:'A4'},
  {id:'finish-gold',attribute_id:'attr-finish',name:'Dourado'},
  {id:'style-normal',attribute_id:'attr-style',name:'Normal'}
];
window.__variantState=state;
window.__variantWrites=[];
window.__variantCallback=null;
const clone=value=>JSON.parse(JSON.stringify(value));
class Query{
 constructor(table){this.table=table;this.operation='select';this.payload=null;this.filters=[];this.one=false;}
 select(){return this;}
 eq(key,value){this.filters.push(row=>row[key]===value);return this;}
 insert(payload){this.operation='insert';this.payload=payload;return this;}
 delete(){this.operation='delete';return this;}
 single(){this.one=true;return this.execute();}
 async execute(){
  const rows=state[this.table]||[];
  let result=rows.filter(row=>this.filters.every(fn=>fn(row)));
  if(this.operation==='select') return {data:this.one?(result[0]||null):clone(result),error:null};
  window.__variantWrites.push({table:this.table,operation:this.operation,payload:clone(this.payload)});
  if(this.operation==='delete'){result.forEach(row=>rows.splice(rows.indexOf(row),1));return {data:null,error:null};}
  if(this.table==='variant_attribute_values'&&window.__failAttributeValues) return {data:null,error:{message:'Falha simulada ao gravar atributos'}};
  const values=(Array.isArray(this.payload)?this.payload:[this.payload]).map((row,index)=>({
    id:this.table+'-'+(rows.length+index+1),
    ...(this.table==='product_variants'?{sku:'QD-TEST-02',barcode:'BL-TEST-002'}:{}),
    ...clone(row)
  }));
  rows.push(...values);
  return {data:this.one?(values[0]||null):clone(values),error:null};
 }
 then(resolve,reject){return Promise.resolve(this.execute()).then(resolve,reject);}
}
export const supabase={from:table=>new Query(table)};
// O scanner do Vite também analisa as páginas de Configurações neste harness.
// Elas devem permanecer no modo sem Supabase real durante os testes isolados.
export const isSupabaseConfigured = false;
export {attributes,options};
