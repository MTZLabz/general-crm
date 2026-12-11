// Unset commercial costs remain unknown; a confirmed zero is a valid value.
export function servicesFor(product) {
  return Array.isArray(product.services) ? product.services : (product.service_cost > 0 ? [{name:'Serviços importados · detalhar etapas',qty:1,unit_cost:product.service_cost}] : []);
}
export function commercialMargin(product, cost) {
  const known = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
  const price = Number(product.price), gross = price - cost.total;
  const directKnown = known(product.cac), platformKnown = known(product.platform_fee_pct) && known(product.platform_fixed_cost);
  const platform = platformKnown ? price * Number(product.platform_fee_pct) / 100 + Number(product.platform_fixed_cost) : null;
  const direct = directKnown ? gross - Number(product.cac) : null;
  const marketplace = directKnown && platformKnown ? direct - platform : null;
  return {gross,grossPct:price>0?gross/price:null,platform,direct,directPct:price>0&&direct!==null?direct/price:null,marketplace,marketplacePct:price>0&&marketplace!==null?marketplace/price:null,partial:!cost.complete};
}
