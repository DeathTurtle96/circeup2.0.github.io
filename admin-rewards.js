/* CircleUp admin-rewards module.
 * Classic script by design: functions share the existing authenticated app globals.
 * Authorization remains enforced by Supabase RLS/RPCs/Edge Functions.
 */

async function adminLoadSnowflakeBalance(){
 const target=$('adminSnowflakeTarget')?.value,box=$('adminSnowflakeBalance');
 if(!box)return;
 if(!target){box.textContent='Choose a member to view their current snowflake balance.';return}
 box.textContent='Loading balance…';
 const {data,error}=await db.from('circleup_christmas_wallets').select('snowflakes').eq('user_id',target);
 if(error){box.textContent='Could not load balance: '+error.message;return}
 const total=(data||[]).reduce((sum,row)=>sum+(Number(row.snowflakes)||0),0);
 box.textContent='Current balance: '+total.toLocaleString()+' snowflakes';
}

async function adminAdjustSnowflakes(){
 const target=$('adminSnowflakeTarget')?.value,action=$('adminSnowflakeAction')?.value,amount=Number($('adminSnowflakeAmount')?.value),note=$('adminSnowflakeNote')?.value?.trim()||'',status=$('adminSnowflakeStatus'),btn=$('adminSnowflakeSubmit');
 if(!target){if(status)status.textContent='Choose a member first.';return}
 if(!Number.isInteger(amount)||amount<1||amount>100000){if(status)status.textContent='Enter a whole number from 1 to 100,000.';return}
 const actionLabel=action==='gift'?'give':'remove';
 if(!confirm(`Are you sure you want to ${actionLabel} ${amount.toLocaleString()} snowflakes ${action==='gift'?'to':'from'} this member?`))return;
 if(btn){btn.disabled=true;btn.textContent='Applying…'}if(status)status.textContent='Applying adjustment…';
 try{
  const {data,error}=await db.rpc('circleup_admin_adjust_snowflakes',{p_target_user_id:target,p_amount:amount,p_action:action,p_note:note||null});
  if(error)throw error;
  if(!data?.success)throw new Error(data?.message||'The adjustment was not completed.');
  if(status)status.textContent=(action==='gift'?'Added ':'Removed ')+amount.toLocaleString()+' snowflakes. New balance: '+Number(data.snowflakes||0).toLocaleString()+'.';
  $('adminSnowflakeAmount').value='';$('adminSnowflakeNote').value='';
  await adminLoadSnowflakeBalance();
 }catch(e){if(status)status.textContent=e.message||'Could not adjust snowflakes.'}
 finally{if(btn){btn.disabled=false;btn.textContent='Apply adjustment'}}
}

async function adminGiftSnowflakesToAll(){
 const amount=Number($('adminSnowflakeAllAmount')?.value),note=$('adminSnowflakeAllNote')?.value?.trim()||'',status=$('adminSnowflakeAllStatus'),btn=$('adminSnowflakeAllSubmit');
 if(!Number.isInteger(amount)||amount<1||amount>100000){if(status)status.textContent='Enter a whole number from 1 to 100,000 per member.';return}
 const loadedCount=Number(window.circleUpAdminProfiles?.length||0);
 const confirmation=`Give ${amount.toLocaleString()} snowflakes to EVERY CircleUp account${loadedCount?` (at least ${loadedCount} accounts currently loaded)`:''}? This includes your own admin account. This action cannot be automatically undone.`;
 if(!confirm(confirmation))return;
 if(btn){btn.disabled=true;btn.textContent='Giving to everyone…'}
 if(status)status.textContent='Crediting every account securely…';
 try{
  const {data,error}=await db.rpc('circleup_admin_gift_snowflakes_to_all',{p_amount:amount,p_note:note||null});
  if(error)throw error;
  if(!data?.success)throw new Error(data?.message||'The bulk gift was not completed.');
  if(status)status.textContent=`Success! ${Number(data.members_credited||0).toLocaleString()} accounts received ${Number(data.snowflakes_each||amount).toLocaleString()} snowflakes each (${Number(data.total_snowflakes||0).toLocaleString()} snowflakes total).`;
  $('adminSnowflakeAllAmount').value='';$('adminSnowflakeAllNote').value='';
 }catch(e){if(status)status.textContent=e.message||'Could not gift snowflakes to everyone.'}
 finally{if(btn){btn.disabled=false;btn.textContent='❄ Give snowflakes to everyone'}}
}

