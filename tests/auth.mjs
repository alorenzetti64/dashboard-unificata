import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import worker from '../worker/index.mjs'
const env={APP_ORIGIN:'https://demo.example',OWNER_EMAIL:'owner@example.com',GOOGLE_CLIENT_ID:'demo',GOOGLE_CLIENT_SECRET:'FAKE_SECRET',SESSION_KEY:randomBytes(32).toString('base64')}
const scope='https://www.googleapis.com/auth/drive.file'
let owner=false,invalid=false
globalThis.fetch=async (url,options)=>{
 if(url==='https://openidconnect.googleapis.com/v1/userinfo')return Response.json({email:owner?env.OWNER_EMAIL:'stranger@example.com',email_verified:true})
 assert.equal(url,'https://oauth2.googleapis.com/token')
 if(invalid)return Response.json({error:'invalid_grant'},{status:400})
 return Response.json({scope,refresh_token:'REFRESH_DEMO',access_token:'SHORT_DEMO',expires_in:3600})
}
function call(path,cookie='',origin=env.APP_ORIGIN){
 const headers={cookie,origin,'Content-Type':'application/json','X-Dashboard':'1'}
 const init=path.startsWith('callback')?{headers}:{headers,method:'POST',body:JSON.stringify({services:['Drive']})}
 return worker.fetch(new Request(env.APP_ORIGIN+'/auth/'+path,init),env)
}
assert.equal((await call('session','','https://wrong.example')).status,403)
assert.equal((await call('session')).status,401)
async function flow(wrong=false){
 const r=await call('start')
 const state=new URL((await r.json()).url).searchParams.get('state')
 return call('callback?code=demo&state='+(wrong?'wrong':state),r.headers.getSetCookie()[0].split(';')[0])
}
assert.equal((await flow(true)).headers.get('location'),'/#auth-state')
assert.equal((await flow()).headers.get('location'),'/#auth-owner')
owner=true
const success=await flow()
assert.equal(success.headers.get('location'),'/#auth-ok')
const cookie=success.headers.getSetCookie().find(c=>c.startsWith('__Host-du-session=')).split(';')[0]
assert(!cookie.includes('REFRESH_DEMO'))
assert.equal((await call('session',cookie+'bad')).status,401)
const r=await call('session',cookie)
assert.equal(r.status,200)
assert(!JSON.stringify(await r.json()).includes('REFRESH_DEMO'))
invalid=true
const expired=await call('session',cookie)
assert.equal(expired.status,401)
assert.match(expired.headers.get('set-cookie'),/Max-Age=0/)
console.log('OK origine, stato, proprietario, cookie, revoca')
for(const [id,error,status] of [['C1','invalid_client',401],['C2','invalid_request',400],['C3','unavailable',503],['C4','profile',500],['C5','cookie',200]]){
 globalThis.fetch=async url=>{
   if(error==='cookie')return Response.json(url.endsWith('userinfo')?{email:env.OWNER_EMAIL,email_verified:true}:{scope,access_token:'SHORT',refresh_token:'x'.repeat(5000),expires_in:3600})
   if(error==='profile'&&url.endsWith('token'))return Response.json({scope,access_token:'SHORT',refresh_token:'PRIVATE',expires_in:3600})
   return Response.json({error,error_description:'PRIVATE'},{status})
 }
 const location=(await flow()).headers.get('location')
 assert.equal(location,'/auth/problem/'+id)
 const page=await worker.fetch(new Request(env.APP_ORIGIN+location),env)
 assert.match(await page.text(),new RegExp('^((?!PRIVATE).)*'+id+'((?!PRIVATE).)*$','s'))
}
console.log('OK diagnosi C1-C5')
