const fs=require('fs'), path=require('path'), {spawn,execFileSync}=require('child_process')
if(process.argv[2]==='--test'){
 const body=Buffer.from('{"test":true}'),header=Buffer.alloc(4)
 header.writeUInt32LE(body.length)
 const reply=execFileSync(process.env.ComSpec,['/d','/c',process.argv[3]],{
  input:Buffer.concat([header,body]),timeout:30000,windowsHide:true
 })
 const result=JSON.parse(reply.subarray(4).toString())
 console.log(result.message)
 process.exit(result.ok&&reply.readUInt32LE()===reply.length-4?0:1)
}
const start=Date.now()
const report={node:process.version,os:require('os').release(),arch:process.arch,events:[],tools:{}}
function event(stage,details={}){
 if(report.events.length>=40)report.events.shift()
 report.events.push({ms:Date.now()-start,stage,...details})
}
function issue(line){
 const http=line.match(/HTTP (?:Error )?(\d{3})/i)
 if(http)return 'HTTP '+http[1]
 for(const [re,label] of [
  [/confirm.*bot|sign in/i,'Sign-in required'],[/unavailable|private video/i,'Video unavailable'],
  [/requested format/i,'Format unavailable'],[/timed? ?out/i,'Network timeout'],
  [/permission denied|access is denied/i,'Access denied'],[/space left|disk full/i,'Disk full'],
  [/ffmpeg/i,'FFmpeg error'],[/javascript|challenge/i,'Player script error'],
  [/certificate/i,'TLS certificate error'],[/resolve|DNS/i,'DNS error'],[/connection/i,'Connection failed']
 ])if(re.test(line))return label
 return 'Unclassified downloader error'
}
function send(message,done=true,ok=false,extra={}){
 const data=Buffer.from(JSON.stringify({message,done,ok,report:done?report:undefined,...extra}))
 const head=Buffer.alloc(4)
 head.writeUInt32LE(data.length)
 process.stdout.write(Buffer.concat([head,data]))
}
let buf=Buffer.alloc(0)
process.stdin.on('data',chunk=>{
 try{
  buf=Buffer.concat([buf,chunk])
  if(buf.length<4)return
  const size=buf.readUInt32LE()
  if(size>6000000)throw Error('Invalid request size')
  if(buf.length<4+size)return
  process.stdin.pause()
  const {id,q,test,install,action}=JSON.parse(buf.subarray(4,4+size))
  if(install) {
   if(typeof install.data!=='string'||typeof install.sha256!=='string'||!/^[a-f0-9]{64}$/.test(install.sha256)) return send('Invalid update package.')
   const bytes=Buffer.from(install.data,'base64')
   if(bytes.length<1024||bytes.length>4000000||bytes.subarray(0,2).toString()!=='MZ'||require('crypto').createHash('sha256').update(bytes).digest('hex')!==install.sha256) return send('Update package failed verification.')
   const file=path.join(require('os').tmpdir(),'VideoDownloader-update-'+require('crypto').randomUUID()+'.exe')
   fs.writeFileSync(file,bytes,{flag:'wx'})
   const process=spawn(file,['--update'],{windowsHide:false})
   let failed=false
   process.on('error',e=>{failed=true;event('installer',{code:e.code});send('Could not start the installer.')})
   process.on('close',code=>{
    try{fs.unlinkSync(file)}catch{}
    if(!failed)send(code===0?'Update installed. Reloading extension.':'Update failed. Run the installer from the website.',true,code===0)
   })
   return
  }
  if(test!==true&&(typeof id!=='string'||!/^[\w-]{11}$/.test(id)))return send('Invalid video.')
  const audioOnly=['mp3-high','mp3-medium','wav'].includes(q)
  const videoQuality=typeof q==='string'&&/^(0|[1-9]\d{0,3})$/.test(q)&&Number(q)<=4320
  if(test!==true&&action!=='formats'&&!audioOnly&&!videoQuality)return send('Invalid download options.')
  const root=path.join(process.env.LOCALAPPDATA,'Microsoft','WinGet','Packages')
  const pkg=name=>path.join(root,name+'_Microsoft.Winget.Source_8wekyb3d8bbwe')
  const ff=pkg('yt-dlp.FFmpeg')
  const bin=path.join(ff,(fs.existsSync(ff)?fs.readdirSync(ff):[]).find(d=>fs.existsSync(path.join(ff,d,'bin','ffmpeg.exe')))||'','bin')
  const deps={ytDlp:path.join(pkg('yt-dlp.yt-dlp'),'yt-dlp.exe'),ffmpeg:path.join(bin,'ffmpeg.exe'),ffprobe:path.join(bin,'ffprobe.exe'),deno:path.join(pkg('DenoLand.Deno'),'deno.exe')}
  for(const [name,p] of Object.entries(deps)){
   try{
    const v=execFileSync(p,[name.startsWith('ff')?'-version':'--version'],{windowsHide:true,timeout:10000,encoding:'utf8'})
    report.tools[name]=v.split(/\r?\n/)[0].split(' Copyright')[0].slice(0,80)
   }catch(e){report.tools[name]='failed';event('dependency',{name,code:e.code||e.status})}
  }
  if(report.events.length)return send('Check WinGet installation for '+report.events.map(e=>e.name).join(', ')+'.')
  let cwd=path.join(process.env.USERPROFILE,'Downloads')
  try{
   const out=execFileSync(path.join(process.env.SystemRoot,'System32','reg.exe'),['query','HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders','/v','{374DE290-123F-4565-9164-39C4925E467B}'],{encoding:'utf8',windowsHide:true})
   const value=out.match(/REG_(?:EXPAND_)?SZ\s+(.+)/)[1].trim().replace(/%([^%]+)%/g,(_,k)=>process.env[k]||'')
   if(path.isAbsolute(value)&&!value.includes('\uFFFD'))cwd=value
  }catch{event('Downloads fallback')}
  fs.mkdirSync(cwd,{recursive:true})
  fs.accessSync(cwd,fs.constants.W_OK)
  event('Downloads ready')
  if(test===true)return send('Helper connected. Download tools are ready.',true,true)
  if(action==='formats'){
   process.env.PATH=[bin,pkg('DenoLand.Deno'),process.env.PATH].join(';')
   const child=spawn(deps.ytDlp,['--ignore-config','--no-playlist','--skip-download','--print','%(formats.:.{height,vcodec,has_drm})j','--no-warnings','--encoding','utf-8','https://www.youtube.com/watch?v='+id],{cwd,windowsHide:true})
   let data='',failure=''
   const timer=setTimeout(()=>{failure='Video quality check timed out';child.kill()},25000)
   child.stdout.setEncoding('utf8')
   child.stdout.on('data',chunk=>{
    data+=chunk
    if(data.length>8000000){failure='Video format data is too large';child.kill()}
   })
   child.stderr.setEncoding('utf8')
   child.stderr.on('data',chunk=>{if(/ERROR/i.test(chunk))failure=issue(chunk)})
   child.on('error',e=>{failure='Could not start yt-dlp';event('spawn',{code:e.code})})
   child.on('close',code=>{
    clearTimeout(timer)
    if(code!==0)return send((failure||'Could not check this video')+'. Select a maximum quality instead.')
    try{
     const formats=JSON.parse(data)
     if(!Array.isArray(formats))throw Error('Invalid format response')
     const heights=[...new Set(formats.filter(f=>f&&f.vcodec&&f.vcodec!=='none'&&!f.has_drm&&Number.isInteger(f.height)&&f.height>0&&f.height<=4320).map(f=>f.height))].sort((a,b)=>b-a)
     if(!heights.length)return send('No video resolutions were reported. Select a maximum quality instead.')
     send('Video qualities loaded.',true,true,{heights})
    }catch{send('Could not read video formats. Select a maximum quality instead.')}
   })
   return
  }
  const f=q==='0'?'':'[height<='+q+']'
  const formatArgs=audioOnly
   ? ['-f','bestaudio','--extract-audio','--audio-format',q==='wav'?'wav':'mp3']
   : ['-f','bv*'+f+'+ba/b'+f]
  if(q==='mp3-high')formatArgs.push('--audio-quality','320K')
  if(q==='mp3-medium')formatArgs.push('--audio-quality','192K')
  const filename=audioOnly?'%(title).120B [%(id)s] '+q+'.%(ext)s':'%(title).120B [%(id)s] %(height)sp.%(ext)s'
  process.env.PATH=[bin,pkg('DenoLand.Deno'),process.env.PATH].join(';')
  const child=spawn(path.join(pkg('yt-dlp.yt-dlp'),'yt-dlp.exe'),[
   '--ignore-config','--no-playlist','--no-overwrites','--abort-on-unavailable-fragments',
   '--match-filters','!is_live','--newline','--progress','--progress-delta','1','--no-color',
   '--encoding','utf-8','--progress-template','download:VDPROGRESS:%(progress)j','-N','4',...formatArgs,
   '-o',filename,'--print','after_move:FILE=%(filepath)s',
   '--no-simulate','https://www.youtube.com/watch?v='+id
  ],{cwd,windowsHide:true})
  let file='',error='',previousSample=null
  event('yt-dlp started',{fragmentConcurrency:4})
  send('Preparing download…',false)
  child.on('error',e=>{error='Could not start yt-dlp';event('spawn',{code:e.code})})
  for(const stream of [child.stdout,child.stderr]){
   require('readline').createInterface({input:stream}).on('line',line=>{
    if(line.startsWith('FILE='))file=line.slice(5)
    else if(line.startsWith('VDPROGRESS:')){
     try{
      const p=JSON.parse(line.slice(11))
      const total=p.total_bytes||p.total_bytes_estimate
      const percent=Number.isFinite(p.downloaded_bytes)&&total>0?Math.min(100,100*p.downloaded_bytes/total):null
      if(percent!==null)report.lastPercent=percent
      if(p.status==='finished'){
       previousSample=null
       send('Finalizing the current stream…',false,false,{progress:{phase:'finalizing'}})
      }else{
       const now=Date.now(),downloaded=p.downloaded_bytes
       let speed=Number.isFinite(p.speed)&&p.speed>0?p.speed:null
       if(!speed&&previousSample&&p.filename===previousSample.filename&&Number.isFinite(downloaded)){
        const elapsed=(now-previousSample.time)/1000,delta=downloaded-previousSample.bytes
        if(elapsed>=0.5&&delta>0)speed=delta/elapsed
       }
       if(Number.isFinite(downloaded)&&(!previousSample||p.filename!==previousSample.filename||now-previousSample.time>=500))previousSample={filename:p.filename,time:now,bytes:downloaded}
       const calculatedEta=speed&&total>0&&Number.isFinite(downloaded)?Math.max(0,(total-downloaded)/speed):null
       const nativeEta=Number.isFinite(p.eta)&&p.eta>=0?p.eta:null
       send('Downloading current stream',false,false,{progress:{phase:'downloading',percent,estimated:!p.total_bytes&&!!p.total_bytes_estimate,speed,eta:nativeEta??calculatedEta,etaEstimated:nativeEta===null&&calculatedEta!==null}})
      }
     }catch{event('progress parse failed')}
    }
    else if(line.startsWith('[download]')){
     const match=line.match(/(\d+(?:\.\d+)?)%/)
     if(match)send('Downloading current stream',false,false,{progress:{phase:'downloading',percent:Math.min(100,Number(match[1])),speed:null,eta:null}})
    }
    else if(stream===child.stderr){
     const category=issue(line)
     const stage=/ERROR/i.test(line)?'error':'warning'
     if(stage==='error')error=category
     event(stage,{category,errno:line.match(/(?:Errno|WinError) (\d+)/)?.[1]})
    }
   })
  }
  child.on('close',(code,signal)=>{
   event('exit',{code,signal,fileExists:fs.existsSync(file)})
   if(code===0&&fs.existsSync(file))send('Saved to Downloads: '+path.basename(file),true,true)
   else send((error||'No matching video. Live streams are skipped')+'. Download the log for details.')
  })
 }catch(e){
  process.stdin.pause()
  event('helper exception',{code:e.code,type:e.name,operation:e.syscall})
  send('Helper failed. Download the log for details.')
 }
})
