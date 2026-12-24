import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openInventory, createProduct, registerMovement, listProducts, listMovements, seed } from '../backend/db.js';
import { createInventoryServer } from '../backend/server.js';
const product={sku:'demo',name:'Demo',category:'Prueba',minimum:3};
test('registro, transacciones, saldo no negativo e historial',()=>{
 const db=openInventory();const p=createProduct(db,product);
 registerMovement(db,{product_id:p.id,type:'entry',quantity:5});
 registerMovement(db,{product_id:p.id,type:'exit',quantity:2});
 assert.equal(listProducts(db)[0].stock,3);
 assert.equal(listProducts(db)[0].low_stock,1);
 assert.throws(()=>registerMovement(db,{product_id:p.id,type:'exit',quantity:4}),/insuficiente/);
 assert.equal(listProducts(db)[0].stock,3);assert.equal(listMovements(db).length,2);
 assert.throws(()=>createProduct(db,product),/SKU/);
 assert.throws(()=>registerMovement(db,{product_id:p.id,type:'entry',quantity:1.5}),/entera/);
 db.close();
});
test('persistencia y semilla idempotente',()=>{
 const dir=mkdtempSync(join(tmpdir(),'inventory-test-')),path=join(dir,'demo.sqlite');
 try {let db=openInventory(path);seed(db);const p=listProducts(db)[0];registerMovement(db,{product_id:p.id,type:'entry',quantity:2});db.close();db=openInventory(path);seed(db);assert.equal(listProducts(db)[0].stock,p.stock+2);assert.equal(listProducts(db).length,6);db.close();}finally{rmSync(dir,{recursive:true,force:true});}
});
test('API y archivos de interfaz desde servidor real',async()=>{
 const db=openInventory();const server=createInventoryServer(db);await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  const base='http://127.0.0.1:'+server.address().port;
  const post=(path,data)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const html=await (await fetch(base+'/')).text();assert.match(html,/InventoryFlow/);
  assert.equal((await fetch(base+'/app.js')).status,200);assert.equal((await fetch(base+'/styles.css')).status,200);
  let res=await post('/api/products',product);assert.equal(res.status,201);const p=await res.json();
  res=await post('/api/movements',{product_id:p.id,type:'entry',quantity:8});assert.equal(res.status,201);
  res=await post('/api/movements',{product_id:p.id,type:'exit',quantity:9});assert.equal(res.status,409);
  const products=await (await fetch(base+'/api/products')).json();assert.equal(products[0].stock,8);
  const history=await (await fetch(base+'/api/movements')).json();assert.equal(history.length,1);
  assert.equal((await fetch(base+'/api/unknown')).status,404);
 }finally{await new Promise(r=>server.close(r));db.close();}
});