async function uploadAchievementSymbol(file){
 if(!currentUser?.id)throw new Error('Sign in again before uploading an image.');
 if(!file) return null;
 return await uploadCircleImage(file,'achievement-symbols');
}

async function adminReplaceAchievementSymbol(code,input){
 const file=input?.files?.[0];if(!file)return;
 input.disabled=true;
 let uploadedUrl=null;
 try{
  uploadedUrl=await uploadAchievementSymbol(file);
  const {error}=await db.from('circleup_achievement_catalog').update({symbol_image_url:uploadedUrl}).eq('code',code);
  if(error)throw error;
  uploadedUrl=null; // The catalog now owns this uploaded file.
  alert('Symbol image uploaded and saved.');
  try{await renderAdmin()}catch(refreshError){console.warn('Symbol saved, but the admin list could not refresh:',refreshError);alert('The image was saved. Refresh the admin dashboard to see it.')}
 }catch(e){
  if(uploadedUrl){try{const marker='/storage/v1/object/public/circleup-media/';const path=decodeURIComponent(new URL(uploadedUrl).pathname.split(marker)[1]||'');if(path)await db.storage.from('circleup-media').remove([path])}catch(_){}}
  alert('Could not upload symbol image: '+(e.message||'Unknown error'));
  input.disabled=false;input.value='';
 }
}

async function adminCreateSeasonalAchievement(){
 const name=$('seasonName')?.value.trim()||'',description=$('seasonDescription')?.value.trim()||'',icon=$('seasonIcon')?.value.trim()||'✦',symbolFile=$('seasonSymbolFile')?.files?.[0]||null,isTitle=$('seasonIsTitle')?.value==='true',rarity=$('seasonRarity')?.value||'standard',requirement=$('seasonRequirement')?.value||'posts',count=Math.max(1,Math.min(500,Number($('seasonRequirementCount')?.value)||1)),start=$('seasonStart')?.value||'',end=$('seasonEnd')?.value||'';
 if(name.length<2||!description){alert('Add a name and description first.');return}
 if(start&&end&&new Date(end)<=new Date(start)){alert('The end date must be after the start date.');return}
 const slug=name.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'').slice(0,24)||'season';
 const code='season_'+slug+'_'+Date.now().toString(36);
 const row={code,name,description,category:'milestone',icon,symbol_image_url:null,xp_reward:0,requirement_key:requirement,requirement_count:count,rarity,is_title:isTitle,sort_order:500,is_active:true,is_seasonal:true,season_start_at:start?new Date(start).toISOString():null,season_end_at:end?new Date(end).toISOString():null,admin_only:false};
 let uploadedUrl=null;try{if(symbolFile){uploadedUrl=await uploadAchievementSymbol(symbolFile);row.symbol_image_url=uploadedUrl;}const {error}=await db.from('circleup_achievement_catalog').insert(row);if(error)throw error;}catch(error){if(uploadedUrl){try{const marker='/storage/v1/object/public/circleup-media/';const path=decodeURIComponent(new URL(uploadedUrl).pathname.split(marker)[1]||'');if(path)await db.storage.from('circleup-media').remove([path])}catch(_){}}alert('Could not create seasonal item: '+error.message);return}
 alert('Seasonal '+(isTitle?'title':'badge')+' created. Your admin account has it unlocked automatically.');await renderAdmin();
}

async function adminDeleteAchievement(code,kind){
 const allowed=kind==='seasonal'?'seasonal':'admin-exclusive';
 const catalog=allowed==='seasonal'?(window.circleUpSeasonalCatalog||[]):(window.circleUpAdminOnlyCatalog||[]);
 const item=catalog.find(x=>x.code===code);if(!item)return;
 const kindLabel=item.is_title?'title':'badge';
 if(!confirm(`Permanently delete the ${kindLabel} “${item.name}”? This also removes it from members’ earned/equipped collections. This cannot be undone.`))return;
 const {error}=await db.from('circleup_achievement_catalog').delete().eq('code',code).eq(allowed==='seasonal'?'is_seasonal':'admin_only',true);
 if(error){alert('Could not delete item: '+error.message);return}
 // The database cascades earned/equipped badge rows and clears equipped title references.
 // Remove the old image object only when it belongs to CircleUp's own public media bucket.
 try{const raw=String(item.symbol_image_url||'');const marker='/storage/v1/object/public/circleup-media/';const u=new URL(raw);if(['http:','https:'].includes(u.protocol)&&u.pathname.includes(marker)){const path=decodeURIComponent(u.pathname.split(marker)[1]||'');if(path)await db.storage.from('circleup-media').remove([path]);}}catch(_){/* Catalog deletion already succeeded; an orphaned image can be cleaned up later. */}
 alert(`${item.is_title?'Title':'Badge'} deleted.`);await renderAdmin();
}

