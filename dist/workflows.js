import {balance,numeric,round,validateState} from './core.js?v=c507aa23a2fb';
const legacyIds=new Set(['NCK_Tradicional','NCK_Tradicional_Novo','NCK_Colorido','NCK_Branco','NCK_Azul_Turquesa','NCK_Preto_Amarelo','NCK_Verde_fluorescente','NCK_Marrom','NCK_Preto_Verde','NCK_Rosa_Fluorescente','NCK_Dourado','NCK_Azul_Turquesa_Pink','NCK_Cinza_Chumbo','NCK_Preto','NCK_Cinza','NCK_Vermelho']);
// Reversible catalog migration: preserve original documents and references.
// Idempotent; only the known imported catalog is consolidated, never new SKUs.
export function consolidateCatalog(input){
 if(input.meta?.catalog_version>=2||!input.products.some(p=>legacyIds.has(p.id)))return input;
 const s=structuredClone(input),old=s.products.filter(p=>legacyIds.has(p.id)),canonical='NCK_Tradicional';
 const base=old.find(p=>p.id===canonical)||old[0];
 s.meta={...s.meta,catalog_version:2,catalog_archive:{products:old,recipes:s.recipes.filter(r=>legacyIds.has(r.product_id))}};
 s.products=[{...base,id:canonical,name:'Nunchaku Tradicional',opening_qty:old.reduce((a,p)=>a+p.opening_qty,0)},...s.products.filter(p=>!legacyIds.has(p.id))];
 const baseRecipe=s.recipes.filter(r=>r.product_id===base.id);
 s.recipes=[...baseRecipe.map(r=>({...r,id:canonical+'--'+r.material_id,product_id:canonical})),...s.recipes.filter(r=>!legacyIds.has(r.product_id))];
 s.sales=s.sales.map(x=>legacyIds.has(x.product_id)&&x.product_id!==canonical?{...x,original_product_id:x.original_product_id||x.product_id,product_id:canonical}:x);
 s.movements=s.movements.map(x=>x.item_type==='product'&&legacyIds.has(x.item_id)&&x.item_id!==canonical?{...x,original_item_id:x.original_item_id||x.item_id,item_id:canonical}:x);
 s.orders=s.orders.map(o=>{if(!o.lines.some(l=>legacyIds.has(l.product_id)&&l.product_id!==canonical))return o;const totals=new Map();for(const l of o.lines){const id=legacyIds.has(l.product_id)?canonical:l.product_id;totals.set(id,(totals.get(id)||0)+l.qty);}return {...o,original_lines:o.original_lines||o.lines,lines:[...totals].map(([product_id,qty])=>({product_id,qty}))};});
 validateState(s);return s;
}
export function receiveQuantity(state,type,id,qty,basis='unit'){
 const amount=numeric(qty,'Quantidade',0.000001,type==='product');
 const m=state.materials.find(m=>m.id===id);
 return round(amount*(type==='material'&&basis==='pack'?m.pack_qty:1),6);
}
export function inventoryCount(state,counts,date){
 const s=structuredClone(state);
 for(const c of counts){const value=numeric(c.qty,'Contagem',0,c.type==='product');const qty=round(value-balance(s,c.type,c.id),6);if(qty)s.movements.push({id:crypto.randomUUID(),date,item_type:c.type,item_id:c.id,qty,reason:'adjustment',reference:'Contagem física '+date});}
 s.meta.stock_checked_at=date;validateState(s);return s;
}
export function dueContacts(state,date){return state.leads.filter(l=>l.next_contact&&l.next_contact<=date&&l.stage!=='descartado'&&l.contact_permission!=='nao_contatar').sort((a,b)=>a.next_contact.localeCompare(b.next_contact));}
