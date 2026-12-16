const http=require("node:http"),fs=require("node:fs"),path=require("node:path");
const url="http://localhost:5174/";
const root=path.join(__dirname,"static");
const types={html:"text/html; charset=utf-8",js:"text/javascript; charset=utf-8",css:"text/css; charset=utf-8",wasm:"application/wasm",svg:"image/svg+xml"};
function open(){
 console.log("纯前端账本  "+url+"  保持此窗口打开，按 Ctrl+C 停止。");
 if(process.argv.includes("--open")) require("node:child_process").spawn("explorer.exe",[url],{windowsHide:true,stdio:"ignore"}).unref();
}
const server=http.createServer((req,res)=>{
 const name=req.url.split("?")[0].replace(/^\//,"")||"index.html";
 const type=types[name.split(".").pop()];
 if(!["localhost:5174","127.0.0.1:5174"].includes(req.headers.host)||!["GET","HEAD"].includes(req.method)||!type||!/^(vendor\/)?[\w.-]+\.(html|js|css|wasm|svg)$/.test(name))return res.writeHead(404).end();
 fs.readFile(path.join(root,name),(err,data)=>{
  if(err)return res.writeHead(404).end();
  res.writeHead(200,{"Content-Type":type,"Cache-Control":"no-store","X-Bill-Preview":"2",
    "Content-Security-Policy":"default-src 'self'; connect-src 'self' https://*.neon.tech; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; form-action 'none'; base-uri 'none'"});res.end(data);
 });
});
server.on("error",err=>{
 if(err.code!=="EADDRINUSE")throw err;
 http.get(url,r=>{r.resume();if(r.headers["x-bill-preview"]==="2")open();else throw Error("5174 端口被其他程序占用");}).on("error",()=>console.error("5174 端口不可用"));
});
server.listen(5174,"127.0.0.1",open);