async function adminToggleSeasonalAchievement(code,active){
 const {error}=await db.from('circleup_achievement_catalog').update({is_active:!!active}).eq('code',code).eq('is_seasonal',true);
 if(error){alert('Could not update seasonal item: '+error.message);return}await renderAdmin();
}

async function adminEditSeasonalAchievement(code){
 const item=(window.circleUpSeasonalCatalog||[]).find(x=>x.code===code);if(!item)return;
 const name=prompt('Seasonal item name:',item.name);if(name===null)return;
 const description=prompt('Description:',item.description);if(description===null)return;
 const icon=prompt('Fallback badge/title icon:',item.icon||'✦');if(icon===null)return;
 const type=prompt('Type: enter badge or title:',item.is_title?'title':'badge');if(type===null)return;
 const rarity=prompt('Rarity: standard, rare, epic, or legendary:',item.rarity);if(rarity===null)return;
 const requirement=prompt('Unlock requirement: posts, comments, reels, polls, or allrounder:',item.requirement_key);if(requirement===null)return;
 const count=Number(prompt('Required amount (1–500):',String(item.requirement_count)));if(!Number.isInteger(count)||count<1||count>500){alert('Required amount must be a whole number from 1 to 500.');return}
 const startValue=item.season_start_at?new Date(item.season_start_at).toLocaleString():'';
 const endValue=item.season_end_at?new Date(item.season_end_at).toLocaleString():'';
 const start=prompt('Start date/time (local format YYYY-MM-DD HH:MM), blank for no start:',startValue);if(start===null)return;
 const end=prompt('End date/time (local format YYYY-MM-DD HH:MM), blank for no end:',endValue);if(end===null)return;
 const parseLocal=v=>{if(!v.trim())return null;const d=new Date(v.replace(' ','T'));if(Number.isNaN(d.getTime()))throw new Error('Use YYYY-MM-DD HH:MM for dates.');return d.toISOString()};
 let startISO,endISO;try{startISO=parseLocal(start);endISO=parseLocal(end)}catch(e){alert(e.message);return}
 if(startISO&&endISO&&new Date(endISO)<=new Date(startISO)){alert('The end date must be after the start date.');return}
 if(!['badge','title'].includes(type.toLowerCase())||!['standard','rare','epic','legendary'].includes(rarity.toLowerCase())||!['posts','comments','reels','polls','allrounder'].includes(requirement)){alert('Type, rarity, or requirement is not valid.');return}
 const {error}=await db.from('circleup_achievement_catalog').update({name:name.trim().slice(0,40),description:description.trim().slice(0,140),icon:(icon.trim()||'✦').slice(0,8),is_title:type.toLowerCase()==='title',rarity:rarity.toLowerCase(),requirement_key:requirement,requirement_count:count,season_start_at:startISO,season_end_at:endISO}).eq('code',code).eq('is_seasonal',true);
 if(error){alert('Could not edit seasonal item: '+error.message);return}await renderAdmin();
}

