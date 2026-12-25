import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import db from '../src/preview.json' with {type:'json'}
test('Private import preserves existing values, adds ten stops once and supplies publishable columns',()=>{
 const props=new Map(),data={}
 const ctx=vm.createContext({PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k),setProperty:(k,v)=>props.set(k,v)})},SpreadsheetApp:{flush:()=>{}}})
 vm.runInContext(readFileSync('google-apps-script/Code.gs','utf8'),ctx)
 for(const [name,fields]of Object.entries(vm.runInContext('FIELDS',ctx))){
 const headers=fields.split(' ')
 const first=db[name][0]
 data[name]=[headers,headers.map(k=>k==='image_url'?'https://example.org/original.jpg':first[k]||'')]
 }
 const ss={getId:()=>1,getSheetByName:name=>{
 const rows=data[name]
 return {getDataRange:()=>({getDisplayValues:()=>structuredClone(rows),getFormulas:()=>rows.map(()=>[])}),getMaxColumns:()=>30,appendRow:r=>rows.push([...r]),getRange:(i,j)=>({setValues:values=>rows[i-1].splice(j-1,0,...values[0]),setValue:v=>rows[i-1][j-1]=v})}
 }}
 ctx.seedGuide_(ss);ctx.seedGuide_(ss)
 assert.equal(data.Places.length,12)
 assert.equal(data.Places[1][data.Places[0].indexOf('image_url')],'https://example.org/original.jpg')
 assert.equal(data.Stays[1][data.Stays[0].indexOf('guide_price')],'2,563')
})
