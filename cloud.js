import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.105.0/+esm';
const projectUrl='https://mjmfyhgqmtghaawuwxgq.supabase.co';
const publishableKey='sb_publishable_m2yGGTwqV6mzyo1sf5khiQ_ZlCCxg0l';
const client=createClient(projectUrl,publishableKey,{auth:{experimental:{passkey:true},storageKey:'ridelog-beta-auth'}});
export {client};
export async function googleProviderEnabled(){
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),5000);
 try{const response=await fetch(projectUrl+'/auth/v1/settings',{headers:{apikey:publishableKey},signal:controller.signal});
 if(!response.ok)return false;const data=await response.json();return data?.external?.google===true;
 }catch{return false}finally{clearTimeout(timer)}
}
export const prefix=u=>'ridelog_v2:'+u+':';
export const dayKey=(u,d)=>prefix(u)+'day:'+d;
export const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
export const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(Date.parse(d));
const str=v=>v==null||typeof v==='string';
const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
export function valid(s,d){
 return !!s&&typeof s==='object'&&s.meta&&validDate(s.meta.date)&&(!d||s.meta.date===d)&&Object.values(s.meta).every(str)&&Array.isArray(s.trips)&&s.trips.every(t=>t&&['type','start','end','pickup','dropoff','note'].every(k=>str(t[k]))&&['fare','toll','pax'].every(k=>num(t[k])))&&(s.active===null||s.active&&typeof s.active==='object'&&['type','start','pickup'].every(k=>str(s.active[k]))&&num(s.active.pax));
}
export function readLocal(u,d){const s=localStorage.getItem(dayKey(u,d));if(!s)return null;const r=JSON.parse(s);if(!valid(r.payload,d))throw Error('端末記録の形式が不正です。');return r}
export function writeLocal(u,d,record){if(!valid(record.payload,d))throw Error('記録の形式が不正です。');localStorage.setItem(dayKey(u,d),JSON.stringify(record));localStorage.setItem(prefix(u)+'current',d)}
export async function getUser(){const {data,error}=await client.auth.getUser();if(error||!data.user||data.user.is_anonymous)throw Error('ログインを確認できません。');return data.user}
export async function fetchDay(u,d){const {data,error}=await client.from('ride_backups').select('payload,updated_at').eq('user_id',u).eq('shift_date',d).maybeSingle();if(error)throw error;if(data&&!valid(data.payload,d))throw Error('クラウド記録の形式が不正です。');return data}
export async function history(u){const {data,error}=await client.from('ride_backups').select('shift_date,updated_at').eq('user_id',u).order('shift_date',{ascending:false}).limit(30);if(error)throw error;return data}
export async function saveCloud(u,d,payload,base){
 if(!valid(payload,d))throw Error('記録の形式が不正です。');
 if(new TextEncoder().encode(JSON.stringify(payload)).length>250000)throw Error('記録が大きすぎます。CSV保存してください。');
 const stamp=new Date(Math.max(Date.now(),base&&Number.isFinite(Date.parse(base))?Date.parse(base)+1:0)).toISOString();let q;
 if(base){q=client.from('ride_backups').update({payload,updated_at:stamp}).eq('user_id',u).eq('shift_date',d).eq('updated_at',base)}
 else{q=client.from('ride_backups').insert({user_id:u,shift_date:d,payload,updated_at:stamp})}
 const {data,error}=await q.select('updated_at').maybeSingle();
 if(error){if(error.code==='23505')throw Error('別の端末に保存済みです。');throw error}
 if(!data)throw Error('別の端末で更新されました。');
 return data.updated_at;
}
