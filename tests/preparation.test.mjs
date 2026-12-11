import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validateState, unitCost, completeProduction, balance, recordSale} from '../dist/core.js';
import {cloudConfig, configure, signIn, loadCloud, saveCloud, hasSession} from '../dist/cloud.js';

const seed=JSON.parse(fs.readFileSync(new URL('../dist/bootstrap.json',import.meta.url),'utf8'));

test('Synthetic seed has no imported contacts or commercial history',()=>{
  assert.equal(validateState(seed),true);
  for(const key of ['leads','sales','expenses','orders','movements'])assert.deepEqual(seed[key],[]);
  assert.equal(seed.meta.source,'Synthetic demonstration data');
  assert.equal(seed.meta.catalog_archive,undefined);
  assert.equal(unitCost(seed,'demo-product').total,7);
});

test('Synthetic production consumes components and sales preserve their historical cost',()=>{
  const produced=completeProduction(structuredClone(seed),[{product_id:'demo-product',qty:2}],'demo-order','2026-12-10');
  assert.equal(balance(produced,'material','demo-material'),96);
  assert.equal(balance(produced,'product','demo-product'),12);
  const sold=recordSale(produced,{id:'demo-sale',date:'2026-12-10',product_id:'demo-product',kind:'sale',qty:1,revenue:30,fees:0,shipping:0});
  assert.equal(balance(sold,'product','demo-product'),11);
  assert.equal(sold.sales[0].cost_snapshot,7);
  sold.materials[0].pack_price=40;
  assert.equal(unitCost(sold,'demo-product').total,11);
  assert.equal(sold.sales[0].cost_snapshot,7);
  assert.equal(seed.movements.length,0);
});

test('Remote operations cannot reuse old browser credentials or issue requests',async()=>{
  const previousFetch=globalThis.fetch;
  let calls=0;
  globalThis.fetch=()=>{calls++;throw Error('Unexpected network request');};
  try{
    assert.equal(cloudConfig(),null);
    assert.equal(hasSession(),false);
    assert.throws(()=>configure('https://example.invalid','dummy'),/disabled/);
    for(const operation of [()=>signIn('demo@example.invalid','dummy'),()=>loadCloud(),()=>saveCloud(seed,0)])await assert.rejects(operation,/disabled/);
    assert.equal(calls,0);
  }finally{globalThis.fetch=previousFetch;}
});
