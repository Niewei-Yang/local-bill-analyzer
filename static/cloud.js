"use strict";
// Public endpoints. Neon Auth and database permissions enforce access.
const cloudEndpoints = ["https://ep-autumn-fire-b3tifaq7.neonauth.c-4.ap-southeast-1.aws.neon.tech/neondb/auth","https://ep-autumn-fire-b3tifaq7.apirest.c-4.ap-southeast-1.aws.neon.tech/neondb/rest/v1"];
async function ledgerIdentity(username){
  const bytes=new TextEncoder().encode("bill-account-v1:"+username);
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  return "ledger-"+Array.from(digest.slice(0,16),b=>b.toString(16).padStart(2,"0")).join("")+"@example.invalid";
}
const client=connectNeon(...cloudEndpoints);
const bookTable = () => client.schema("ledger_api").from("books");
const tables = ["import_batches", "category_rules", "transactions"];

// Bootstrap from a consistent snapshot. Further saves are compressed SQLite images.
async function decodeBook(SQL, payload) {
  if (payload?.gzip) {
    const bytes = Uint8Array.from(atob(payload.gzip), c => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new SQL.Database(new Uint8Array(await new Response(stream).arrayBuffer()));
  }
  const db = new SQL.Database();
  db.run(definitions.schema);
  db.run("BEGIN");
  try {
    for (const table of tables) {
      if (!Array.isArray(payload?.[table])) throw Error("云端账本结构不完整");
      const columns = rows(db, "PRAGMA table_info("+table+")").map(c=>c.name);
      const statement = db.prepare("INSERT INTO "+table+"("+columns.join(",")+") VALUES ("+columns.map(()=>"?").join(",")+")");
      try {
        for (const item of payload[table]) statement.run(columns.map(k=>item[k]));
      } finally { statement.free(); }
    }
    db.run("COMMIT");
    return db;
  } catch (e) { db.close(); throw e; }
}
async function encodeBook(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"));
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary="";
  for(let i=0;i<compressed.length;i+=16384) binary+=String.fromCharCode(...compressed.subarray(i,i+16384));
  return {gzip:btoa(binary)};
}
async function openCloud(SQL) {
  const {data,error}=await bookTable().select("owner_id,revision,budget_cents,payload").limit(1);
  if(error) throw Error("云端读取失败："+error.message);
  if(!data?.length) throw Error("此账号尚未关联账本。请在 Neon 中确认账号权限。");
  const record=data[0];
  const db=await decodeBook(SQL,record.payload);
  return {SQL,db,owner:record.owner_id,version:record.revision,budget:record.budget_cents/100};
}
async function saveCloud(ctx, changes) {
  const revision=crypto.randomUUID();
  const {data,error}=await bookTable().update({...changes,revision})
    .eq("owner_id",ctx.owner).eq("revision",ctx.version).select("revision");
  if(error) throw Error("云端保存失败："+error.message);
  if(data?.[0]?.revision!==revision) throw Error("账本已在其他窗口更新，请刷新后重试。本次修改未覆盖云端数据。");
  ctx.version=revision;
}
async function downloadPrevious(ctx){
  const {data,error}=await bookTable().select("previous").eq("owner_id",ctx.owner);
  if(error||!data?.[0]?.previous)throw Error("暂无恢复前的备份");
  const db=await decodeBook(ctx.SQL,data[0].previous);
  try{return db.export();}finally{db.close();}
}
async function cloudLogin(){
  const dialog=$("#signIn"),form=$("#loginForm"),submit=form.querySelector("button");
  dialog.addEventListener("cancel", e=>e.preventDefault());
  dialog.showModal();
  return new Promise(resolve=>{
    form.onsubmit=async event=>{
      event.preventDefault();
      submit.disabled=true;
      submit.textContent="正在打开…";
      setText("#loginError","");
      try{
        const {error}=await client.auth.signIn.email({
          email:await ledgerIdentity(form.elements.username.value),password:form.elements.password.value,rememberMe:false
        });
        if(error)throw Error(error.status===429?"尝试次数过多，请稍后再试":"验证失败，请检查用户名和密码。");
        const ctx=await openCloud(await engine);
        dialog.close();
        document.body.classList.remove("locked");
        resolve(ctx);
      }catch(e){
        setText("#loginError",e instanceof TypeError?"暂时无法连接账本，请检查网络。":e.message);
      }finally{
        form.reset();
        submit.textContent="打开账本";
        submit.disabled=false;
        if(dialog.open)form.elements.username.focus();
      }
    };
  });
}

async function signOutLedger(){
  document.body.classList.add("locked");
  try{await client.auth.signOut();}finally{location.replace("/");}
}

function setupPassword(){
  const dialog=$("#passwordDialog"),form=$("#passwordForm");
  $("#changePass").onclick=()=>{
    $("#book").open=false;
    setText("#passwordError","");
    dialog.showModal();
  };
  $("#cancelPass").onclick=()=>dialog.close();
  dialog.onclose=()=>form.reset();
  form.onsubmit=async event=>{
    event.preventDefault();
    const fields=form.elements;
    if(fields.next.value!==fields.repeat.value)return setText("#passwordError","两次输入的新密码不一致。");
    if(fields.next.value===fields.current.value)return setText("#passwordError","请设置不同的新密码。");
    const submit=form.querySelector("[type=submit]");
    submit.disabled=true;
    try{
      const {error}=await client.auth.changePassword({
        currentPassword:fields.current.value,newPassword:fields.next.value,revokeOtherSessions:true
      });
      if(error)return setText("#passwordError","未修改，请检查当前密码和新密码。");
      dialog.close();
      await signOutLedger();
    }catch{setText("#passwordError","连接中断，请重新登录确认。");}
    finally{submit.disabled=false;}
  };
  $("#logout").onclick=signOutLedger;
  window.addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
}
