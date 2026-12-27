const assert=require('assert')
const fs=require('fs')
const vm=require('vm')
const cp=require('child_process')

async function testWorker({signedIn=true,available=true}={}){
 let handler,request,reloaded=false
 const session={}
 const port={
  onMessage:{addListener(fn){this.fn=fn}},
  onDisconnect:{addListener(fn){this.fn=fn}},
  postMessage(msg){request=msg;queueMicrotask(()=>this.onMessage.fn({done:true,ok:true}))}
 }
 const chrome={
  runtime:{onMessage:{addListener(fn){handler=fn}},getManifest:()=>({version:'0.1.5'}),
   connectNative:()=>port,reload:()=>{reloaded=true}},
  storage:{session:{get:async()=>({}),set:async x=>Object.assign(session,x)},local:{get:async()=>({}),set:async()=>{}}}
 }
 const fetch=async url=>url.endsWith('version.json')
  ? {ok:true,json:async()=>({version:available?'0.1.6':'0.1.5',sha256:'a'.repeat(64)})}
  : {ok:true,headers:{get:()=>signedIn?'application/octet-stream':'text/html'},arrayBuffer:async()=>new Uint8Array([77,90,1]).buffer}
 vm.runInNewContext(fs.readFileSync(__dirname+'/worker.js','utf8'),{chrome,fetch,navigator:{userAgent:'test'},setTimeout,clearTimeout,Uint8Array,btoa:s=>Buffer.from(s,'binary').toString('base64')})
 await Promise.resolve()
 const result=await new Promise(resolve=>handler({action:'update'},null,resolve))
 if(signedIn&&available){
  assert(result.ok);assert(reloaded);assert.equal(request.install.sha256,'a'.repeat(64))
 } else {
  assert(!result.ok);assert(!reloaded);assert(!request);assert.equal(session.busy,false)
 }
}

function testInvalidInstaller(){
 const body=Buffer.from(JSON.stringify({install:{sha256:'a'.repeat(64),data:Buffer.alloc(2048).toString('base64')}}))
 const head=Buffer.alloc(4);head.writeUInt32LE(body.length)
 const reply=cp.execFileSync(process.execPath,[__dirname+'/host.cjs'],{input:Buffer.concat([head,body])})
 const message=JSON.parse(reply.subarray(4).toString())
 assert.equal(message.ok,false)
 assert.match(message.message,/failed verification/)
}
async function testInvalidFormats(){
 let handler
 const session={}
 const port={onMessage:{addListener(fn){this.fn=fn}},onDisconnect:{addListener(fn){this.fn=fn}},
  postMessage(){queueMicrotask(()=>{this.onMessage.fn(null);this.onMessage.fn({done:true,ok:true})})},disconnect(){}}
 const chrome={runtime:{onMessage:{addListener(fn){handler=fn}},connectNative:()=>port},
  storage:{session:{get:async()=>({}),set:async x=>Object.assign(session,x)},local:{get:async()=>({}),set:async()=>{}}}}
 vm.runInNewContext(fs.readFileSync(__dirname+'/worker.js','utf8'),{chrome,navigator:{userAgent:'test'},setTimeout,clearTimeout})
 await Promise.resolve()
 const response=await new Promise(resolve=>handler({action:'formats',id:'abcdefghijk'},null,resolve))
 assert.equal(response.ok,false)
 assert.match(response.error,/maximum quality/)
 assert.equal(session.busy,false)
}
;(async()=>{
 await testWorker()
 await testWorker({signedIn:false})
 await testWorker({available:false})
 testInvalidInstaller()
 await testInvalidFormats()
 console.log('Update success, sign-in, version and tampered package checks passed')
})().catch(e=>{console.error(e);process.exitCode=1})
