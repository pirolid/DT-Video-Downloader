const assert=require('assert')
const fs=require('fs')
const vm=require('vm')
const html=fs.readFileSync(__dirname+'/popup.html','utf8')
assert.match(html,/<button id="download" disabled>Save to Downloads<\/button>/)
const manifest=JSON.parse(fs.readFileSync(__dirname+'/manifest.json','utf8'))
const worker=fs.readFileSync(__dirname+'/worker.js','utf8')
assert(!manifest.content_scripts)
assert(!/\b(?:webNavigation|tabs\.onUpdated|tabs\.onActivated)\b/.test(worker))
const elements={}
const doc={querySelector(selector){
 if(!elements[selector])elements[selector]={disabled:false,textContent:'',value:'',options:[],add(o){this.options.push(o)},replaceChildren(){this.options=[]},removeAttribute(){}}
 return elements[selector]
}}
let listener,sessionState={busy:false}
const chrome={
 runtime:{getManifest:()=>({version:'0.1.7'}),sendMessage:async req=>req.action==='formats'?({ok:true,heights:[720,1080,360]}):({ok:true}),reload(){}},
 tabs:{query:async()=>[{url:'https://www.youtube.com/watch?v=abcdefghijk',title:'Test - YouTube'}]},
 storage:{session:{get:async()=>sessionState},local:{get:async()=>({})},onChanged:{addListener(fn){listener=fn}}}
}
vm.runInNewContext(fs.readFileSync(__dirname+'/popup.js','utf8'),{
 document:doc,chrome,Option:function(text,value){this.text=text;this.value=value},URL,fetch:async()=>({ok:false}),AbortSignal
})
async function testFormatFallback(result){
 const fields={},sent=[]
 const document={querySelector(selector){
  if(!fields[selector])fields[selector]={disabled:false,textContent:'',value:'',options:[],add(o){this.options.push(o)},replaceChildren(){this.options=[]},removeAttribute(){}}
  return fields[selector]
 }}
 const runtime={getManifest:()=>({version:'0.1.7'}),reload(){},sendMessage:async request=>{
  sent.push(request)
  return request.action==='formats'?result:undefined
 }}
 const chrome={runtime,tabs:{query:async()=>[{url:'https://www.youtube.com/watch?v=abcdefghijk',title:'Test'}]},
  storage:{session:{get:async()=>({busy:false})},local:{get:async()=>({q:'720',n:'4'}),set:async()=>{}},onChanged:{addListener(){}}}}
 vm.runInNewContext(fs.readFileSync(__dirname+'/popup.js','utf8'),{
  document,chrome,Option:function(text,value){this.text=text;this.value=value},URL,fetch:async()=>({ok:false}),AbortSignal
 })
 await new Promise(setImmediate)
 assert.equal(fields['#quality-label'].textContent,'Format')
 assert.equal(fields['#download'].disabled,false)
 assert.equal(fields['#quality'].value,'720')
 fields['#download'].onclick()
 assert.equal(sent.at(-1).id,'abcdefghijk')
 assert.equal(sent.at(-1).q,'720')
}
async function testNoVideoCheckOnOtherPages(){
 const fields={},sent=[]
 const document={querySelector(selector){
  if(!fields[selector])fields[selector]={disabled:false,textContent:'',value:'',options:[],add(o){this.options.push(o)},replaceChildren(){this.options=[]},removeAttribute(){}}
  return fields[selector]
 }}
 const chrome={
  runtime:{getManifest:()=>({version:'0.1.9'}),reload(){},sendMessage:async request=>{sent.push(request)}},
  tabs:{query:async()=>[{url:'https://example.com/',title:'Example'}]},
  storage:{session:{get:async()=>({busy:false})},local:{get:async()=>({}),set:async()=>{}},onChanged:{addListener(){}}}
 }
 vm.runInNewContext(fs.readFileSync(__dirname+'/popup.js','utf8'),{
  document,chrome,Option:function(text,value){this.text=text;this.value=value},URL,fetch:async()=>({ok:false}),AbortSignal
 })
 await new Promise(setImmediate)
 assert(!sent.some(req=>req.action==='formats'))
 assert.equal(fields['#download'].disabled,true)
}
setImmediate(()=>{(async()=>{
 await listener()
 assert.equal(typeof elements['#download'].onclick,'function')
 assert.equal(typeof elements['#install-update'].onclick,'function')
 assert.notStrictEqual(elements['#download'],elements['#install-update'])
 assert.equal(elements['#download'].disabled,false)
 assert.deepEqual(elements['#quality'].options.map(o=>o.value),['0','1080','720','360','mp3-high','mp3-medium','wav'])
 sessionState={busy:true,status:'Downloading current stream',progress:{phase:'downloading',percent:87.8,eta:null,speed:null}}
 await listener()
 assert.equal(elements['#progress-area'].hidden,false)
 assert.equal(elements['#progress'].value,87.8)
 assert.equal(elements['#progress-label'].textContent,'87.8% of current stream')
 assert.equal(elements['#progress-details'].textContent,'Estimating remaining time…')
 sessionState={busy:false}
 await listener()
 assert.equal(elements['#progress-area'].hidden,true)
 await testFormatFallback(null)
 await testFormatFallback({ok:true,heights:['bad',0,null]})
 await testFormatFallback({ok:false,error:'Video unavailable'})
 await testNoVideoCheckOnOtherPages()
 console.log('Download and update buttons are independent.')
})().catch(e=>{console.error(e);process.exitCode=1})})
