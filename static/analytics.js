function report(db, p, detail) {
  const conditions=[], args=[];
  for(const [key,expr] of Object.entries({start:"date(transaction_time)>=?",end:"date(transaction_time)<=?",platform:"platform=?",category:"category=?",direction:"direction=?"})){
    if(p[key] && (detail || key!=="direction")){conditions.push(expr);args.push(p[key]);}
  }
  if(p.exclude_large_expenses==="true") conditions.push("NOT(direction='expense' AND amount_cents>=100000)");
  const source="(SELECT * FROM transactions"+(conditions.length?" WHERE "+conditions.join(" AND "):"")+")";
  const query=sql=>rows(db,sql.replace("FROM transactions","FROM "+source),args);
  if(detail){
    const page=Math.max(1,parseInt(p.page)||1),size=Math.min(200,Math.max(1,parseInt(p.size)||50));
    const signed = "CASE WHEN direction='expense' AND is_refund=0 THEN -amount_cents ELSE amount_cents END";
    const order = new Map([
      ["time_asc", "transaction_time ASC, id ASC"],
      ["time_desc", "transaction_time DESC, id DESC"],
      ["gross_desc", "amount_cents DESC, transaction_time DESC, id DESC"],
      ["amount_asc", signed + " ASC, transaction_time DESC, id DESC"],
      ["amount_desc", signed + " DESC, transaction_time DESC, id DESC"]
    ]).get(p.sort) || "transaction_time DESC, id DESC";
    return {page,size,total:query("SELECT count(*) n FROM transactions")[0].n,
      items:query(`SELECT *, amount_cents/100.0 amount FROM transactions ORDER BY ${order} LIMIT ${size} OFFSET ${(page-1)*size}`)};
  }
  const Q=definitions.queries, get=k=>query(Q[k]);
  const s=get("summary")[0],start=p.start||s.start_date,end=p.end||s.end_date;
  const days=start&&end?(Date.parse(end)-Date.parse(start))/86400000+1:0;
  const receipts=s.transfer_income+s.group_income+s.qr_income,net=s.gross_expense-s.refunds-receipts;
  const exp=get("expenses").map(x=>x.amount_cents),n=exp.length;
  const median=n?(exp[(n-1)>>1]+exp[n>>1])/2:0;
  const amount=({amount,...other})=>({...other,amount:amount/100});
  const categories=get("categories").map(x=>({...amount(x),share:net?Number((x.amount/net).toFixed(4)):0}));
  const names=categories.slice(0,7).map(x=>x.category);
  if(categories.length>7&&!names.includes("其他"))names.push("其他");
  function series(data,key){
    const periods=new Map();
    for(const {period_key:id,category,amount} of data){
      if(!periods.has(id)) periods.set(id,{[key]:id,total:0,categories:Object.create(null)});
      const item=periods.get(id),name=names.includes(category)?category:"其他";
      item.total+=amount;
      item.categories[name]=(item.categories[name]||0)+amount;
    }
    return Array.from(periods.values(),item=>{
      item.total/=100;
      for(const k in item.categories)item.categories[k]/=100;
      return item;
    });
  }
  const granularity=p.granularity||"month",monthly=get("monthly");
  const trend=granularity==="month"?monthly:granularity==="week"?query(definitions.week):get("trend");
  const heatmap=[..."一二三四五六日"].flatMap(d=>["凌晨","上午","午间","下午","晚间"].map(period=>({weekday:"周"+d,period,amount:0})));
  for(const {weekday,hour,amount} of get("heat"))heatmap[(weekday+6)%7*5+[6,12,14,18,24].findIndex(h=>hour<h)].amount+=amount;
  const summary={row_count:s.rows_count,active_days:s.active_days,expense_count:s.expense_count||0,refund_count:s.refund_count||0,
    net_spend:net/100,wechat_income:receipts/100,cash_gap:(s.income-net)/100,daily_average:days?Number((net/days/100).toFixed(2)):0,median_expense:Number((median/100).toFixed(2))};
  for(const k of ["gross_expense","refunds","transfer_income","qr_income","group_income","income"])summary[k]=s[k]/100;
  return {period:{start,end,days},summary,granularity,categories,platforms:get("platforms").map(amount),
    trend_categories:names,monthly_categories:names,trend:series(trend,"period"),monthly:series(monthly,"month"),
    school_income_daily:get("school").map(amount),heatmap:heatmap.map(amount),merchants:get("merchants").map(amount),
    top_days:get("days").map(x=>({date:x.day,amount:x.amount/100})),recent:get("recent").map(x=>({...x,amount:x.amount_cents/100}))};
}
