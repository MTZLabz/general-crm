import {clean} from './crm.js?v=c507aa23a2fb';
export function isImportedProspect(l){return !l.created_from_sales&&(/^lead-\d+$/.test(l.id)||Number.isInteger(l.source_row));}
// Old prospect rows leave the active workspace. The application keeps a separate
// browser backup before saving this migration; it is never part of CRM queries.
export function separateProspects(input){
 if(input.meta.customer_workflow_version>=1)return {state:input,removed:[]};
 const linked=new Set(input.sales.map(s=>s.lead_id).filter(Boolean)),removed=input.leads.filter(l=>isImportedProspect(l)&&!linked.has(l.id));
 const s={...input,leads:input.leads.filter(l=>!removed.includes(l)).map(l=>({...l,contact_kind:'customer'})),meta:{...input.meta,customer_workflow_version:1,removed_prospect_count:removed.length,rejected_leads:[]}};
 return {state:s,removed};
}
export function pendingCustomerFields(l){const fields=[];if(!l.name?.trim())fields.push('Nome');if(!(l.phone||l.whatsapp||'').trim())fields.push('Telefone');if(!l.instagram?.trim())fields.push('Instagram');if(!l.address?.trim()||!l.city?.trim()||!l.state?.trim())fields.push('Endereço');return fields;}
export function customerMatches(state,text){const q=clean(text);if(!q)return [];return state.leads.filter(l=>!isImportedProspect(l)||l.contact_kind==='customer').filter(l=>clean(l.name).includes(q)).sort((a,b)=>(clean(a.name)===q?-1:clean(b.name)===q?1:0)||a.name.localeCompare(b.name,'pt-BR')).slice(0,5);}
export function resolveCustomer(state,text,selectedId=''){
 const name=String(text||'').trim();if(!name)return {state,customer:null,created:false};
 const existing=state.leads.filter(l=>clean(l.name)===clean(name));
 const selected=state.leads.find(l=>l.id===selectedId&&clean(l.name)===clean(name));
 if(selected)return {state,customer:selected,created:false};
 if(existing.length===1)return {state,customer:existing[0],created:false};
 if(existing.length>1)throw Error('Há clientes com esse mesmo nome. Selecione um dos resultados para identificar o cadastro.');
 const customer={id:crypto.randomUUID(),name,contact_kind:'customer',entity_type:'pessoa',stage:'cliente',source:'Registro de venda',created_at:new Date().toISOString(),phone:'',whatsapp:'',email:'',instagram:'',address:'',city:'',state:'',category:'',website:'',notes:'',next_action:'Completar cadastro',last_contact:'',next_contact:'',location_confirmed:false,identity_review:false,priority:'normal',contact_permission:'nao_informada',interactions:[],raw:[]};
 return {state:{...state,leads:[...state.leads,customer]},customer,created:true};
}
