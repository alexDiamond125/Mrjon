/* Supabase cloud contact adapter. */
const cloud = supabase.createClient('https://gklsgwqqikxrdbmeevoe.supabase.co','sb_publishable_uhtN4ruojBuSoKI9jbpGjg_WQU_jxxG',{auth:{persistSession:false}});
let baseline = new Map(), busy=false, cloudActor=null;
window.cloudPending=Promise.resolve(true);
const cloneCloud=x=>JSON.parse(JSON.stringify(x));
async function pullCloud(){
 const rows=[]; for(let start=0;;start+=500){const {data,error}=await cloud.from('mrjon_contacts').select('*').order('id').range(start,start+499);if(error)throw error;rows.push(...data);if(data.length<500)break;}
 baseline=new Map(rows.map(r=>[r.id,r]));state.contacts=rows.map(r=>cloneCloud(r.payload));
}
async function cloudLogin(e,role,userId,passId){
 e.preventDefault(); if(busy)return; busy=true;
 try{const email=document.getElementById(userId).value.trim();const password=document.getElementById(passId).value;
 const {data,error}=await cloud.auth.signInWithPassword({email,password});if(error)throw error;
 const p=await cloud.from('mrjon_profiles').select('*').eq('id',data.user.id).single();if(p.error||!p.data.active||p.data.role!==role)throw Error('Account is not authorized for this role');
 const team=await cloud.from('mrjon_profiles').select('*');if(team.error)throw team.error;
 state=loadState();state.users=team.data.map(u=>({...u,weekly:emptyWeekArray()}));currentUser=state.users.find(u=>u.id===data.user.id);cloudActor=currentUser.id;await pullCloud();
 if(role==='OWNER')closeExecutiveLoginModal();else closeStaffRoleLoginModal();enterAuthenticatedWorkspace();notify('Connected to cloud database','success');
 }catch(err){await cloud.auth.signOut();currentUser=null;cloudActor=null;notify(err.message||'Login failed','error');}finally{busy=false;document.getElementById(passId).value='';}
}
window.submitExecutiveLogin=e=>cloudLogin(e,'OWNER','execUser','execPass');
window.submitStaffRoleLogin=e=>cloudLogin(e,selectedLoginCat,'staffLoginUser','staffLoginPass');
for(const id of ['execUser','staffLoginUser']){const el=document.getElementById(id);el.placeholder='Email address';}
window.saveState=function(){
 if(!cloudActor)return;const snapshot=cloneCloud(state.contacts);const actor=cloudActor;
 window.cloudPending=window.cloudPending.then(async()=>{if(actor!==cloudActor)return false;busy=true;try{
 const changes=[];const ids=new Set(snapshot.map(c=>c.id));for(const c of snapshot){const old=baseline.get(c.id);if(!old||JSON.stringify(old.payload)!==JSON.stringify(c))changes.push({id:c.id,version:old?.version,op:'save',payload:c});}
 for(const [id,r] of baseline)if(!ids.has(id))changes.push({id,version:r.version,op:'delete'});
 if(changes.length){const {error}=await cloud.rpc('mrjon_write',{changes});if(error)throw error;for(const c of changes){if(c.op==='delete')baseline.delete(c.id);else baseline.set(c.id,{id:c.id,payload:c.payload,version:c.version===undefined?0:c.version+1});}}
 return true;
 }catch(err){notify('Cloud save failed: '+err.message,'error');await pullCloud().catch(()=>{});return false;}finally{busy=false;}});
};
const originalLogout=window.signOutWorkspace;window.signOutWorkspace=function(){cloudActor=null;baseline.clear();cloud.auth.signOut();originalLogout();state=loadState();};
setInterval(async()=>{if(!cloudActor||!currentUser||busy||document.querySelector('#confirmCelebrationModal:not(.hidden)'))return;busy=true;try{await pullCloud();refreshSidebarCounts();if(currentTab==='contacts')renderContactsTable();else if(['confirmed','noanswer','rejected','callbacks'].includes(currentTab))renderCategoryVault(currentTab);}catch(err){notify('Cloud refresh failed','error');}finally{busy=false;}},15000);
for(const id of ['execUser','staffLoginUser']){document.querySelector('label[for="'+id+'"]').textContent='Email address';}
const safeText=v=>typeof v==='string'?v.replace(/[<>"'`&]/g,c=>({'<':'＜','>':'＞','"':'”',"'":'’','`':'’','&':'＆'}[c])):v;
// Treat remotely stored display fields as untrusted text before legacy HTML rendering.
const rawPull=pullCloud;
pullCloud=async function(){await rawPull();for(const c of state.contacts){for(const k of Object.keys(c))c[k]=safeText(c[k]); baseline.get(c.id).payload=cloneCloud(c);}};
for(const name of ['createTeamMember','saveEditedCredentials','removeTeamMember','toggleUserSuspend','restoreFullJsonBackup','wipeAllToZero'])window[name]=function(e){if(e?.preventDefault)e.preventDefault();notify('This action requires a Supabase administrator.','error');};
let lastCloudTouch=Date.now();for(const ev of ['click','keydown','touchstart'])document.addEventListener(ev,()=>lastCloudTouch=Date.now(),{passive:true});
setInterval(()=>{if(cloudActor&&Date.now()-lastCloudTouch>1800000)window.signOutWorkspace();},15000);
