/* CircleUp admin-communications module.
 * Classic script by design: functions share the existing authenticated app globals.
 * Authorization remains enforced by Supabase RLS/RPCs/Edge Functions.
 */

function officialInboxDismissKey(){return 'cuOfficialInboxDismissed:'+String(currentUser?.id||'admin')}

function officialInboxDismissed(){try{return JSON.parse(localStorage.getItem(officialInboxDismissKey())||'{}')||{}}catch(_){return {}}}

function officialInboxSetDismissed(personId,lastIncomingAt){const state=officialInboxDismissed();state[personId]=lastIncomingAt||new Date().toISOString();localStorage.setItem(officialInboxDismissKey(),JSON.stringify(state));}

function officialInboxClearDismissed(personId){const state=officialInboxDismissed();delete state[personId];localStorage.setItem(officialInboxDismissKey(),JSON.stringify(state));}

async function adminLoadOfficialRecipients(){
 const select=$('officialNewMessageRecipient');if(!select)return;
 select.innerHTML='<option value="">Loading members…</option>';
 const {data,error}=await db.from('profiles').select('id,display_name,username').neq('username','circleupo').order('display_name',{ascending:true}).limit(1000);
 if(error){select.innerHTML='<option value="">Could not load members</option>';const note=$('officialNewMessageNotice');if(note)note.textContent='Could not load members: '+error.message;return}
 select.innerHTML='<option value="">Choose a member…</option>'+(data||[]).map(p=>`<option value="${escapeHTML(p.id)}">${escapeHTML(p.display_name||p.username||'CircleUp member')} (@${escapeHTML(p.username||'member')})</option>`).join('');
}

async function adminSendOfficialNewMessage(){
 const select=$('officialNewMessageRecipient'),field=$('officialNewMessageBody'),button=$('officialNewMessageSend'),notice=$('officialNewMessageNotice');
 if(!select||!field||!button||!notice)return;
 const receiver_id=select.value,body=field.value.trim();
 if(!receiver_id){notice.textContent='Choose a member first.';return}
 if(!body){notice.textContent='Write a message first.';return}
 button.disabled=true;button.textContent='Sending…';notice.textContent='Sending from CircleUp Administration…';
 try{
  const result=await submitModeratedContent({action:'send-official-outbound-message',receiver_id,body});
  field.value='';notice.textContent='Message sent as CircleUp Administration.';
  await adminLoadOfficialInbox();
  await adminOpenOfficialThread(result.conversation_id,[result.conversation_id]);
 }catch(error){notice.textContent=error.message||'Could not send the official message.'}
 finally{button.disabled=false;button.textContent='Send official message'}
}

