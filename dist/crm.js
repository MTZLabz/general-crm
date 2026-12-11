export const UF_NAMES={AC:'Acre',AL:'Alagoas',AP:'Amapá',AM:'Amazonas',BA:'Bahia',CE:'Ceará',DF:'Distrito Federal',ES:'Espírito Santo',GO:'Goiás',MA:'Maranhão',MT:'Mato Grosso',MS:'Mato Grosso do Sul',MG:'Minas Gerais',PA:'Pará',PB:'Paraíba',PR:'Paraná',PE:'Pernambuco',PI:'Piauí',RJ:'Rio de Janeiro',RN:'Rio Grande do Norte',RS:'Rio Grande do Sul',RO:'Rondônia',RR:'Roraima',SC:'Santa Catarina',SP:'São Paulo',SE:'Sergipe',TO:'Tocantins'};
export const MACRO={Norte:['AC','AP','AM','PA','RO','RR','TO'],Nordeste:['AL','BA','CE','MA','PB','PE','PI','RN','SE'],'Centro-Oeste':['DF','GO','MT','MS'],Sudeste:['ES','MG','RJ','SP'],Sul:['PR','RS','SC']};
export const clean=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
export function ufOf(value){const s=clean(value);return Object.keys(UF_NAMES).find(uf=>clean(uf)===s||clean(UF_NAMES[uf])===s)||({brasilia:'DF',pernabuco:'PE'}[s])||null;}
export const regionOf=uf=>Object.keys(MACRO).find(k=>MACRO[k].includes(uf))||'Sem UF';
export function purchaseTier(value){return value<=0?'Sem compras vinculadas':value<=250?'Até R$ 250':value<=1000?'De R$ 250 a R$ 1 mil':value<=5000?'De R$ 1 mil a R$ 5 mil':'Acima de R$ 5 mil';}
export function purchases(state,id){const sales=state.sales.filter(s=>s.lead_id===id&&s.kind==='sale'&&s.status!=='cancelled');const total=Math.round(sales.reduce((a,s)=>a+s.revenue,0)*100)/100;return {sales,total,units:sales.reduce((a,s)=>a+s.qty,0),first:sales.reduce((a,s)=>!a||s.date<a?s.date:a,''),last:sales.reduce((a,s)=>s.date>a?s.date:a,''),tier:purchaseTier(total)};}
// Buyers have no stable customer IDs in the original source. Create separate,
// reviewable groups; never merge a prospect based on a similar name.
export function migrateCRM(input){
 if(input.meta.crm_version>=1||!input.sales.length)return input;
 const s=structuredClone(input),groups=new Map();
 for(const sale of s.sales){if(sale.lead_id||!sale.customer?.trim()||sale.kind!=='sale')continue;
  const name=clean(sale.customer),generic=['representante','cliente','consumidor','-','--','n/a','nao informado','nao identificado'].includes(name),key=[name,clean(sale.city),ufOf(sale.state)||clean(sale.state),generic?clean(sale.channel):''].join('|');
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push(sale);
 }
 for(const rows of groups.values()){
  const first=rows[0],id=crypto.randomUUID(),generic=['representante','cliente','consumidor','-','--','n/a','nao informado','nao identificado'].includes(clean(first.customer));
  s.leads.push({id,name:generic?(clean(first.customer)==='representante'?'Representante':'Comprador não identificado')+' · '+first.channel:first.customer,city:first.city||'',state:ufOf(first.state)||first.state||'',stage:'cliente',entity_type:generic?'representante':'pessoa',category:'Comprador do histórico',source:'Histórico de vendas',phone:'',whatsapp:'',email:'',address:'',website:'',notes:'Agrupado pelo nome, cidade e UF das vendas. Conferir identidade e completar contato.',next_action:'Completar cadastro',last_contact:'',next_contact:'',location_confirmed:false,identity_review:true,created_from_sales:true,priority:'normal',contact_permission:'nao_informada',interactions:[],raw:[]});
  for(const sale of rows){sale.lead_id=id;sale.customer_link_source='historical_group';}
 }
 s.meta.crm_version=1;return s;
}
export function saleRegion(sale,state){const uf=ufOf(sale.state);if(uf)return uf;const lead=state.leads.find(l=>l.id===sale.lead_id);return lead?.location_confirmed?ufOf(lead.state):null;}
export function regionStats(state,{period='all',confirmed=false}={}){
 const rows=Object.keys(UF_NAMES).map(uf=>({uf,name:UF_NAMES[uf],region:regionOf(uf),leads:0,buyers:0,revenue:0,units:0,records:0,provisional:0}));const by=Object.fromEntries(rows.map(r=>[r.uf,r]));
 const unknown={leads:0,revenue:0,units:0,records:0},excluded={leads:0};const buyers=new Map();
 for(const l of state.leads){if(confirmed&&!l.location_confirmed){excluded.leads++;continue;}const uf=ufOf(l.state);if(!uf){unknown.leads++;continue;}by[uf].leads++;if(!l.location_confirmed)by[uf].provisional++;}
 for(const sale of state.sales){if((period!=='all'&&!sale.date.startsWith(period))||sale.kind!=='sale'||sale.status==='cancelled')continue;
  const uf=saleRegion(sale,state),row=uf?by[uf]:unknown;row.revenue+=sale.revenue;row.units+=sale.qty;row.records++;
  if(uf){if(!buyers.has(uf))buyers.set(uf,new Set());buyers.get(uf).add(sale.lead_id||[clean(sale.customer),clean(sale.city),uf].join('|'));}
 }
 for(const r of rows){r.revenue=Math.round(r.revenue*100)/100;r.buyers=buyers.get(r.uf)?.size||0;}
 unknown.revenue=Math.round(unknown.revenue*100)/100;
 const regions=Object.keys(MACRO).map(name=>({name,...['leads','buyers','revenue','units','records'].reduce((o,k)=>({...o,[k]:rows.filter(r=>r.region===name).reduce((a,r)=>a+r[k],0)}),{}),provisional:rows.filter(r=>r.region===name).reduce((a,r)=>a+r.provisional,0)}));
 return {rows,regions,unknown,excluded};
}
