let busy=false
chrome.storage.session.get('busy').then(state=>{
 if(state.busy&&!busy)chrome.storage.session.set({busy:false,status:'Previous connection ended. Test the helper before retrying.'})
})
chrome.runtime.onMessage.addListener((request,sender,respond)=>{
 if(request.action==='formats'){
  if(busy){respond({ok:false,error:'Quality check is unavailable while another task is running.'});return}
  busy=true
  const started=new Date().toISOString()
  chrome.storage.session.set({busy:true,status:'Checking available qualities…',progress:null})
  let port,done=false
  const timer=setTimeout(()=>finish({ok:false,error:'Quality check timed out. Select a maximum quality instead.'}),30000)
  async function finish(result){
   if(done)return
   done=true
   clearTimeout(timer)
   if(port)port.disconnect()
   if(!result.ok){
    try{
     const {logs=[]}=await chrome.storage.local.get('logs')
     logs.unshift({started,ended:new Date().toISOString(),version:chrome.runtime.getManifest().version,action:'formats',result:'failed',details:{reason:result.error}})
     await chrome.storage.local.set({logs:logs.slice(0,20)})
    }catch{}
   }
   await chrome.storage.session.set({busy:false,status:result.ok?'Select a quality.':result.error})
   busy=false
   respond(result)
  }
  try{
   port=chrome.runtime.connectNative('dt.video')
   port.onMessage.addListener(msg=>{
    if(msg&&msg.done){
     const valid=msg.ok&&Array.isArray(msg.heights)&&msg.heights.some(n=>Number.isInteger(n)&&n>0&&n<=4320)
     finish(valid?{ok:true,heights:msg.heights.slice(0,100)}:{ok:false,error:msg.ok?'No video qualities were reported. Select a maximum quality instead.':msg.message||'Could not check qualities. Select a maximum quality instead.'})
    }
   })
   port.onDisconnect.addListener(()=>finish({ok:false,error:'Could not connect to the helper. Select a maximum quality or use Test helper.'}))
   port.postMessage({action:'formats',id:request.id})
  }catch{finish({ok:false,error:'Could not connect to the helper. Select a maximum quality or use Test helper.'})}
  return true
 }
 if(request.action==='update'){
  if(busy){respond({ok:false,error:'Finish the current download before updating.'});return}
  busy=true
  chrome.storage.session.set({busy:true,status:'Downloading update…'})
  ;(async()=>{
   try{
    const base='https://dennis-tech.com/software/videodownloader/'
    const info=await fetch(base+'version.json',{cache:'no-store'})
    if(!info.ok)throw Error('Unable to check the latest version.')
    const metadata=await info.json()
    if(!/^\d+\.\d+\.\d+$/.test(metadata.version)||!/^[a-f0-9]{64}$/.test(metadata.sha256||''))throw Error('Update metadata is unavailable.')
    const old=chrome.runtime.getManifest().version.split('.').map(Number)
    const next=metadata.version.split('.').map(Number)
    if(!next.some((v,i)=>v!==old[i] && next.slice(0,i).every((n,j)=>n===old[j]) && v>old[i]))throw Error('No newer update is available.')
    const response=await fetch(base+'download.php',{cache:'no-store',redirect:'follow'})
    if(!response.ok||!response.headers.get('content-type')?.includes('application/octet-stream'))throw Error('Update download unavailable. Download the installer from the website.')
    const bytes=new Uint8Array(await response.arrayBuffer())
    if(bytes.length>4000000)throw Error('Update package is too large.')
    let binary=''
    for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192))
    const port=chrome.runtime.connectNative('dt.video')
    let done=false
    port.onMessage.addListener(async msg=>{
     if(!msg.done)return
     done=true
     if(msg.ok){respond({ok:true});chrome.runtime.reload()}
     else {busy=false;await chrome.storage.session.set({busy:false,status:msg.message});respond({ok:false,error:msg.message})}
    })
    port.onDisconnect.addListener(async()=>{
     if(done)return
     done=true
     const error='Update helper unavailable. Install or repair it to use automatic updates.'
     busy=false
     await chrome.storage.session.set({busy:false,status:error})
     respond({ok:false,error,helperUnavailable:true})
    })
    port.postMessage({install:{sha256:metadata.sha256,data:btoa(binary)}})
   }catch(e){busy=false;await chrome.storage.session.set({busy:false,status:e.message});respond({ok:false,error:e.message})}
  })()
  return true
 }
 if(busy)return
 busy=true
 const log={
  started:new Date().toISOString(),version:chrome.runtime.getManifest().version,
  extensionId:chrome.runtime.id,host:'dt.video',browser:navigator.userAgent,
  action:request.test?'test':'download',height:request.q,fragments:request.n
 }
 const session=chrome.storage.session
 session.set({busy:true,status:request.test?'Testing helper…':'Preparing download…',progress:null})
 let port,finished=false
 async function finish(status,result,details){
  if(finished)return
  finished=true
  clearTimeout(timer)
  if(port)port.disconnect()
  try{
   const {logs=[]}=await chrome.storage.local.get('logs')
   logs.unshift({...log,ended:new Date().toISOString(),result,details})
   await chrome.storage.local.set({logs:logs.slice(0,20)})
  }finally{
   busy=false
   await session.set({busy:false,status,progress:null})
  }
 }
 function failed(reason){
  const message=/not found|forbidden|failed to start/i.test(reason)
   ?'Chrome cannot open the Windows helper. Run the DT Video Downloader installer, reload the extension, then click Update Helper Test.'
   :'The Windows helper stopped. Click Update Helper Test or download the log.'
  finish(message,'connection failed',{reason:reason.replace(/[A-Za-z]:\\.*/g,'[path]').slice(0,300)})
 }
 const timer=setTimeout(()=>failed('No helper response within 60 seconds'),60000)
 try{
  port=chrome.runtime.connectNative('dt.video')
  port.onMessage.addListener(({message,done,ok,report,progress})=>{
   clearTimeout(timer)
   if(done)finish(message,ok?'success':'failed',report)
   else session.set({busy:true,status:message,progress:progress||null})
  })
  port.onDisconnect.addListener(()=>failed(chrome.runtime.lastError?.message||'Host disconnected'))
  port.postMessage(request)
 }catch(e){failed(e.message)}
})
