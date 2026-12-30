// Room service and static game host. Run with node server.cjs (Node 18+).
const http=require("node:http");
const fs=require("node:fs");
const path=require("node:path");
const crypto=require("node:crypto");
const root=__dirname, rooms=new Map();
const port=Number(process.env.PORT)||8080;
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".png":"image/png",".jpg":"image/jpeg",".mp3":"audio/mpeg",".txt":"text/plain; charset=utf-8",".json":"application/json"};
const token=()=>crypto.randomUUID();
const emptyInput=()=>({move:0,guard:false,jump:false,strike:false,special:false});
function reply(res,status,data){
  res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store"});
  res.end(JSON.stringify(data));
}
function readBody(req){
  return new Promise((resolve,reject)=>{
    let data="";
    req.on("data",chunk=>{data+=chunk;if(data.length>150000){reject(new Error("Request too large"));req.destroy();}});
    req.on("end",()=>{try{resolve(JSON.parse(data||"{}"));}catch{reject(new Error("Invalid request"));}});
    req.on("error",reject);
  });
}
function player(){return {token:token(),fighter:0,ready:false,seen:Date.now()};}
function publicRoom(room,slot){
  return {code:room.code,slot,status:room.status,players:room.players.map(p=>p?{fighter:p.fighter,ready:p.ready}:null)};
}
function validFighter(n){return Number.isInteger(n)&&n>=0&&n<4;}
async function api(req,res,url){
  if(req.method!=="POST")return reply(res,405,{error:"Use POST."});
  let b;try{b=await readBody(req);}catch(e){return reply(res,400,{error:e.message});}
  if(url==="/api/create"){
    let code;do{code=crypto.randomBytes(3).toString("hex").toUpperCase();}while(rooms.has(code));
    const p=player();if(validFighter(b.fighter))p.fighter=b.fighter;
    const room={code,players:[p,null],status:"lobby",snapshot:null,input:emptyInput(),pending:emptyInput()};
    rooms.set(code,room);return reply(res,200,{...publicRoom(room,0),token:p.token});
  }
  const room=rooms.get(String(b.code||"").toUpperCase());
  if(!room)return reply(res,404,{error:"Room not found or closed."});
  if(url==="/api/join"){
    if(room.status!=="lobby"||room.players[1])return reply(res,409,{error:"This room is full or already playing."});
    const p=player();if(validFighter(b.fighter))p.fighter=b.fighter;
    room.players[1]=p;return reply(res,200,{...publicRoom(room,1),token:p.token});
  }
  const slot=room.players.findIndex(p=>p&&p.token===b.token);
  if(slot<0)return reply(res,403,{error:"Room session ended."});
  const p=room.players[slot];p.seen=Date.now();
  if(url==="/api/leave"){rooms.delete(room.code);return reply(res,200,{ok:true});}
  if(url!=="/api/sync")return reply(res,404,{error:"Unknown action."});
  if(room.status==="lobby"){
    if(validFighter(b.fighter)&&p.fighter!==b.fighter){p.fighter=b.fighter;p.ready=false;}
    if(typeof b.ready==="boolean")p.ready=b.ready;
    if(room.players[1]&&room.players.every(x=>x.ready))room.status="playing";
  } else if(slot===0&&b.snapshot&&Array.isArray(b.snapshot.players)&&b.snapshot.players.length===2){
    room.snapshot=b.snapshot;
  } else if(slot===1&&b.input){
    const v=b.input;
    room.input={move:v.move===-1?-1:v.move===1?1:0,guard:!!v.guard,jump:!!v.jump,strike:!!v.strike,special:!!v.special};
    for(const k of ["jump","strike","special"])room.pending[k] ||= room.input[k];
  }
  const result=publicRoom(room,slot);
  if(room.status==="playing"){
    if(slot===0){
      result.input=room.players[1]&&Date.now()-room.players[1].seen<3000?{...room.input}:emptyInput();
      for(const k of ["jump","strike","special"])result.input[k] ||= room.pending[k];
      room.pending=emptyInput();
    } else result.snapshot=room.snapshot;
  }
  reply(res,200,result);
}
const server=http.createServer(async(req,res)=>{
  let url;try{url=new URL(req.url,"http://localhost");}catch{return reply(res,400,{error:"Invalid URL"});}
  if(url.pathname.startsWith("/api/"))return api(req,res,url.pathname);
  if(req.method!=="GET"&&req.method!=="HEAD")return reply(res,405,{error:"Method not allowed."});
  let name;try{name=decodeURIComponent(url.pathname);}catch{return reply(res,400,{error:"Invalid path"});}
  if(name==="/")name="/index.html";
  const file=path.resolve(root,"."+name);
  if(!file.startsWith(root+path.sep)||!types[path.extname(file).toLowerCase()])return reply(res,404,{error:"File not found."});
  fs.stat(file,(err,stat)=>{
    if(err||!stat.isFile())return reply(res,404,{error:"File not found."});
    res.writeHead(200,{"Content-Type":types[path.extname(file).toLowerCase()],"Content-Length":stat.size});
    if(req.method==="HEAD")return res.end();
    fs.createReadStream(file).pipe(res);
  });
});
setInterval(()=>{
  const now=Date.now();
  for(const [code,r] of rooms)if(r.players.some(p=>p&&now-p.seen>120000))rooms.delete(code);
},30000).unref();
server.listen(port,"0.0.0.0",()=>console.log("Sansad Smash is running on http://localhost:"+port));
