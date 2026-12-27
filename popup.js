const button=document.querySelector("#download"), statusLine=document.querySelector("p")
const quality=document.querySelector("#quality"), threads=document.querySelector("#threads")
const audioChoices=[
 ['MP3 (320 kbps)','mp3-high'],
 ['MP3 (192 kbps)','mp3-medium'],
 ['WAV','wav']
]
function setQualities(heights,preferred){
 quality.replaceChildren()
 quality.add(new Option('Best available','0'))
 for(const n of heights)quality.add(new Option(n+'p',String(n)))
 for(const [label,value] of audioChoices)quality.add(new Option(label,value))
 if(audioChoices.some(([,value])=>value===preferred)){
  quality.value=preferred
  return
 }
 const choice=Number(preferred)
 quality.value=choice===0?'0':String(heights.find(h=>h<=choice)||0)
}
const fallback=[2160,1440,1080,720,480,360]
setQualities(fallback,'1080')
for(let n=1;n<=8;n++)threads.add(new Option(String(n),String(n)))
threads.value='4'
const test=document.querySelector('#test'), logs=document.querySelector('#logs')
const progressArea=document.querySelector('#progress-area'), progressBar=document.querySelector('#progress')
const progressLabel=document.querySelector('#progress-label'), progressDetails=document.querySelector('#progress-details')
function duration(seconds){
 const n=Math.ceil(seconds)
 if(n<60)return n+' sec'
 const minutes=Math.floor(n/60),remaining=n%60
 return minutes>=60?Math.floor(minutes/60)+' hr '+(minutes%60)+' min':minutes+' min '+remaining+' sec'
}
const reloadApp=document.querySelector('#refresh')
const updateButton=document.querySelector('#install-update')
updateButton.onclick=async()=>{
 updateButton.disabled=true
 try{
  const result=await chrome.runtime.sendMessage({action:'update'})
  if(result?.helperUnavailable){
   const install=globalThis.confirm('The DT Video Downloader helper is unavailable. Download its installer now? Open the downloaded setup file to install or repair the helper.')
   if(install)await chrome.tabs.create({url:'https://dennis-tech.com/software/videodownloader/download.php'})
  }
 }
 catch{statusLine.textContent='Update could not start. Download the installer from the website.'}
 finally{updateButton.disabled=false}
}
reloadApp.onclick=async()=>{
 if(reloadApp.disabled)return
 reloadApp.disabled=true
 const {busy}=await chrome.storage.session.get('busy')
 if(!busy)chrome.runtime.reload()
}
test.onclick=()=>chrome.runtime.sendMessage({test:true})
logs.onclick=async()=>{
 const data=await chrome.storage.local.get('logs')
 const blob=new Blob([JSON.stringify(data.logs||[],null,2)],{type:'application/json'})
 const link=document.createElement('a')
 link.href=URL.createObjectURL(blob)
 link.download='VideoDownloader-log-'+Date.now()+'.json'
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
let id,checkingQualities=false
async function refresh(){
 const [{busy,status,progress},history]=await Promise.all([chrome.storage.session.get(),chrome.storage.local.get('logs')])
 button.disabled=!id||!!busy||checkingQualities
 quality.disabled=checkingQualities||!!busy
 test.disabled=!!busy
 reloadApp.disabled=!!busy
 updateButton.disabled=!!busy
 logs.disabled=!history.logs?.length
 statusLine.textContent=status||(!id?"Open a YouTube video or Short.":"Only save videos you’re authorized to download.")
 progressArea.hidden=!busy||!progress
 if(progress){
  const percent=progress.percent
  if(Number.isFinite(percent)){
   progressBar.value=Math.max(0,Math.min(100,percent))
   progressLabel.textContent=(progress.estimated?'About ':'')+percent.toFixed(1)+'% of current stream'
  }else{
   progressBar.removeAttribute('value')
   progressLabel.textContent=progress.phase==='finalizing'?'Finalizing current stream…':'Downloading current stream…'
  }
  const details=[]
  if(progress.speed>0)details.push((progress.speed/1048576).toFixed(1)+' MiB/s')
  if(progress.eta!==null&&Number.isFinite(progress.eta))details.push((progress.etaEstimated?'About ':'')+duration(progress.eta)+' remaining')
  else if(progress.phase==='downloading')details.push('Estimating remaining time…')
  progressDetails.textContent=details.join(' · ')
 }
}
chrome.storage.onChanged.addListener(refresh)
chrome.tabs.query({active:true,currentWindow:true}).then(async ([tab])=>{
 const u=new URL(tab.url||"about:blank")
 if(/^https:\/\/(www\.|m\.)?youtube\.com$/.test(u.origin)){
  const v=u.pathname==="/watch"?u.searchParams.get("v"):u.pathname.match(/^\/shorts\/([^/]+)/)?.[1]
  if(/^[\w-]{11}$/.test(v||"")) id=v
 }
 document.querySelector("h2").textContent=id?tab.title.replace(/ - YouTube$/,""):"Choose a video"
 const prefs=await chrome.storage.local.get(['q','n'])
 quality.value=prefs.q||"1080"
 threads.value=prefs.n||"4"
 checkingQualities=!!id
 refresh()
 if(id){
  document.querySelector('#quality-label').textContent='Checking qualities…'
  const result=(await chrome.runtime.sendMessage({action:'formats',id}).catch(()=>null))||{}
  const heights=Array.isArray(result.heights)?[...new Set(result.heights.filter(n=>Number.isInteger(n)&&n>0&&n<=4320))].sort((a,b)=>b-a):[]
  document.querySelector('#quality-label').textContent='Format'
  setQualities(result.ok&&heights.length?heights:fallback,prefs.q||'1080')
  checkingQualities=false
  refresh()
 }
})
button.onclick=()=>{
 button.disabled=true
 const prefs={q:quality.value,n:threads.value}
 chrome.storage.local.set(prefs)
 chrome.runtime.sendMessage({id,...prefs})
}

const currentVersion = chrome.runtime.getManifest().version
const versionLink=document.querySelector("#version")
versionLink.textContent=currentVersion+" Beta"
versionLink.href="https://github.com/pirolid/DT-Video-Downloader/blob/v"+currentVersion+"/RELEASE_NOTES.md"
async function checkForUpdate() {
  try {
    const response = await fetch("https://dennis-tech.com/software/videodownloader/version.json", {
      cache: "no-store", signal: AbortSignal.timeout(5000)
    })
    if (!response.ok) return
    const {version} = await response.json()
    if (typeof version !== "string" || !/^\d+(?:\.\d+){0,3}$/.test(version)) return
    const latest = version.split(".").map(Number)
    const current = currentVersion.split(".").map(Number)
    for (let i = 0; i < 4; i++) {
      const diff = (latest[i] || 0) - (current[i] || 0)
      if (diff < 0) return
      if (diff > 0) {
        document.querySelector("#update-version").textContent = version + " Beta available"
        document.querySelector("#update").hidden = false
        return
      }
    }
  } catch { /* Offline checks should never interrupt downloads. */ }
}
void checkForUpdate()