async function adminLoadOfficialInbox(showDismissed=false){
 const host=$('officialInboxThreads');if(!host)return;
 host.innerHTML='<div class="muted tiny">Loading official inbox…</div>';
 await adminLoadOfficialRecipients();
 const {data:official,error:profileError}=await db.from('profiles').select('id').eq('username','circleupo').maybeSingle();
 if(profileError){host.innerHTML=`<div class="notice error">Could not load official profile: ${escapeHTML(profileError.message)}</div>`;return}
 if(!official){host.innerHTML='<div class="muted tiny">The official account will appear here after its first message or announcement.</div>';return}
 const {data:members,error:memberError}=await db.from('conversation_members').select('conversation_id').eq('user_id',official.id);
 if(memberError){host.innerHTML=`<div class="notice error">Could not load official conversations: ${escapeHTML(memberError.message)}</div>`;return}
 const ids=[...new Set((members||[]).map(x=>x.conversation_id))];
 if(!ids.length){host.innerHTML='<div class="muted tiny">No one has messaged CircleUp Administration yet.</div>';return}
 const [{data:convs,error:convError},{data:messages,error:messageError},{data:participants,error:participantsError}]=await Promise.all([
  db.from('conversations').select('id,created_at').in('id',ids).eq('is_group',false).order('created_at',{ascending:false}),
  db.from('messages').select('id,conversation_id,sender_id,body,created_at').in('conversation_id',ids).order('created_at',{ascending:false}).limit(1000),
  db.from('conversation_members').select('conversation_id,user_id').in('conversation_id',ids).neq('user_id',official.id)
 ]);
 if(convError||messageError||participantsError){host.innerHTML=`<div class="notice error">Could not load inbox: ${escapeHTML((convError||messageError||participantsError).message)}</div>`;return}
 const memberIds=[...new Set((participants||[]).map(x=>x.user_id))];let memberMap=new Map();
 if(memberIds.length){const {data:profiles,error:profilesError}=await db.from('profiles').select('id,display_name,username').in('id',memberIds);if(profilesError){host.innerHTML=`<div class="notice error">Could not load member names: ${escapeHTML(profilesError.message)}</div>`;return}memberMap=new Map((profiles||[]).map(p=>[p.id,p]))}
 const personByConversation=new Map((participants||[]).map(x=>[x.conversation_id,x.user_id]));
 const convById=new Map((convs||[]).map(c=>[c.id,c]));
 const grouped=new Map();
 for(const c of convs||[]){const personId=personByConversation.get(c.id);if(!personId)continue;let g=grouped.get(personId);if(!g){g={personId,conversationIds:[],messages:[]};grouped.set(personId,g)}g.conversationIds.push(c.id)}
 for(const m of messages||[]){const personId=personByConversation.get(m.conversation_id);const g=grouped.get(personId);if(g)g.messages.push(m)}
 const dismissed=officialInboxDismissed();
 const rows=[...grouped.values()].map(g=>{g.messages.sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));g.latest=g.messages[g.messages.length-1];g.latestIncoming=[...g.messages].reverse().find(m=>m.sender_id!==official.id);g.latestIncomingAt=g.latestIncoming?.created_at||g.latest?.created_at||'';g.person=memberMap.get(g.personId);g.primaryConversation=(g.conversationIds||[]).sort((a,b)=>new Date(convById.get(b)?.created_at||0)-new Date(convById.get(a)?.created_at||0))[0];g.isDismissed=!!dismissed[g.personId]&&(!g.latestIncomingAt||new Date(g.latestIncomingAt)<=new Date(dismissed[g.personId]));return g}).sort((a,b)=>new Date(b.latest?.created_at||0)-new Date(a.latest?.created_at||0));
 const visible=rows.filter(g=>showDismissed||!g.isDismissed);
 host.innerHTML=`<div class="admin-actions" style="margin-bottom:10px"><button class="secondary small" onclick="adminLoadOfficialInbox(false)">Active inbox (${rows.filter(g=>!g.isDismissed).length})</button><button class="secondary small" onclick="adminLoadOfficialInbox(true)">Show dismissed (${rows.filter(g=>g.isDismissed).length})</button></div>${visible.map(g=>{const person=g.person;const idsJSON=JSON.stringify(g.conversationIds);return `<article class="admin-card" style="margin:8px 0"><div class="compose-foot"><strong>${escapeHTML(person?.display_name||'CircleUp member')} <span class="muted">@${escapeHTML(person?.username||'member')}</span></strong><span class="muted tiny">${g.latest?timeAgo(g.latest.created_at):'No messages'}</span></div><p class="admin-meta" style="white-space:pre-wrap;overflow-wrap:anywhere">${escapeHTML(g.latest?.body||'No messages yet')}</p><div class="admin-meta">${g.messages.length} message${g.messages.length===1?'':'s'} · ${g.conversationIds.length} conversation${g.conversationIds.length===1?'':'s'}${g.isDismissed?' · Dismissed':''}</div><div class="admin-actions"><button class="small" onclick='adminOpenOfficialThread(${JSON.stringify(g.primaryConversation)},${JSON.stringify(g.conversationIds)})'>Open conversation</button>${g.isDismissed?`<button class="secondary small" onclick="officialInboxClearDismissed('${g.personId}');adminLoadOfficialInbox(true)">Restore</button>`:`<button class="secondary small" onclick="officialInboxSetDismissed('${g.personId}','${escapeHTML(g.latestIncomingAt)}');adminLoadOfficialInbox(false)">Dismiss</button>`}</div></article>`}).join('')||`<div class="muted tiny">${showDismissed?'No dismissed conversations.':'No active messages. New messages from members will appear here.'}</div>`}`;
}

