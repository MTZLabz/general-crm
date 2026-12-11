const rounded = value => Math.round((value + Number.EPSILON) * 100) / 100;
const known = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
function amount(value, label, min=0) {
  if(!known(value) || Number(value)<min) throw Error(`${label}: informe um valor maior ou igual a ${min}.`);
  return Number(value);
}
export function defaultChannels() {
  return [{id:'direct',name:'Direto',kind:'direct',fee_pct:0,fixed_fee:0,fixed_basis:'order',active:true,prices:{}},...['Mercado Livre','Shopee','Amazon'].map((name,i)=>({id:'platform-'+i,name,kind:'platform',fee_pct:null,fixed_fee:null,fixed_basis:'unit',active:true,prices:{}}))];
}
export function ensureChannels(input) {
  if(Array.isArray(input.meta?.sales_channels))return input;
  return {...input,meta:{...input.meta,sales_channels:defaultChannels()}};
}
export function channelsFor(state) {return state.meta?.sales_channels ?? defaultChannels();}
export function channelReady(channel) {return known(channel?.fee_pct)&&known(channel?.fixed_fee);}
export function channelPrice(product,channel) {
  return channel.kind==='platform'&&known(channel.prices?.[product.id])?Number(channel.prices[product.id]):Number(product.price);
}
export function validateChannels(state) {
  if(state.meta?.sales_channels===undefined)return true;
  const names=new Set(),ids=new Set();
  if(!Array.isArray(state.meta.sales_channels))throw Error('Cadastro de canais inválido.');
  for(const c of state.meta.sales_channels) {
    const name=c.name?.trim().toLocaleLowerCase('pt-BR');
    if(!c.id||ids.has(c.id)||!name||names.has(name))throw Error('Canal duplicado ou sem nome.');ids.add(c.id);names.add(name);
    if(!['direct','platform'].includes(c.kind)||!['unit','order'].includes(c.fixed_basis))throw Error('Tipo de canal ou cobrança inválido.');
    for(const field of ['fee_pct','fixed_fee'])if(c[field]!==null&&c[field]!==undefined)amount(c[field],'Taxa');
    if(c.fee_pct>100)throw Error('Taxa percentual deve ser de 0 a 100%.');
    if(!c.prices||Array.isArray(c.prices)||typeof c.prices!=='object')throw Error('Preços do canal inválidos.');
    for(const value of Object.values(c.prices))if(value!==null)amount(value,'Preço no canal',0.01);
  }
  if(!state.meta.sales_channels.some(c=>c.id==='direct'&&c.kind==='direct'&&c.active!==false))throw Error('Mantenha a venda direta ativa.');
  return true;
}
export function saleQuote(state,{product_id,channel_id,qty,unit_price,discount=0,shipping=0}) {
  const product=state.products.find(p=>p.id===product_id),channel=channelsFor(state).find(c=>c.id===channel_id);
  if(!product)throw Error('Produto não encontrado.');
  if(!channel||channel.active===false)throw Error('Selecione um canal ativo.');
  if(!channelReady(channel))throw Error(`Configure as taxas de ${channel.name} em Canais e taxas.`);
  const quantity=amount(qty,'Quantidade',1);if(!Number.isInteger(quantity))throw Error('Quantidade deve ser um inteiro.');
  const price=amount(unit_price??channelPrice(product,channel),'Valor por unidade',0.01),gross=rounded(quantity*price),off=rounded(amount(discount,'Desconto'));
  if(channel.kind!=='direct'&&off>0)throw Error('Desconto neste campo é exclusivo da venda direta.');
  if(off>=gross)throw Error('O desconto deve ser menor que o total da venda.');
  const revenue=rounded(gross-off),fee_pct=amount(channel.fee_pct,'Taxa percentual');if(fee_pct>100)throw Error('Taxa percentual deve ser de 0 a 100%.');
  const percentage=rounded(revenue*fee_pct/100),fixed=rounded(amount(channel.fixed_fee,'Tarifa fixa')*(channel.fixed_basis==='unit'?quantity:1)),fees=rounded(percentage+fixed),freight=rounded(amount(shipping,'Custo de envio'));
  return {pricing_version:1,channel_id:channel.id,channel:channel.name,qty:quantity,unit_price:price,gross_revenue:gross,discount:off,revenue,fee_pct,fee_percent_amount:percentage,fee_fixed_amount:fixed,fees,shipping:freight,net_receivable:rounded(revenue-fees-freight),channel_snapshot:{id:channel.id,name:channel.name,kind:channel.kind,fee_pct,fixed_fee:Number(channel.fixed_fee),fixed_basis:channel.fixed_basis}};
}
