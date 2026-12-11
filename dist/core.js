// Shared business rules. The interface and automated checks use this module.
import {validatePartners} from './partners.js?v=c507aa23a2fb';
import {servicesFor} from './costing.js?v=c507aa23a2fb';
import {validateChannels} from './channels.js?v=c507aa23a2fb';
export const round = (n, p=2) => Math.round((n + Number.EPSILON)*10**p)/10**p;
export function numeric(n, label, min=0, integer=false) {
  const v=Number(n); if(n==='' || n===null || !Number.isFinite(v) || v<min || (integer&&!Number.isInteger(v))) throw Error(`${label}: informe ${integer?'um inteiro':'um número'} maior ou igual a ${min}.`); return v;
}
export function balance(state, type, id) {
  const item=(type==='material'?state.materials:state.products).find(x=>x.id===id);
  return round((item?.opening_qty||0)+state.movements.filter(x=>x.item_type===type&&x.item_id===id).reduce((a,x)=>a+x.qty,0),6);
}
export function unitCost(state, id) {
  const p=state.products.find(x=>x.id===id);if(!p)throw Error('Produto não encontrado.');
  const materials=state.recipes.filter(x=>x.product_id===id).reduce((sum,r)=>{const m=state.materials.find(x=>x.id===r.material_id);return sum+r.qty*(1+m.loss_pct/100)*m.pack_price/m.pack_qty;},0);
  const services=servicesFor(p).reduce((sum,s)=>sum+s.qty*s.unit_cost,0);
  return {materials,services,total:materials+services,complete:Boolean(p.cost_complete&&state.recipes.some(r=>r.product_id===id)&&state.materials.filter(m=>state.recipes.some(r=>r.product_id===id&&r.material_id===m.id)).every(m=>m.price_confirmed))};
}
export function capacity(state,id) {
  const recipe=state.recipes.filter(x=>x.product_id===id&&x.qty>0);
  return recipe.length?Math.max(0,Math.min(...recipe.map(r=>{const m=state.materials.find(x=>x.id===r.material_id);return Math.floor((balance(state,'material',r.material_id)+1e-9)/(r.qty*(1+m.loss_pct/100)));}))):0;
}
export function productionPlan(state, lines) {
  const required=new Map();let totalCost=0,qty=0,revenue=0;
  for(const line of lines){numeric(line.qty,'Quantidade',0,true);const p=state.products.find(x=>x.id===line.product_id);if(!p)throw Error('Produto não encontrado.');qty+=line.qty;totalCost+=unitCost(state,p.id).total*line.qty;revenue+=p.price*line.qty;
    for(const r of state.recipes.filter(x=>x.product_id===p.id)){const m=state.materials.find(x=>x.id===r.material_id);required.set(m.id,(required.get(m.id)||0)+r.qty*line.qty*(1+m.loss_pct/100));}}
  const materials=[...required].map(([id,needed])=>{const m=state.materials.find(x=>x.id===id),stock=balance(state,'material',id),shortage=Math.max(0,needed-stock),packs=Math.max(0,Math.ceil((shortage-1e-8)/m.pack_qty));return {...m,needed,stock,shortage,packs,purchase:packs*m.pack_price};});
  return {materials,qty,totalCost,revenue,contribution:revenue-totalCost,margin:revenue>0?(revenue-totalCost)/revenue:null,purchases:materials.reduce((a,m)=>a+m.purchase,0),canProduce:qty>0&&materials.every(m=>m.shortage<1e-8)};
}
export function completeProduction(state, lines, id, date) {
  if(state.orders.some(x=>x.id===id&&x.status==='completed'))throw Error('Produção já concluída.');
  const plan=productionPlan(state,lines);if(!plan.canProduce)throw Error('Materiais insuficientes. Registre as entradas antes de concluir.');
  const movements=[...state.movements,...plan.materials.map(m=>({id:crypto.randomUUID(),date,item_type:'material',item_id:m.id,qty:-m.needed,reason:'production',reference:id})),...lines.filter(l=>l.qty>0).map(l=>({id:crypto.randomUUID(),date,item_type:'product',item_id:l.product_id,qty:l.qty,reason:'production',reference:id}))];
  return {...state,movements,orders:[...state.orders.filter(x=>x.id!==id),{id,date,status:'completed',lines,cost_snapshot:plan.totalCost}]};
}
export function recordSale(state,sale,{moveStock=true}={}) {
  numeric(sale.qty,'Quantidade',1,true);numeric(sale.revenue,'Receita');numeric(sale.fees,'Taxas');numeric(sale.shipping,'Frete');
  if(!['sale','sample','gift'].includes(sale.kind))throw Error('Tipo de saída inválido.');
  if(sale.kind==='sale'&&sale.revenue<=0)throw Error('Venda precisa de receita positiva.');
  if(sale.kind!=='sale'&&sale.revenue!==0)throw Error('Amostra e brinde devem ter receita zero.');
  if(state.sales.some(x=>x.id===sale.id))throw Error('Lançamento já registrado.');
  if(moveStock&&balance(state,'product',sale.product_id)<sale.qty)throw Error('Estoque de produto acabado insuficiente. Registre a produção ou o saldo inicial.');
  return {...state,sales:[...state.sales,{...sale,stock_effect:moveStock?'movement':'none',imported:false,cost_snapshot:unitCost(state,sale.product_id).total}],movements:moveStock?[...state.movements,{id:crypto.randomUUID(),date:sale.date,item_type:'product',item_id:sale.product_id,qty:-sale.qty,reason:sale.kind,reference:sale.id}]:state.movements};
}
export function summary(state,year='all') {
  const sales=state.sales.filter(x=>year==='all'||x.date.startsWith(year));const expenses=state.expenses.filter(x=>year==='all'||x.date.startsWith(year));
  const revenue=sales.reduce((a,x)=>a+x.revenue,0),units=sales.reduce((a,x)=>a+x.qty,0),paidUnits=sales.filter(x=>x.kind==='sale').reduce((a,x)=>a+x.qty,0);
  return {sales,revenue,units,paidUnits,records:sales.length,average:units?revenue/units:null,expenses:expenses.reduce((a,x)=>a+x.amount,0),zero:sales.filter(x=>x.revenue===0).length};
}
export function validateState(s){
  validatePartners(s);
  validateChannels(s);
  for(const m of s.materials){numeric(m.pack_qty,'Quantidade do pacote',0.000001);numeric(m.pack_price,'Preço');numeric(m.opening_qty,'Saldo inicial');numeric(m.loss_pct,'Perda');if(m.loss_pct>100)throw Error('Perda deve ser de 0 a 100%.');}
  for(const p of s.products){numeric(p.price,'Preço de venda');numeric(p.service_cost,'Serviços');numeric(p.opening_qty,'Saldo inicial',0,true);for(const key of ['cac','platform_fee_pct','platform_fixed_cost'])if(p[key]!==undefined&&p[key]!==null)numeric(p[key],'Custo comercial');if(p.platform_fee_pct>100)throw Error('Taxa da plataforma deve ser de 0 a 100%.');if(p.services!==undefined&&!Array.isArray(p.services))throw Error('Lista de serviços inválida.');for(const line of servicesFor(p)){if(!line.name?.trim())throw Error('Informe o nome do serviço.');numeric(line.qty,'Quantidade do serviço',0.000001);numeric(line.unit_cost,'Custo do serviço');}}
  for(const r of s.recipes){if(!s.products.some(p=>p.id===r.product_id)||!s.materials.some(m=>m.id===r.material_id))throw Error('Ficha técnica inválida.');numeric(r.qty,'Consumo',0.000001);}
  for(const type of ['material','product'])for(const x of type==='material'?s.materials:s.products)if(balance(s,type,x.id)<-1e-6)throw Error('Movimentação deixaria estoque negativo.');
  return true;
}