async function adminOpenOfficialThread(conversationId,conversationIds=[]){
 const host=$('officialInboxThread');if(!host)return;host.innerHTML='<div class="muted tiny">Loading conversation…</div>';
 const ids=[...new Set([conversationId,...(Array.isArray(conversationIds)?conversationIds:[])].filter(Boolean))];
 const {data:messages,error}=await db.from('messages').select('id,conversation_id,sender_id,body,created_at').in('conversation_id',ids).order('created_at',{ascending:true}).limit(1000);
 if(error){host.innerHTML=`<div class="notice error">Could not open conversation: ${escapeHTML(error.message)}</div>`;return}
 const senderIds=[...new Set((messages||[]).map(m=>m.sender_id))];let byId=new Map();
 if(senderIds.length){const {data:profiles,error:profileError}=await db.from('profiles').select('id,display_name,username').in('id',senderIds);if(profileError){host.innerHTML=`<div class="notice error">Could not load sender names: ${escapeHTML(profileError.message)}</div>`;return}byId=new Map((profiles||[]).map(p=>[p.id,p]))}
 const ordered=[...(messages||[])].sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));
 host.innerHTML=`<section class="admin-card"><div class="compose-foot"><strong>Conversation with ${escapeHTML((byId.get(ordered.find(m=>m.sender_id!==currentUser.id)?.sender_id)||{}).display_name||'CircleUp member')}</strong><button type="button" class="secondary small" onclick="$('officialInboxThread').innerHTML=''">Close</button></div><div class="admin-meta">Showing the combined message history for this member.</div><div style="max-height:420px;overflow:auto;display:grid;gap:8px;margin:12px 0">${ordered.map(m=>{const official=byId.get(m.sender_id)?.username==='circleupo';const who=official?'CircleUp Administration':(byId.get(m.sender_id)?.display_name||'Member');return `<div class="bubble ${official?'mine':''}" style="max-width:100%;justify-self:${official?'end':'start'}"><strong class="tiny">${escapeHTML(who)}</strong><div style="white-space:pre-wrap">${escapeHTML(m.body||'')}</div><div class="muted tiny">${escapeHTML(new Date(m.created_at).toLocaleString())}</div></div>`}).join('')||'<div class="muted tiny">No messages yet.</div>'}</div><form id="officialInboxReplyForm"><textarea id="officialInboxReplyBody" maxlength="4000" required placeholder="Reply as CircleUp Administration…"></textarea><div class="admin-actions"><button id="officialInboxReplyButton" type="submit">Send as CircleUp Administration</button></div><div id="officialInboxReplyNotice" class="admin-meta" role="status"></div></form></section>`;
 $('officialInboxReplyForm').onsubmit=async e=>{e.preventDefault();const body=$('officialInboxReplyBody').value.trim(),button=$('officialInboxReplyButton'),notice=$('officialInboxReplyNotice');if(!body)return;button.disabled=true;button.textContent='Sending…';try{await submitModeratedContent({action:'reply-official-message',conversation_id:conversationId,body});$('officialInboxReplyBody').value='';notice.textContent='Sent as CircleUp Administration.';await adminOpenOfficialThread(conversationId,ids);await adminLoadOfficialInbox()}catch(err){notice.textContent=err.message||'Could not send reply.'}finally{const b=$('officialInboxReplyButton');if(b){b.disabled=false;b.textContent='Send as CircleUp Administration'}}};
}

async function adminPublishOfficialPost(){
 const textarea=$('officialPostBody'),button=$('officialPostSubmit'),status=$('officialPostNotice');
 if(!textarea||!button||!status)return;
 const body=textarea.value.trim();
 if(!body){status.textContent='Write an announcement first.';return;}
 if(body.length>10000){status.textContent='Announcements must be 10,000 characters or fewer.';return;}
 button.disabled=true;button.textContent='Publishing…';status.textContent='Checking permissions and publishing…';
 try{
  const result=await submitModeratedContent({action:'create-official-post',body});
  textarea.value='';
  status.textContent='Published successfully. It will appear in the feed as CircleUp Administration (@circleupo).';
  if(result.warning)status.textContent+=' '+result.warning;
 }catch(error){status.textContent=error.message||'Could not publish the official announcement.';}
 finally{button.disabled=false;button.textContent='Publish as CircleUp Administration';}
}


async function renderContentEventsPublishingControls(){
 return `<section class="panel" style="margin:16px 0;border-color:rgba(39,190,218,.45)">
  <div class="admin-section-head"><h3>Official CircleUp announcements</h3><span>Content &amp; Events publishing</span></div>
  <p class="admin-meta">Publish approved announcements as CircleUp Administration (@circleupo). Your personal account will not be shown as the author.</p>
  <textarea id="officialPostBody" maxlength="10000" placeholder="Write an official CircleUp announcement…" style="width:100%;min-height:120px"></textarea>
  <div class="admin-actions" style="margin-top:10px"><button id="officialPostSubmit" onclick="adminPublishOfficialPost()">Publish as CircleUp Administration</button></div>
  <div id="officialPostNotice" class="admin-meta" role="status" aria-live="polite" style="margin-top:8px"></div>
 </section>
 ${renderHolidayAdminControl()}
 ${typeof renderContentEventsRewardControls==='function'?await renderContentEventsRewardControls():''}`;
}
