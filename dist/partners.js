const round=value=>Math.round((value+Number.EPSILON)*100)/100;
export function partnersFor(state){return state.meta?.partners??[];}
export function ensurePartners(state){return state.meta?.partners!==undefined?state:{...state,meta:{...state.meta,partners:[]}};}
export function validatePartners(state){
 if(state.meta?.partners===undefined)return true;
 if(!Array.isArray(state.meta.partners))throw Error('Cadastro de parceiros inválido.');
 const ids=new Set();
 for(const p of state.meta.partners){
  if(!p.id||ids.has(p.id)||!p.name?.trim())throw Error('Parceiro sem nome ou com código duplicado.');ids.add(p.id);
  if(p.commission_pct===null||p.commission_pct===''||!Number.isFinite(Number(p.commission_pct))||p.commission_pct<0||p.commission_pct>100)throw Error('Percentual do parceiro deve ser de 0 a 100%.');
 }
 for(const s of state.sales||[])if(s.partner_id){
  if(!ids.has(s.partner_id)||s.partner_snapshot?.id!==s.partner_id)throw Error('Parceiro da venda não encontrado no cadastro.');
  if(typeof s.partner_pct!=='number'||s.partner_pct<0||s.partner_pct>100||!Number.isFinite(s.partner_pct)||s.partner_base!==s.revenue||s.partner_commission!==round(s.revenue*s.partner_pct/100))throw Error('Repasse da venda inconsistente.');
 }
 return true;
}
// Partner settlement is separate from the amount remitted by the sales channel.
export function withPartner(state,sale,partner_id=''){
 const partner=partner_id?partnersFor(state).find(p=>p.id===partner_id):null;
 if(partner_id&&(!partner||partner.active===false))throw Error('Selecione um parceiro ativo.');
 if(partner&&(partner.commission_pct===null||partner.commission_pct===''||!Number.isFinite(Number(partner.commission_pct))||partner.commission_pct<0||partner.commission_pct>100))throw Error('Informe um percentual de parceiro de 0 a 100%.');
 const base=Number(sale.revenue);if(!Number.isFinite(base)||base<0)throw Error('Valor da venda inválido para o repasse.');
 const pct=partner?Number(partner.commission_pct):0,commission=partner?round(base*pct/100):0;
 const net=typeof sale.net_receivable==='number'&&Number.isFinite(sale.net_receivable)?sale.net_receivable:null;
 return {...sale,partner_id:partner?.id||'',partner_name:partner?.name||'',partner_pct:pct,partner_base:partner?base:0,partner_commission:commission,partner_snapshot:partner?{id:partner.id,name:partner.name,commission_pct:pct,basis:'revenue_after_discount'}:null,net_after_partner:net===null?null:round(net-commission)};
}
export function reassignPartner(state,saleId,partnerId,changedAt){
 const sale=state.sales.find(s=>s.id===saleId);if(!sale)throw Error('Venda não encontrada.');
 if((sale.partner_id||'')===(partnerId||''))return state;
 if(sale.kind!=='sale'||sale.status==='cancelled')throw Error('Vincule parceiros somente a vendas válidas.');
 const updated=withPartner(state,sale,partnerId);
 updated.partner_changes=[...(sale.partner_changes||[]),{changed_at:changedAt,previous:sale.partner_snapshot||null,previous_commission:sale.partner_commission??0,next:updated.partner_snapshot}];
 return {...state,sales:state.sales.map(s=>s.id===saleId?updated:s)};
}
export function partnerStats(state,id,period='all'){
 const sales=state.sales.filter(s=>s.partner_id===id&&s.kind==='sale'&&s.status!=='cancelled'&&(period==='all'||s.date.startsWith(period))).sort((a,b)=>b.date.localeCompare(a.date));
 return {sales,count:sales.length,units:sales.reduce((sum,s)=>sum+s.qty,0),revenue:round(sales.reduce((sum,s)=>sum+s.revenue,0)),commission:round(sales.reduce((sum,s)=>sum+(s.partner_commission||0),0))};
}
