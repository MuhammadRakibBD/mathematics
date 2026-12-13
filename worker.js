// Cloudflare Worker for the Mathematics website editor.
// Configure these as Worker Secrets: EDITOR_PASSWORD, GITHUB_TOKEN, SESSION_SECRET.
const OWNER='MuhammadRakibBD', REPO='mathematics', BRANCH='main';
const ORIGIN='https://muhammadrakibbd.github.io', TTL=8*60*60;
const GH=`https://api.github.com/repos/${OWNER}/${REPO}`;
const cors={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'GET, POST, PUT, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization','Vary':'Origin'};
function out(data,status=200){return new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});}
function eq(a,b){const x=new TextEncoder().encode(String(a)),y=new TextEncoder().encode(String(b));let d=x.length^y.length;for(let i=0;i<Math.max(x.length,y.length);i++)d|=(x[i]||0)^(y[i]||0);return d===0;}
function b64u(bytes){let s='';for(const b of bytes)s+=String.fromCharCode(b);return btoa(s).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');}
function unb64u(s){const v=atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4));return Uint8Array.from(v,c=>c.charCodeAt(0));}
async function sign(v,secret){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return b64u(new Uint8Array(await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(v))));}
async function session(secret){const p=b64u(new TextEncoder().encode(JSON.stringify({sub:'editor',exp:Math.floor(Date.now()/1000)+TTL})));return p+'.'+await sign(p,secret);}
async function auth(req,env){const m=(req.headers.get('Authorization')||'').match(/^Bearer (.+)$/);if(!m||!env.SESSION_SECRET)return false;const a=m[1].split('.');if(a.length!==2||!eq(a[1],await sign(a[0],env.SESSION_SECRET)))return false;try{const p=JSON.parse(new TextDecoder().decode(unb64u(a[0])));return p.sub==='editor'&&p.exp>Math.floor(Date.now()/1000);}catch{return false;}}
function headers(env){return {'Authorization':'Bearer '+env.GITHUB_TOKEN,'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'};}
async function gh(path,env,init={}){return fetch(GH+path,{...init,headers:{...headers(env),...(init.headers||{})}});}
function decode(s){const b=atob(s.replace(/\n/g,''));return new TextDecoder().decode(Uint8Array.from(b,c=>c.charCodeAt(0)));}
function encode(s){const a=new TextEncoder().encode(s);let b='';for(let i=0;i<a.length;i+=0x8000)b+=String.fromCharCode(...a.subarray(i,i+0x8000));return btoa(b);}
async function readEdits(env){const r=await gh('/contents/edits.json?ref='+BRANCH,env);if(r.status===404)return{sha:null,data:{}};if(!r.ok){let detail='';try{const e=await r.json();detail=String(e.message||'');}catch{}throw new Error('GitHub read failed ('+r.status+')'+(detail?': '+detail.slice(0,300):'.'));}const m=await r.json();let data={};try{data=JSON.parse(decode(m.content))||{};}catch{}return{sha:m.sha,data};}
export default {async fetch(req,env){
  if(req.headers.get('Origin')!==ORIGIN)return new Response('Origin not allowed',{status:403});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...cors,'Access-Control-Max-Age':'86400'}});
  const u=new URL(req.url);
  try{
    if(u.pathname==='/api/login'&&req.method==='POST'){
      if(!env.EDITOR_PASSWORD||!env.GITHUB_TOKEN||!env.SESSION_SECRET)return out({error:'Backend secrets are not configured.'},503);
      const body=await req.json();if(typeof body.password!=='string'||!eq(body.password,env.EDITOR_PASSWORD))return out({error:'Incorrect editor password.'},401);
      return out({token:await session(env.SESSION_SECRET),login:'Editor'});
    }
    if(!await auth(req,env))return out({error:'Your editor session has expired. Please sign in again.'},401);
    if(u.pathname==='/api/edits'&&req.method==='GET')return out(await readEdits(env));
    if(u.pathname==='/api/edits'&&req.method==='PUT'){
      const body=await req.json();if(!body.data||typeof body.data!=='object'||Array.isArray(body.data))return out({error:'Invalid edits data.'},400);
      const latest=await readEdits(env);if((latest.sha||null)!==(body.sha||null))return out({error:'Saved edits changed; retrying is safe.'},409);
      const payload={message:String(body.message||'Update website edits').slice(0,120),branch:BRANCH,content:encode(JSON.stringify(body.data))};if(latest.sha)payload.sha=latest.sha;
      const r=await gh('/contents/edits.json',env,{method:'PUT',body:JSON.stringify(payload)});if(!r.ok)return out({error:'GitHub save failed ('+r.status+').'},r.status===409||r.status===422?409:502);return out({ok:true});
    }
    if(u.pathname==='/api/upload'&&req.method==='POST'){
      const body=await req.json();if(typeof body.content!=='string'||typeof body.filename!=='string')return out({error:'Invalid upload.'},400);
      if(body.content.length>28*1024*1024)return out({error:'Image must be smaller than 20 MB.'},413);
      const name=body.filename.toLowerCase().replace(/[^a-z0-9.]+/g,'-').replace(/^-+/,'').slice(-60)||'picture';
      const path='media/uploads/'+Date.now()+'-'+name;
      const r=await gh('/contents/'+path,env,{method:'PUT',body:JSON.stringify({message:'Upload picture '+name+' (by Editor)',branch:BRANCH,content:body.content})});if(!r.ok)return out({error:'GitHub image upload failed ('+r.status+').'},502);return out({path});
    }
    if(u.pathname==='/api/logout'&&req.method==='POST')return out({ok:true});
    return out({error:'Not found.'},404);
  }catch(e){return out({error:e.message||'Unexpected backend error.'},500);}
}};
