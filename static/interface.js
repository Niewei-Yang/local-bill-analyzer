let stacked=false;
const paths={
 book:"M5 19V5a2 2 0 0 1 2-2h12v18H7a2 2 0 0 1 0-4h12M9 3v9l2-2 2 2V3",
 down:"m6 9 6 6 6-6",left:"m15 6-6 6 6 6",right:"m9 6 6 6-6 6",diagonal:"M6 18 18 6M6 6h12v12",
 wallet:"M20 8H5a2 2 0 0 1 0-4h13v4M3 6v12a2 2 0 0 0 2 2h15V8M20 12h-5v4h5",
 income:"M4 16v4h16v-4M12 3v12m-5-5 5 5 5-5",
 expense:"M4 16v4h16v-4M12 15V3M7 8l5-5 5 5",average:"M5 19v-6m7 6V4m7 15V9",
 info:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.4",
 calendar:"M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M7 3v4m10-4v4M3 10h18",
 filter:"M3 7h5m4 0h9M3 17h10m4 0h4M8 5h4v4H8zM13 15h4v4h-4z",
 upload:"M4 15v5h16v-5M12 15V3m-5 5 5-5 5 5",
 bars:"M3 20h18M5 16v-6h2v6zm6 0V4h2v12zm6 0V8h2v8z",line:"M3 18 9 9l5 4 7-9",
 food:"M4 3v6q0 3 4 3t4-3V3M8 3v18M19 21V3q-4 5-3 11h3",shop:"M5 8h14l1 13H4zM9 10V6a3 3 0 0 1 6 0v4"
};
function symbol(name){
 const svg=svgNode("svg",{viewBox:"0 0 24 24",class:"symbol","aria-hidden":"true"});
 svg.append(svgNode("path",{d:paths[name]}));return svg;
}
function setupInterface(){
 document.querySelectorAll("[data-icon]").forEach(i=>i.replaceWith(symbol(i.dataset.icon)));
 const wave=svgNode("svg",{viewBox:"0 0 300 120",preserveAspectRatio:"none",class:"wave","aria-hidden":"true"});
 for(let i=0;i<23;i++)wave.append(svgNode("path",{d:`M 45 ${125+i*2} C 220 ${115-i*4} 195 ${71+i*4} 315 ${-20+i*4}`}));
 $(".metric").append(wave);
 const pages={home:"收支总览",analysis:"消费分析",manage:"账本管理",records:"交易明细"};
 function route(){
   const page=Object.hasOwn(pages,location.hash.slice(1))?location.hash.slice(1):"home";
   document.querySelectorAll("[data-view]").forEach(el=>el.hidden=el.id!==page);
   document.querySelectorAll(".tabs a").forEach(el=>el.setAttribute("aria-current",el.hash==="#"+page?"page":"false"));
   setText("h1",pages[page]);$("#filters").hidden=page==="manage";$("#about").hidden=page!=="home";
   $("#scope").style.display=page==="manage"||page==="home"?"none":"";
   if(page==="home"&&state.trendData)renderTrend(state.trendData);
   requestAnimationFrame(()=>{window.scrollTo(0,0);fitAmounts();});
 }
 window.addEventListener("hashchange",route);route();
 window.addEventListener("resize",fitAmounts);
 $("#resetScope").onclick=closeTrendDetail;
 $("#about").onclick=()=>$("#formula").showModal();
 $("#platformFilter").onchange=loadDashboard;
 $("#emptyImport").onclick=()=>$("#fileInput").click();
 $("#units").onclick=e=>{if(e.target.dataset.unit){$("#granularity").value=e.target.dataset.unit;loadDashboard();}};
 $("#styleToggle").onclick=()=>{stacked=!stacked;if(state.trendData)renderTrend(state.trendData);};
 document.addEventListener("click",e=>document.querySelectorAll("#dates,#book").forEach(el=>{if(!el.contains(e.target))el.open=false;}));
 document.addEventListener("keydown",e=>{if(e.key==="Escape")$("#dates").open=$("#book").open=false;});
}
function updateChartControls(unit,count,periods){
 $("#tip").hidden=true;
 document.querySelectorAll("[data-unit]").forEach(el=>el.setAttribute("aria-pressed",String(el.dataset.unit===unit)));
 const toggle=$("#styleToggle");
 toggle.replaceChildren(symbol(stacked?"line":"bars"));
 toggle.title=stacked?"切换净支出曲线":"切换分类柱状图";toggle.setAttribute("aria-label",toggle.title);
 $("#monthlyLegend").hidden=!stacked;
 $("#trendPrev").parentElement.hidden=count<2;
 setText("#trendPageInfo",(count-state.trendPage)+" / "+count);
 setText("#trendTitle","净支出");
}
function areaChart(svg,periods,start,data){
 const w=svg.parentElement.clientWidth||640,h=258,left=w<420?37:51,right=w-21,base=h-36;
 svg.setAttribute("viewBox",`0 0 ${w} ${h}`);svg.setAttribute("aria-label","净支出趋势");
 const totals=periods.map(p=>p.total),min=Math.min(0,...totals),max=Math.max(0,...totals);
 const {step}=adaptiveAxis(max-min,5),lo=Math.floor(min/step)*step,hi=Math.max(lo+step,Math.ceil(max/step)*step);
 const y=v=>base-(base-16)*(v-lo)/(hi-lo),band=(right-left)/Math.max(1,periods.length-1);
 const grad=svgNode("linearGradient",{id:"wash",x1:0,y1:0,x2:0,y2:1});
 for(const [offset,opacity] of [[0,.24],[1,.012]])grad.append(svgNode("stop",{offset,"stop-color":"var(--accent)","stop-opacity":opacity}));
 svg.append(grad);
 for(let v=lo;v<=hi+step/100;v+=step){
   svg.append(svgNode("line",{x1:left,y1:y(v),x2:right,y2:y(v),class:"chart-grid"}),
     svgNode("text",{x:left-9,y:y(v)+4,"text-anchor":"end",class:"chart-muted"},Number(v.toFixed(2)).toLocaleString("zh-CN",{notation:Math.abs(v)>=10000?"compact":"standard"})));
 }
 const points=periods.map((p,i)=>({x:periods.length===1?(left+right)/2:left+i*band,y:y(p.total)}));
 let d="M"+points[0].x+","+points[0].y;
 points.slice(1).forEach(({x,y},i)=>{
   const prev=points[i],bend=band*.4;
   d+=` C${prev.x+bend} ${prev.y},${x-bend} ${y},${x} ${y}`;
 });
 svg.append(svgNode("path",{d:d+" L"+points.at(-1).x+" "+y(0)+" L"+points[0].x+" "+y(0)+" Z",fill:"url(#wash)"}),
   svgNode("path",{d,fill:"none",stroke:"var(--accent)","stroke-width":3}));
 points.forEach(({x,y:cy},i)=>{
   const p=periods[i],id=p.period||p.month,unit=data.granularity;
   const text=selectedPeriodTitle(id,unit)+" · "+money.format(p.total);
   const group=svgNode("g",{tabindex:0,role:"button","data-period":id,"aria-label":text,class:"trend-period dot"+(state.selectedPeriodId===unit+":"+id?" selected":"")});
   const label=unit==="month"?(band>63?id.slice(2).replace("-","/"):Number(id.slice(5))+"月"):id.slice(5).replace("-","/");
   if(band>39||i%2===0||periods.length===1)group.append(svgNode("text",{x,y:h-8,"text-anchor":"middle",class:"chart-muted"},label));
   group.append(svgNode("line",{x1:x,x2:x,y1:cy,y2:base,class:"guide"}),svgNode("circle",{cx:x,cy,r:5}),
     svgNode("rect",{x:x-band/2,y:0,width:band,height:h,fill:"transparent"}));
   const tip=$("#tip");
   function show(){
     tip.textContent=text;tip.hidden=false;
     tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,x-tip.offsetWidth/2))+"px";
     tip.style.top=cy-46+"px";
   }
   group.onmouseenter=group.onfocus=show;group.onmouseleave=group.onblur=()=>tip.hidden=true;
   group.onclick=()=>{tip.hidden=true;openTrendDetail({...p,period:id},start+i,data,group);};
   group.onkeydown=e=>{if(["Enter"," "].includes(e.key)){e.preventDefault();group.onclick();}};
   svg.append(group);
 });
}
function distribution(items){
 const host=$("#distribution");host.replaceChildren();
 const positive=items.filter(x=>x.amount>0),sum=positive.reduce((n,r)=>n+r.amount,0);
 if(!sum){host.append(make("p","暂无正支出","muted"));return;}
 const parts=positive.slice(0,5);
 if(positive.length>5)parts.push({category:"其余分类",amount:positive.slice(5).reduce((s,x)=>s+x.amount,0)});
 const ring=make("div",undefined,"ring"),list=make("div",undefined,"parts");
 const svg=svgNode("svg",{viewBox:"0 0 160 160","aria-hidden":"true"});
 const figure=make("strong"),caption=make("span");
 ring.append(svg,figure,caption);
 let offset=0;
 parts.forEach((p,i)=>{
   const pct=p.amount/sum*100,color=palette[i],gap=parts.length===1?0:Math.min(.65,pct*.2);
   const arc=svgNode("circle",{cx:80,cy:80,r:66,fill:"none",pathLength:100,stroke:color,"stroke-width":21,"stroke-dasharray":(pct-gap)+" "+(100-pct+gap),"stroke-dashoffset":-offset,transform:"rotate(-90 80 80)"});
   offset+=pct;svg.append(arc);
   const row=make("div",undefined,"part"),dot=make("i");
   dot.style.background=color;
   row.append(dot,make("span",p.category),make("b",money.format(p.amount)));
   const show=()=>{caption.textContent=p.category;figure.textContent=pct.toFixed(1)+"%";};
   if(!i)show();
   row.tabIndex=0;row.onfocus=row.onmouseenter=arc.onmouseenter=show;
   row.title=pct.toFixed(1)+"%";list.append(row);
 });
 host.append(ring,list);
}
function latestRows(items){
 const host=$("#latest");host.replaceChildren();
 if(!items.length)host.append(make("p","暂无交易","muted"));
 for(const x of items.slice(0,5)){
   const row=make("div",undefined,"entry"),badge=make("div",undefined,"badge");
   const income=x.direction==="income"||x.is_refund;
   const kind=income?"income":x.category==="餐饮"?"food":x.category==="购物"?"shop":"wallet";
   badge.append(symbol(kind));badge.classList.add(kind);
   const merchant=make("b",x.counterparty&&x.counterparty!=="/"?x.counterparty:x.description||x.category);
   merchant.title=merchant.textContent;
   row.append(badge,merchant,make("span",x.category,"tag"),make("span",x.platform,"source"),
      make("time",x.transaction_time.slice(5,16)),make("strong",signedAmount(x),income?"credit":""));
   host.append(row);
 }
}

// Keep equal horizontal intervals even when a week has no recorded spending.
function calendarSeries(periods,unit){
 if(periods.length<2)return periods;
 const map=new Map(periods.map(p=>[p.period||p.month,p]));
 let current=periods[0].period||periods[0].month;
 const end=periods.at(-1).period||periods.at(-1).month,result=[];
 while(current<=end&&result.length<40000){
   result.push(map.get(current)||{period:current,total:0,categories:{},school_income:0});
   current=unit==="month"?addDays(current+"-01",32).slice(0,7):addDays(current,unit==="week"?7:1);
 }
 return current<=end?periods:result;
}
function fitAmounts(){
 if($("#home").hidden)return;
 for(const label of document.querySelectorAll(".metric strong")){
   label.style.fontSize="";
   let size=parseFloat(getComputedStyle(label).fontSize);
   while(label.scrollWidth>label.clientWidth&&size>12)label.style.fontSize=(--size)+"px";
 }
}
