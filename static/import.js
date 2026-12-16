function classify(x,rules){
  const raw=x.category_raw,m=x.counterparty.toLowerCase(),desc=x.description.toLowerCase(),text=m+" "+desc;
  for(const r of rules){
    const val=r.field==="all"?[m,desc,x.payment_method,raw,x.status].join(" "):x[r.field];
    if(r.enabled&&r.pattern&&String(val).toLowerCase().includes(r.pattern.trim().toLowerCase()))return r.category;
  }
  const match=groups=>groups.find(([,words])=>words.some(w=>text.includes(w)))?.[0];
  const {wx,ali,mapping,fallback}=definitions;
  if(x.platform==="校内收入")return [["奖学金","奖学金"],["助学金","助学金"],["助研","助研津贴"],["劳务","劳务收入"],["资助","学生资助"]].find(([k])=>raw.includes(k))?.[1]||"其他收入";
  if(x.platform==="微信"){
    const cat=match(wx.slice(0,-1));
    if(cat)return cat;
    if(["转账","扫二维码付款","微信红包（单发）","群收款","微信红包-退款"].includes(raw))return "人情/转账";
    if(match(wx.slice(-1)))return "文化娱乐";
  }else{
    const cat=match(ali.slice(0,raw==="退款"?6:3));
    if(cat)return cat;
    if(Object.hasOwn(mapping,raw))return mapping[raw];
  }
  if(raw.startsWith("微信红包")||["转账-退款","二维码收款"].includes(raw))return "人情/转账";
  if(["零钱提现","零钱充值"].includes(raw))return "资金调拨";
  if(desc.includes("还款"))return "账单还款";
  if(raw==="保险")return "保险";
  if(raw==="爱车养车")return "交通出行";
  if(/湖北笑联科技|小麦动力/.test(m))return "校园生活";
  return match(fallback)||"其他";
}
async function digest(data){
  const bytes=typeof data==="string"?new TextEncoder().encode(data):data;
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))].map(x=>x.toString(16).padStart(2,"0")).join("");
}
function dateText(v){
  if(typeof v==="number"){
    const d=XLSX.SSF.parse_date_code(v);
    if(d)v=[d.y,d.m,d.d].join("-")+" "+[d.H,d.M,d.S].join(":");
  }
  const a=String(v).match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?: (\d{1,2}):(\d{1,2}):(\d{1,2}))?$/);
  if(!a)return "";
  const [y,m,d,h,i,s]=a.slice(1).map(x=>String(x||0).padStart(2,"0"));
  const date=y+"-"+m+"-"+d+" "+h+":"+i+":"+s;
  const parsed=new Date(date.replace(" ","T")+"Z");
  return !isNaN(parsed)&&parsed.toISOString().slice(0,19).replace("T"," ")===date?date:"";
}
async function parseBill(file){
  const bytes=await file.arrayBuffer(),csv=/\.csv$/i.test(file.name),school=/\.xls$/i.test(file.name);
  let grid;
  if(csv){
    let text;
    try{text=new TextDecoder("utf-8",{fatal:true}).decode(bytes);}
    catch{text=new TextDecoder("gb18030",{fatal:true}).decode(bytes);}
    const parsed=Papa.parse(text.replace(/\r\n?/g,"\n"),{newline:"\n",delimiter:",",skipEmptyLines:true});
    if(parsed.errors.length)throw Error("CSV 内容不完整，请检查引号和换行");
    grid=parsed.data;
  }else{
    const book=XLSX.read(bytes,{type:"array",sheets:0});
    grid=XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{header:1,defval:"",raw:true});
  }
  const platform=school?"校内收入":csv?"支付宝":"微信";
  const required=school?["流水号","发放项目","实发金额"]:["交易时间","收/支",csv?"金额":"金额(元)"];
  const clean=v=>String(v??"").replace(/\t/g," ").trim().replace(/^nan$/i,"");
  const head=grid.findIndex(row=>required.every(k=>row.map(clean).includes(k)));
  if(head<0)throw Error("无法识别"+platform+"账单表头");
  const payer=school&&grid.flat().map(clean).find(x=>x.startsWith("打印单位"))?.replace(/^打印单位[:： ]*/,"");
  const records=[];
  for(let j=head+1;j<grid.length;j++){
    const row=grid[j],field=k=>row[grid[head].map(clean).indexOf(k)],get=k=>clean(field(k));
    if(!get(school?"流水号":"交易时间"))continue;
    const voucher=school&&dateText(field("凭证日期"));
    const transaction_time=school?voucher||dateText(field("录入日期"))||dateText(get("年")+"-"+get("月")+"-01"):dateText(field("交易时间"));
    const value=get(school?"实发金额":csv?"金额":"金额(元)").replace(/[,￥¥]/g,"");
    const amount_cents=Math.round(Number(value)*100);
    if(!transaction_time||!value||!Number.isSafeInteger(amount_cents)||amount_cents<0)throw Error("第 "+(j+1)+" 行时间或金额无效，未导入此文件");
    const category_raw=get(school?"发放项目":csv?"交易分类":"交易类型");
    const direction=school?"income":get("收/支")==="支出"?"expense":get("收/支")==="收入"?"income":"neutral";
    const status=school?voucher?"已制证":"已录入":get(csv?"交易状态":"当前状态");
    const x={platform,transaction_time,direction,amount_cents,category_raw,status,
      is_refund:Number(!school&&direction!=="expense"&&(status.includes("退款")||(csv?category_raw==="退款":category_raw.includes("退款")))),
      counterparty:school?payer||"北京航空航天大学":get("交易对方"),
      description:school?get("摘要")||category_raw:get(csv?"商品说明":"商品"),
      payment_method:get(school?"银行账号":csv?"收/付款方式":"支付方式"),
      source_order_id:get(school?"流水号":csv?"交易订单号":"交易单号"),
      merchant_order_id:get(school?"凭证内码":csv?"商家订单号":"商户单号"),
      note:school?[get("部门名称"),get("项目名称")].filter(Boolean).join("；"):get("备注")};
    records.push(x);
  }
  await Promise.all(records.map(async x=>{
    x.fingerprint=await digest((x.source_order_id?[platform,"order",x.source_order_id]:
      [platform,x.transaction_time,x.direction,x.amount_cents,x.counterparty,x.description,x.payment_method]).join("|"));
  }));
  return {platform,records,filename:file.name,hash:await digest(bytes)};
}