async function adminCreateEarnableTitle(){
 const name=$('customTitleName')?.value.trim()||'',description=$('customTitleDescription')?.value.trim()||'',icon=$('customTitleIcon')?.value.trim()||'✦',symbolFile=$('customTitleSymbolFile')?.files?.[0]||null,rarity=$('customTitleRarity')?.value||'standard',requirement=$('customTitleRequirement')?.value||'posts',count=Math.max(1,Math.min(500,Number($('customTitleCount')?.value)||1));
 if(name.length<2||!description){alert('Add a title name and description first.');return}
 const slug=name.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'').slice(0,24)||'title',code='custom_title_'+slug+'_'+Date.now().toString(36);
 const row={code,name:name.slice(0,40),description:description.slice(0,140),category:'milestone',icon:icon.slice(0,8),symbol_image_url:null,xp_reward:0,requirement_key:requirement,requirement_count:count,rarity,is_title:true,sort_order:650,is_active:true,is_seasonal:false,admin_only:false};
 let uploadedUrl=null;try{if(symbolFile){uploadedUrl=await uploadAchievementSymbol(symbolFile);row.symbol_image_url=uploadedUrl;}const {error}=await db.from('circleup_achievement_catalog').insert(row);if(error)throw error;}catch(error){if(uploadedUrl){try{const marker='/storage/v1/object/public/circleup-media/';const path=decodeURIComponent(new URL(uploadedUrl).pathname.split(marker)[1]||'');if(path)await db.storage.from('circleup-media').remove([path])}catch(_){}}alert('Could not create earnable title: '+error.message);return}
 alert('Earnable title created. Members can unlock it by meeting the requirement.');await renderAdmin();
}

async function adminEditCustomTitle(code){const item=(window.circleUpAchievementCatalog||[]).find(a=>a.code===code);if(!item)return;const name=prompt('Title name:',item.name);if(name===null)return;const description=prompt('Description:',item.description||'');if(description===null)return;const icon=prompt('Fallback icon / symbol:',item.icon||'✦');if(icon===null)return;const rarity=prompt('Rarity: standard, rare, epic, or legendary:',item.rarity||'standard');if(rarity===null)return;const requirement=prompt('Requirement: posts, comments, reels, polls, or allrounder:',item.requirement_key||'posts');if(requirement===null)return;const count=Number(prompt('Required amount:',String(item.requirement_count||1)));if(!name.trim()||!description.trim()||!['standard','rare','epic','legendary'].includes(rarity.trim().toLowerCase())||!['posts','comments','reels','polls','allrounder'].includes(requirement.trim().toLowerCase())||!Number.isInteger(count)||count<1||count>500){alert('Check the title details and requirement values.');return}const {error}=await db.from('circleup_achievement_catalog').update({name:name.trim().slice(0,40),description:description.trim().slice(0,140),icon:(icon.trim()||'✦').slice(0,8),rarity:rarity.trim().toLowerCase(),requirement_key:requirement.trim().toLowerCase(),requirement_count:count}).eq('code',code).eq('is_title',true).eq('admin_only',false).eq('is_seasonal',false);if(error){alert('Could not edit title: '+error.message);return}await renderAdmin();}

async function adminToggleCustomTitle(code,active){const {error}=await db.from('circleup_achievement_catalog').update({is_active:!!active}).eq('code',code).eq('is_title',true).eq('admin_only',false).eq('is_seasonal',false);if(error){alert('Could not update title: '+error.message);return}await renderAdmin();}

async function adminDeleteCustomTitle(code){const item=(window.circleUpAchievementCatalog||[]).find(a=>a.code===code);if(!item)return;if(!confirm(`Permanently delete “${item.name}”? This removes it from earned/equipped collections and cannot be undone.`))return;const {error}=await db.from('circleup_achievement_catalog').delete().eq('code',code).eq('is_title',true).eq('admin_only',false).eq('is_seasonal',false);if(error){alert('Could not delete title: '+error.message);return}if(item.symbol_image_url){try{const marker='/storage/v1/object/public/circleup-media/';const path=decodeURIComponent(new URL(item.symbol_image_url).pathname.split(marker)[1]||'');if(path)await db.storage.from('circleup-media').remove([path])}catch(_){}}alert('Title deleted.');await renderAdmin();}

