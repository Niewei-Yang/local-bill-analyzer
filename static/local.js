"use strict";
function rows(db,sql,args=[]){
  const stmt=db.prepare(sql);
  try{
    stmt.bind(args);
    const out=[];
    while(stmt.step())out.push(stmt.getAsObject());
    return out;
  }finally{stmt.free();}
}
function rulesOf(db){return rows(db,"SELECT * FROM category_rules ORDER BY priority DESC,id");}
function insertBill(db,{platform,records,filename,hash}){
  const first=rows(db,"SELECT min(transaction_time) t FROM transactions WHERE platform!='校内收入'")[0].t;
  const total=records.length;
  if(platform==="校内收入"&&first)records=records.filter(r=>r.transaction_time.slice(0,7)>=first.slice(0,7));
  if(!records.length)throw Error(total?"所有记录早于支出起始月份":"文件里没有交易");
  const result={inserted:0,updated:0,unchanged:0,excluded:total-records.length};
  const rules=rulesOf(db),fields=definitions.fields;
  db.run("INSERT INTO import_batches(filename,platform,source_sha256,total_rows) VALUES(?,?,?,?)",[filename,platform,hash,records.length]);
  const id=rows(db,"SELECT last_insert_rowid() id")[0].id;
  const names=[...fields,"fingerprint","import_batch_id"];
  const write=db.prepare("INSERT INTO transactions("+names.join(",")+") VALUES("+names.map(()=>"?").join(",")+") ON CONFLICT(fingerprint) DO UPDATE SET "+
    [...fields,"import_batch_id"].map(k=>k+"=excluded."+k).join(",")+",updated_at=CURRENT_TIMESTAMP");
  try{
    for(const x of records){
      x.category=classify(x,rules);
      const old=rows(db,"SELECT * FROM transactions WHERE fingerprint=?",[x.fingerprint])[0];
      if(old&&fields.every(k=>x[k]===old[k])){result.unchanged++;continue;}
      write.run([...fields.map(k=>x[k]),x.fingerprint,id]);
      result[old?"updated":"inserted"]++;
    }
  }finally{write.free();}
  db.run("UPDATE import_batches SET inserted_rows=?,updated_rows=?,unchanged_rows=? WHERE id=?",[result.inserted,result.updated,result.unchanged,id]);
  return result;
}
function editRules(db,url,options){
  const rule=options.body&&JSON.parse(options.body);
  if(options.method==="DELETE")db.run("DELETE FROM category_rules WHERE id=?",[Number(url.pathname.split("/").pop())]);
  else{
    if(!rule.pattern.trim()||!rule.category.trim())throw Error("请输入关键词和分类");
    db.run("INSERT INTO category_rules(field,pattern,category,priority) VALUES(?,?,?,?)",[rule.field,rule.pattern.trim(),rule.category.trim(),rule.priority]);
  }
  let reclassified=0;
  if(!rule||rule.apply_existing){
    const rules=rulesOf(db);
    for(const x of rows(db,"SELECT * FROM transactions")){
      const category=classify(x,rules);
      if(category!==x.category){
        db.run("UPDATE transactions SET category=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",[category,x.id]);
        reclassified++;
      }
    }
  }
  return {reclassified};
}
const engine=initSqlJs({locateFile:f=>"/vendor/"+f});
const ready=new Promise(resolve=>document.addEventListener("DOMContentLoaded",()=>resolve(cloudLogin()),{once:true}));
const writeBook=action=>navigator.locks.request("neon-ledger-write",action);

async function updateLedger(change,restore){
  const ctx=await ready;
  return writeBook(async()=>{
    const before=ctx.db.export();
    const copy=new ctx.SQL.Database(restore||before);
    try{
      copy.run("PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON; BEGIN");
      const result=change(copy);
      copy.run("COMMIT");
      const changes={payload:await encodeBook(copy.export())};
      if(restore)changes.previous=await encodeBook(before);
      await saveCloud(ctx,changes);
      ctx.db.close();
      ctx.db=copy;
      return result;
    }catch(e){copy.close();throw e;}
  });
}
async function localRequest(path,options={}){
  const ctx=await ready;
  const url=new URL(path,location.origin),p=Object.fromEntries(url.searchParams);
  const endpoint=url.pathname.slice(5);
  const db=ctx.db;
  if(endpoint==="meta")return {storage:"postgres",budget:ctx.budget};
  if(endpoint==="dashboard"||endpoint==="transactions")return report(db,p,endpoint==="transactions");
  if(endpoint==="rules"&&!options.method)return {items:rulesOf(db)};
  if(endpoint==="imports")return {items:rows(db,"SELECT * FROM import_batches ORDER BY id DESC LIMIT 20")};
  if(endpoint==="import"){
    const bill=await parseBill(options.body);
    return updateLedger(copy=>insertBill(copy,bill));
  }
  if(endpoint.startsWith("rules"))return updateLedger(copy=>editRules(copy,url,options));
  if(endpoint==="database/export")return new Response(db.export(),{headers:{"Content-Disposition":'attachment; filename="ledger-'+Date.now()+'.db"'}});
  if(endpoint==="database/import"){
    const data=new Uint8Array(await options.body.arrayBuffer());
    if(new TextDecoder().decode(data.slice(0,15))!=="SQLite format 3")throw Error("请选择账单分析工具导出的 SQLite 备份");
    const result=await updateLedger(copy=>{
      if(rows(copy,"PRAGMA quick_check")[0].quick_check!=="ok"||rows(copy,"SELECT name FROM sqlite_master WHERE type IN ('trigger','view')").length)throw Error("账本校验未通过");
      for(const table of ["transactions","category_rules","import_batches"]){
        if(!rows(copy,"SELECT name FROM sqlite_master WHERE type='table' AND name=?",[table]).length)throw Error("缺少账本数据表");
      }
      const cols=rows(copy,"PRAGMA table_info(transactions)").map(c=>c.name);
      if(![...definitions.fields,"fingerprint","import_batch_id"].every(k=>cols.includes(k)))throw Error("备份格式不匹配");
      report(copy,{});
      return {transactions:rows(copy,"SELECT count(*) n FROM transactions")[0].n,rules:rulesOf(copy).length,imports:rows(copy,"SELECT count(*) n FROM import_batches")[0].n};
    },data);
    return Response.json(result);
  }
  throw Error("未知的本地操作");
}
