const assert=require('assert')
const fs=require('fs')
const vm=require('vm')
const {PassThrough}=require('stream')
const {EventEmitter}=require('events')
const path=require('path')

function simulate(request,kind){
 return new Promise((resolve,reject)=>{
  const input=new PassThrough(),messages=[],calls=[]
  const fakeFs={...fs,readdirSync:()=>['fixture'],existsSync:()=>true,mkdirSync(){},accessSync(){}}
  const fakeChild={
   execFileSync(exe){
    if(exe.endsWith('reg.exe'))throw Error('fixture')
    return 'fixture version\n'
   },
   spawn(exe,args){
    calls.push(args)
    const child=new EventEmitter()
    child.stdout=new PassThrough()
    child.stderr=new PassThrough()
    child.kill=()=>{}
    setImmediate(()=>{
     if(kind==='formats')child.stdout.write(JSON.stringify([
      {vcodec:'h264',height:1080},{vcodec:'vp9',height:720},{vcodec:'h264',height:720},
      {vcodec:'none',height:999},{vcodec:'h264',height:480,has_drm:true}
     ])+'\n')
     else if(kind==='empty')child.stdout.write('[]\n')
     else if(kind==='malformed')child.stdout.write('{invalid')
     else if(kind==='failure')child.stderr.write('ERROR: Video unavailable\n')
     else {
      child.stdout.write('VDPROGRESS:'+JSON.stringify({status:'downloading',downloaded_bytes:50,total_bytes:100,speed:null,eta:null})+'\n')
      child.stdout.write('VDPROGRESS:'+JSON.stringify({status:'downloading',downloaded_bytes:80,total_bytes_estimate:100,speed:1024,eta:20})+'\n')
      child.stdout.write('VDPROGRESS:'+JSON.stringify({status:'finished'})+'\n')
      child.stdout.write('FILE=C:\\fixture.mp4\n')
     }
     child.stdout.end();child.stderr.end()
     setImmediate(()=>child.emit('close',kind==='failure'?1:0,null))
    })
    return child
   }
  }
  const fakeProcess={argv:[],env:{LOCALAPPDATA:'C:\\fixture',USERPROFILE:'C:\\user',SystemRoot:'C:\\Windows',PATH:''},version:'test',arch:'x64',stdin:input,stdout:{write(bytes){
   const msg=JSON.parse(bytes.subarray(4).toString())
   messages.push(msg)
   if(msg.done)resolve({messages,calls})
  }}}
  try{
   vm.runInNewContext(fs.readFileSync(__dirname+'/host.cjs','utf8'),{
    process:fakeProcess,Buffer,Number,JSON,setTimeout,clearTimeout,
    require:name=>name==='fs'?fakeFs:name==='child_process'?fakeChild:require(name)
   })
   const body=Buffer.from(JSON.stringify(request)),header=Buffer.alloc(4)
   header.writeUInt32LE(body.length);input.end(Buffer.concat([header,body]))
  }catch(e){reject(e)}
 })
}
;(async()=>{
 const formats=await simulate({action:'formats',id:'abcdefghijk'},'formats')
 assert.deepStrictEqual([...formats.messages.at(-1).heights],[1080,720])
 assert(formats.calls[0].includes('--print'))
 assert(formats.calls[0].includes('%(formats.:.{height,vcodec,has_drm})j'))
 const empty=await simulate({action:'formats',id:'abcdefghijk'},'empty')
 assert.equal(empty.messages.at(-1).ok,false)
 for(const kind of ['malformed','failure']){
  const failed=await simulate({action:'formats',id:'abcdefghijk'},kind)
  assert.equal(failed.messages.at(-1).ok,false)
  assert.match(failed.messages.at(-1).message,/maximum quality/)
 }
 const progress=await simulate({id:'abcdefghijk',q:'720',n:'4'},'download')
 const updates=progress.messages.filter(m=>m.progress)
 assert.equal(updates[0].progress.percent,50)
 assert.equal(updates[0].progress.eta,null)
 assert.equal(updates[1].progress.estimated,true)
 assert.equal(updates[1].progress.eta,20)
 assert.equal(updates[2].progress.phase,'finalizing')
 assert(progress.messages.at(-1).ok)
 assert(progress.calls[0].includes('--progress-template'))
 for(const [q,format,bitrate] of [['mp3-high','mp3','320K'],['mp3-medium','mp3','192K'],['wav','wav',null]]){
  const audio=await simulate({id:'abcdefghijk',q,n:'4'},'download')
  const args=audio.calls[0]
  assert(args.includes('--extract-audio'))
  assert.equal(args[args.indexOf('-f')+1],'bestaudio')
  assert.equal(args[args.indexOf('--audio-format')+1],format)
  if(bitrate)assert.equal(args[args.indexOf('--audio-quality')+1],bitrate)
  else assert(!args.includes('--audio-quality'))
  assert(audio.messages.at(-1).ok)
 }
 console.log('Format selection and current-stream progress tests passed.')
})().catch(e=>{console.error(e);process.exitCode=1})