async function adminCreateExclusiveTitle(){
 const name=$('adminExclusiveTitleName')?.value.trim()||'',description=$('adminExclusiveTitleDescription')?.value.trim()||'',icon=$('adminExclusiveTitleIcon')?.value.trim()||'✦',symbolFile=$('adminExclusiveTitleFile')?.files?.[0]||null,rarity=$('adminExclusiveTitleRarity')?.value||'legendary';
 if(name.length<2||!description){alert('Add a title name and description first.');return}
 const slug=name.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'').slice(0,24)||'honor';
 const code='admin_title_'+slug+'_'+Date.now().toString(36);
 const row={code,name:name.slice(0,40),description:description.slice(0,140),category:'milestone',icon:icon.slice(0,8),symbol_image_url:null,xp_reward:0,requirement_key:'admin_award',requirement_count:1,rarity,is_title:true,sort_order:950,is_active:true,is_seasonal:false,admin_only:true};
 let uploadedUrl=null;try{if(symbolFile){uploadedUrl=await uploadAchievementSymbol(symbolFile);row.symbol_image_url=uploadedUrl;}const {error}=await db.from('circleup_achievement_catalog').insert(row);if(error)throw error;}catch(error){if(uploadedUrl){try{const marker='/storage/v1/object/public/circleup-media/';const path=decodeURIComponent(new URL(uploadedUrl).pathname.split(marker)[1]||'');if(path)await db.storage.from('circleup-media').remove([path])}catch(_){}}alert('Could not create admin-exclusive title: '+error.message);return}
 alert('Admin-exclusive title created. It will not unlock from activity; you can give it to members below.');await renderAdmin();
}

async function adminToggleExclusiveTitle(code,active){const {error}=await db.from('circleup_achievement_catalog').update({is_active:!!active}).eq('code',code).eq('is_title',true).eq('admin_only',true);if(error){alert('Could not update title: '+error.message);return}await renderAdmin();}

async function adminExclusiveTitleStatus(){const box=$('adminExclusiveTitleStatus'),userId=$('adminExclusiveTitleTarget')?.value;if(!box)return;if(!userId){box.textContent='Choose a member to check their exclusive titles.';return}const {data,error}=await db.from('circleup_member_achievements').select('achievement_code').eq('user_id',userId);if(error){box.textContent='Could not load titles: '+error.message;return}const earned=new Set((data||[]).map(x=>x.achievement_code));const titles=(window.circleUpAdminOnlyCatalog||[]).filter(a=>a.is_title&&earned.has(a.code)).map(a=>a.name);box.textContent=titles.length?'Titles currently awarded: '+titles.join(' · '):'This member has no admin-exclusive titles.';}

async function adminBestowExclusiveTitle(){const userId=$('adminExclusiveTitleTarget')?.value,code=$('adminExclusiveTitleChoice')?.value;if(!userId||!code){alert('Choose both a member and a title.');return}const item=(window.circleUpAdminOnlyCatalog||[]).find(a=>a.code===code&&a.is_title);if(!item||item.is_active===false){alert('Choose an active admin-exclusive title.');return}const {error}=await db.from('circleup_member_achievements').upsert({user_id:userId,achievement_code:code},{onConflict:'user_id,achievement_code',ignoreDuplicates:true});if(error){alert('Could not give title: '+error.message);return}alert('Title awarded to member.');await adminExclusiveTitleStatus();}

async function adminRevokeExclusiveTitle(){const userId=$('adminExclusiveTitleTarget')?.value,code=$('adminExclusiveTitleChoice')?.value;if(!userId||!code){alert('Choose both a member and a title.');return}const item=(window.circleUpAdminOnlyCatalog||[]).find(a=>a.code===code&&a.is_title);if(!item){alert('Choose an admin-exclusive title.');return}if(!confirm(`Revoke “${item.name}” from this member?`))return;const {error}=await db.from('circleup_member_achievements').delete().eq('user_id',userId).eq('achievement_code',code);if(error){alert('Could not revoke title: '+error.message);return}alert('Title revoked from member.');await adminExclusiveTitleStatus();}

async function adminCreateExclusiveBadge(){
 const name=$('adminBadgeName')?.value.trim()||'',description=$('adminBadgeDescription')?.value.trim()||'',icon=$('adminBadgeIcon')?.value.trim()||'✦',symbolFile=$('adminBadgeSymbolFile')?.files?.[0]||null,rarity=$('adminBadgeRarity')?.value||'legendary',isTitle=$('adminBadgeIsTitle')?.value==='true';
 if(name.length<2||!description){alert('Add a name and description first.');return}
 const slug=name.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'').slice(0,24)||'honor';
 const code='admin_'+slug+'_'+Date.now().toString(36);
 const row={code,name:name.slice(0,40),description:description.slice(0,140),category:'milestone',icon:icon.slice(0,8),symbol_image_url:null,xp_reward:0,requirement_key:'admin_award',requirement_count:1,rarity,is_title:isTitle,sort_order:900,is_active:true,is_seasonal:false,admin_only:true};
 let uploadedUrl=null;try{if(symbolFile){uploadedUrl=await uploadAchievementSymbol(symbolFile);row.symbol_image_url=uploadedUrl;}const {error}=await db.from('circleup_achievement_catalog').insert(row);if(error)throw error;}catch(error){if(uploadedUrl){try{const marker='/storage/v1/object/public/circleup-media/';const path=decodeURIComponent(new URL(uploadedUrl).pathname.split(marker)[1]||'');if(path)await db.storage.from('circleup-media').remove([path])}catch(_){}}alert('Could not create admin-exclusive award: '+error.message);return}
 alert('Admin-exclusive '+(isTitle?'title':'badge')+' created. Admin accounts receive it automatically; members can only receive it when an admin bestows it.');await renderAdmin();
}

async function adminEditExclusiveBadge(code){
 const item=(window.circleUpAdminOnlyCatalog||[]).find(x=>x.code===code);if(!item)return;
 const name=prompt('Badge / title name:',item.name);if(name===null)return;
 const description=prompt('Badge / title description:',item.description||'');if(description===null)return;
 const icon=prompt('Fallback icon / symbol:',item.icon||'✦');if(icon===null)return;
 const rarity=prompt('Rarity: standard, rare, epic, or legendary:',item.rarity||'legendary');if(rarity===null)return;
 if(!name.trim()||!description.trim()||!['standard','rare','epic','legendary'].includes(rarity.trim().toLowerCase())){alert('Enter a name, description, and valid rarity.');return}
 const {error}=await db.from('circleup_achievement_catalog').update({name:name.trim().slice(0,40),description:description.trim().slice(0,140),icon:(icon.trim()||'✦').slice(0,8),rarity:rarity.trim().toLowerCase()}).eq('code',code).eq('admin_only',true);
 if(error){alert('Could not edit admin-exclusive award: '+error.message);return}await renderAdmin();
}

async function adminRefreshBestowStatus(){
 const box=$('adminBestowStatus'),target=$('adminBadgeTarget')?.value;if(!box)return;if(!target){box.textContent='Choose a member to see their admin-exclusive badges.';return}
 const {data,error}=await db.from('circleup_member_achievements').select('achievement_code,unlocked_at').eq('user_id',target);
 if(error){box.textContent='Could not load this member’s awards: '+error.message;return}
 const catalog=window.circleUpAdminOnlyCatalog||[],awarded=new Set((data||[]).map(x=>x.achievement_code));
 const names=catalog.filter(a=>awarded.has(a.code)).map(a=>`${a.icon||'✦'} ${a.name} (${a.is_title?'title':'badge'})`);
 box.textContent=names.length?'Currently bestowed: '+names.join(' · '):'This member has no admin-exclusive awards yet.';
}

async function adminBestowExclusiveBadge(){
 const userId=$('adminBadgeTarget')?.value,code=$('adminBadgeChoice')?.value;if(!userId||!code){alert('Choose both a member and a badge.');return}
 const item=(window.circleUpAdminOnlyCatalog||[]).find(a=>a.code===code);if(!item||item.is_active===false){alert('Choose an active admin-exclusive badge or title.');return}
 const {error}=await db.from('circleup_member_achievements').upsert({user_id:userId,achievement_code:code},{onConflict:'user_id,achievement_code',ignoreDuplicates:true});
 if(error){alert('Could not bestow award: '+error.message);return}alert((item.is_title?'Title':'Badge')+' bestowed.');await adminRefreshBestowStatus();
}

async function adminRevokeExclusiveBadge(){
 const userId=$('adminBadgeTarget')?.value,code=$('adminBadgeChoice')?.value;if(!userId||!code){alert('Choose both a member and a badge.');return}
 const item=(window.circleUpAdminOnlyCatalog||[]).find(a=>a.code===code);if(!item){alert('Choose an admin-exclusive badge or title.');return}
 if(!confirm(`Revoke the ${item.is_title?'title':'badge'} “${item.name}” from this member?`))return;
 const {error}=await db.from('circleup_member_achievements').delete().eq('user_id',userId).eq('achievement_code',code);
 if(error){alert('Could not revoke award: '+error.message);return}alert((item.is_title?'Title':'Badge')+' revoked.');await adminRefreshBestowStatus();
}

/* Content & Events reward controls. These are separate from Owner-only bulk gifts. */
async function renderContentEventsRewardControls(){
 const {data:members,error}=await db.from('profiles').select('id,display_name,username').neq('username','circleupo').order('display_name',{ascending:true}).limit(1000);
 if(error)throw new Error('Could not load members for event rewards: '+error.message);
 const options=(members||[]).map(member=>`<option value="${escapeHTML(member.id)}">${escapeHTML(member.display_name||member.username||'CircleUp member')} (@${escapeHTML(member.username||'member')})</option>`).join('');
 return `<section class="panel" id="cuContentEventRewards" style="margin:16px 0;border-color:rgba(70,205,220,.38)">
  <div class="admin-section-head"><h3>Event reward controls</h3><span>Content &amp; Events</span></div>
  <p class="admin-meta">Award Snowflakes, Easter eggs, or Halloween candy to a member after an event. Each reward is recorded in the adjustment history. These controls only add rewards; they cannot remove member balances or issue community-wide gifts.</p>
  <div class="admin-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px">
   <label>Member<select id="cuEventRewardTarget"><option value="">Choose a member…</option>${options}</select></label>
   <label>Reward type<select id="cuEventRewardKind"><option value="snowflakes">Snowflakes</option><option value="easter_eggs">Easter eggs</option><option value="halloween_candy">Halloween candy</option></select></label>
   <label>Amount<input id="cuEventRewardAmount" type="number" min="1" max="100000" step="1" placeholder="e.g. 100"></label>
   <label>Event / reason note<input id="cuEventRewardNote" maxlength="300" placeholder="Event name or reason"></label>
  </div>
  <div class="admin-actions" style="margin-top:10px"><button id="cuEventRewardSubmit" type="button" onclick="adminSaveContentEventReward()">Award reward</button></div>
  <div id="cuEventRewardStatus" class="admin-meta" role="status" aria-live="polite" style="margin-top:8px"></div>
 </section>`;
}

async function adminSaveContentEventReward(){
 const target=$('cuEventRewardTarget')?.value||'',kind=$('cuEventRewardKind')?.value||'',amount=Number($('cuEventRewardAmount')?.value),note=$('cuEventRewardNote')?.value?.trim()||'',status=$('cuEventRewardStatus'),button=$('cuEventRewardSubmit');
 if(!target){if(status)status.textContent='Choose a member first.';return}
 if(!Number.isInteger(amount)||amount<1||amount>100000){if(status)status.textContent='Enter a whole number from 1 to 100,000.';return}
 const label=kind==='snowflakes'?'Snowflakes':kind==='easter_eggs'?'Easter eggs':kind==='halloween_candy'?'Halloween candy':'';
 if(!label){if(status)status.textContent='Choose a valid reward type.';return}
 const memberLabel=$('cuEventRewardTarget')?.selectedOptions?.[0]?.textContent||'this member';
 if(!confirm(`Award ${amount.toLocaleString()} ${label} to ${memberLabel}? This adds to the member’s existing balance.`))return;
 if(button){button.disabled=true;button.textContent='Awarding…'}if(status)status.textContent='Recording event reward…';
 try{
  let data,error;
  if(kind==='snowflakes')({data,error}=await db.rpc('circleup_admin_adjust_snowflakes',{p_target_user_id:target,p_amount:amount,p_action:'gift',p_note:note||null}));
  else if(kind==='easter_eggs')({data,error}=await db.rpc('circleup_admin_gift_easter_eggs',{p_target_user_id:target,p_amount:amount,p_note:note||null}));
  else ({data,error}=await db.rpc('circleup_admin_gift_halloween_candy',{p_target_user_id:target,p_amount:amount,p_note:note||null}));
  if(error)throw error;
  if(!data?.success)throw new Error('The reward was not confirmed by CircleUp.');
  const balance=kind==='snowflakes'?data.snowflakes:kind==='easter_eggs'?data.eggs:data.candy;
  if(status)status.textContent=`Award recorded: ${amount.toLocaleString()} ${label} added. New balance: ${Number(balance||0).toLocaleString()}.`;
  $('cuEventRewardAmount').value='';$('cuEventRewardNote').value='';
 }catch(error){if(status)status.textContent='Could not award reward: '+(error?.message||'Please try again.')}
 finally{if(button){button.disabled=false;button.textContent='Award reward'}}
}
