/* CircleUp admin-security module.
 * Classic script by design: functions share the existing authenticated app globals.
 * Authorization remains enforced by Supabase RLS/RPCs/Edge Functions.
 */

async function adminSetLockdown(enabled){
 const reason=($('lockdownReason')?.value||'').trim();
 if(enabled&&!confirm('Enable emergency lockdown? Members will temporarily be unable to create posts, comments, messages, stories, Reels, polls, music, videos, or games.'))return;
 if(!enabled&&!confirm('Disable emergency lockdown and allow normal activity again?'))return;
 const {data,error}=await db.functions.invoke('circleup-admin-moderation',{body:{action:'set-lockdown',enabled,reason}});
 if(error||data?.error){alert('Could not change lockdown: '+(data?.error||error.message));return}
 alert(data?.message||'System controls updated.');await adminLoadSafetyControls();
}

async function loadAdminAppeals(){const box=$('adminAppeals');if(!box)return;const {data,error}=await db.from('circleup_account_appeals').select('id,user_id,reason,status,created_at,reviewer_note').order('created_at',{ascending:false}).limit(100);if(error){box.textContent='Could not load appeals: '+error.message;return}box.innerHTML=data?.length?data.map(a=>`<article class="admin-card"><strong>${escapeHTML(a.status.toUpperCase())} · ${escapeHTML(a.user_id)}</strong><div class="admin-meta">Submitted ${new Date(a.created_at).toLocaleString()}</div><p>${escapeHTML(a.reason)}</p>${a.reviewer_note?`<p class="muted">Staff note: ${escapeHTML(a.reviewer_note)}</p>`:''}<div class="admin-actions"><button onclick="reviewAccountAppeal('${a.id}','reviewing')">Review</button><button onclick="reviewAccountAppeal('${a.id}','approved')">Approve</button><button class="danger" onclick="reviewAccountAppeal('${a.id}','denied')">Deny</button></div></article>`).join(''):'<div class="admin-empty">No account appeals have been submitted.</div>'}

async function reviewAccountAppeal(id,status){const note=prompt('Private reviewer note (optional):','')??'';const {error}=await db.from('circleup_account_appeals').update({status,reviewer_id:currentUser.id,reviewer_note:note.trim().slice(0,2000),reviewed_at:new Date().toISOString()}).eq('id',id);if(error){alert('Could not update appeal: '+error.message);return}await loadAdminAppeals()}

async function loadAdminVerificationRequests(){const box=$('adminVerificationRequests');if(!box)return;const {data,error}=await db.from('circleup_verification_requests').select('id,user_id,reason,status,created_at').order('created_at',{ascending:false}).limit(100);if(error){box.textContent='Could not load verification requests: '+error.message;return}box.innerHTML=data?.length?data.map(v=>`<article class="admin-card"><strong>${escapeHTML(v.status.toUpperCase())} · ${escapeHTML(v.user_id)}</strong><div class="admin-meta">Requested ${new Date(v.created_at).toLocaleString()}</div><p>${escapeHTML(v.reason)}</p>${v.status==='pending'?`<div class="admin-actions"><button onclick="reviewVerificationRequest('${v.id}','${v.user_id}',true)">Approve badge</button><button class="danger" onclick="reviewVerificationRequest('${v.id}','${v.user_id}',false)">Deny</button></div>`:''}</article>`).join(''):'<div class="admin-empty">No verification requests.</div>'}

async function reviewVerificationRequest(id,userId,approved){const {error:requestError}=await db.from('circleup_verification_requests').update({status:approved?'approved':'denied',reviewed_by:currentUser.id,reviewed_at:new Date().toISOString()}).eq('id',id);if(requestError){alert(requestError.message);return}if(approved){const {error:profileError}=await db.from('profiles').update({is_verified:true,verified_at:new Date().toISOString()}).eq('id',userId);if(profileError){alert('Request approved, but badge could not be applied: '+profileError.message);return}}await loadAdminVerificationRequests();alert(approved?'Verification badge approved.':'Verification request denied.')}

async function loadAdminSecurityAlerts(){const box=$('adminSecurityAlerts');if(!box)return;const {data,error}=await db.from('circleup_security_alerts').select('id,user_id,alert_type,summary,severity,created_at,acknowledged_at').order('created_at',{ascending:false}).limit(100);if(error){box.textContent='Could not load security alerts: '+error.message;return}box.innerHTML=data?.length?data.map(a=>`<article class="admin-card"><div class="compose-foot"><strong>${escapeHTML(a.severity.toUpperCase())} · ${escapeHTML(a.alert_type.replaceAll('_',' '))}</strong><span class="muted tiny">${timeAgo(a.created_at)}</span></div><p>${escapeHTML(a.summary)}</p><div class="admin-meta">Account: ${escapeHTML(a.user_id||'System')}${a.acknowledged_at?' · Acknowledged':''}</div></article>`).join(''):'<div class="admin-empty">No security alerts have been recorded.</div>'}

async function adminLoadSafetyControls(){
 const status=$('lockdownStatus'),activity=$('adminActivityLog'),deleted=$('adminDeletedPosts'),risk=$('adminRiskFlags');
 try{
  const {data:control,error:controlError}=await db.from('circleup_system_controls').select('emergency_lockdown,lockdown_reason,updated_at').eq('id',true).maybeSingle();
  if(controlError)throw controlError;
  if(status)status.innerHTML=control?.emergency_lockdown?'<span class="admin-badge suspended">LOCKDOWN ACTIVE</span> '+escapeHTML(control.lockdown_reason||'No reason supplied'):'<span class="admin-badge">NORMAL OPERATIONS</span>';
 }catch(e){if(status)status.textContent='Could not load lockdown status: '+(e.message||e)}
 try{
  const {data:logs,error}=await db.from('circleup_admin_activity').select('id,actor_id,action,target_user_id,target_type,target_id,reason,details,created_at').order('created_at',{ascending:false}).limit(100);
  if(error)throw error;
  const rows=logs||[];
  if(activity)activity.innerHTML=rows.length?rows.map(x=>`<article class="admin-card"><strong>${escapeHTML((x.action||'admin_action').replaceAll('_',' '))}</strong><div class="admin-meta">${new Date(x.created_at).toLocaleString()} · Target: ${escapeHTML(x.target_type||'item')} ${escapeHTML(x.target_id||'')}</div>${x.reason?`<p>${escapeHTML(x.reason)}</p>`:''}<div class="admin-meta">Admin ID: ${escapeHTML(x.actor_id||'system')}</div></article>`).join(''):'<div class="admin-empty">No activity has been recorded yet.</div>';
 }catch(e){if(activity)activity.innerHTML=`<div class="notice error">Could not load activity log: ${escapeHTML(e.message||e)}</div>`}
 try{
  const {data,error}=await db.functions.invoke('circleup-admin-moderation',{body:{action:'list-deleted-posts'}});
  if(error||data?.error)throw new Error(data?.error||error.message);
  const items=(data?.items||[]).filter(x=>!x.restored_at);
  if(deleted)deleted.innerHTML=items.length?items.map(x=>`<article class="admin-card"><strong>${escapeHTML((x.post_data?.body||'Media post').slice(0,180))}</strong><div class="admin-meta">Removed ${new Date(x.deleted_at).toLocaleString()} · Original post ${escapeHTML(x.original_post_id)}</div>${x.reason?`<p>${escapeHTML(x.reason)}</p>`:''}<button onclick="adminRestorePost('${x.id}')">Restore post</button></article>`).join(''):'<div class="admin-empty">No posts are waiting to be restored.</div>';
 }catch(e){if(deleted)deleted.innerHTML=`<div class="notice error">Could not load deleted posts: ${escapeHTML(e.message||e)}</div>`}
 try{
  const {data:flags,error:flagError}=await db.rpc('circleup_admin_risk_flags');
  if(flagError)throw flagError;
  if(risk)risk.innerHTML=(flags||[]).length?flags.map(x=>`<article class="admin-card"><strong>${escapeHTML(x.display_name||'Member')} @${escapeHTML(x.username||'member')}</strong><div class="admin-meta">${x.recent_reports} reports in the last 30 days · ${escapeHTML(x.risk_level)} · Manual review only</div><p>${escapeHTML(x.review_note||'Reports are not proof of a violation.')}</p></article>`).join(''):'<div class="admin-empty">No accounts currently meet the review threshold.</div>';
 }catch(e){if(risk)risk.textContent='Could not calculate review flags.'}
}

async function adminSetFeatureRestriction(userId,feature,allowed){
 const valid=['can_post','can_comment','can_message','can_share_reels','can_share_stories','can_create_polls','can_share_music','can_upload_games','can_share_videos','can_edit_bio'];
 if(!valid.includes(feature)){alert('Unknown feature setting.');return}
 try{
  const payload={user_id:userId,[feature]:!!allowed,updated_by:currentUser.id,updated_at:new Date().toISOString()};
  const {error}=await db.from('member_feature_restrictions').upsert(payload,{onConflict:'user_id'});
  if(error)throw error;
  const profile=(window.circleUpAdminProfiles||[]).find(x=>x.id===userId);
  const label=profile?'@'+profile.username:'member';
  const featureLabels={can_post:'creating posts',can_comment:'commenting',can_message:'messaging',can_share_reels:'sharing Reels',can_share_stories:'sharing Stories',can_create_polls:'creating polls',can_share_music:'sharing music',can_upload_games:'uploading games',can_share_videos:'sharing videos',can_edit_bio:'editing their bio'};
  console.info(`${featureLabels[feature]} ${allowed?'enabled for':'restricted for'} ${label}.`);
 }catch(e){alert('Could not update feature access: '+(e.message||e));renderAdmin().catch(()=>{})}
}

async function adminLoadBannedEmails(){
 const target=$('bannedEmailsList');if(!target)return;
 target.innerHTML='<div class="muted tiny">Loading banned emails…</div>';
 try{
  const {data,error}=await db.functions.invoke('circleup-ban-email',{body:{action:'list'}});
  if(error||data?.error)throw new Error(data?.error||error.message||'The email-ban service did not respond.');
  const bans=data?.bans||[];
  target.innerHTML=bans.length?bans.map(b=>`<article class="admin-card"><div class="admin-card-head"><div class="admin-card-main"><strong>${escapeHTML(b.email)}</strong><div class="admin-meta">Banned ${escapeHTML(new Date(b.created_at).toLocaleString())}${b.reason?' · '+escapeHTML(b.reason):''}</div><div class="admin-meta">${b.matched_user_id?'Existing account was found when banned.':'No existing account was found when banned.'}</div></div><button class="secondary" onclick="adminUnbanEmail('${escapeHTML(b.email)}')">Unban email</button></div></article>`).join(''):'<div class="admin-empty">No email addresses are currently banned.</div>';
 }catch(e){
  target.innerHTML=`<div class="notice error">Could not load banned emails: ${escapeHTML(e?.message||String(e))}</div><button class="secondary small" style="margin-top:8px" onclick="adminLoadBannedEmails()">Try again</button>`;
 }
}

async function adminBanEmail(){
 const input=$('banEmailInput'),reasonInput=$('banEmailReason');
 const email=(input?.value||'').trim().toLowerCase(),reason=(reasonInput?.value||'').trim();
 if(!email){alert('Enter an email address to ban.');return}
 if(reason.length<10){alert('Write at least 10 characters explaining why this email is being banned.');return}
 if(!confirm('Ban '+email+' from CircleUp? If an account already exists, it will also be blocked from signing in.'))return;
 const {data,error}=await db.functions.invoke('circleup-ban-email',{body:{action:'ban',email,reason}});
 if(error||data?.error){alert('Could not ban email: '+(data?.error||error.message));return}
 alert(data?.message||'Email banned.');input.value='';reasonInput.value='';await adminLoadBannedEmails();
}

async function adminUnbanEmail(email){
 const reason=(prompt('Why is the email ban being removed? (At least 10 characters)')||'').trim();if(reason.length<10){if(reason)alert('Please provide more detail.');return}
 if(!confirm('Remove the CircleUp email ban for '+email+'?'))return;
 const {data,error}=await db.functions.invoke('circleup-ban-email',{body:{action:'unban',email,reason}});
 if(error||data?.error){alert('Could not unban email: '+(data?.error||error.message));return}
 alert(data?.message||'Email ban removed.');await adminLoadBannedEmails();
}

async function adminLoadMessageArchive(clearSearch=false){
 const results=$('messageArchiveResults');if(!results)return;
 if(clearSearch&&$('messageArchiveSearch'))$('messageArchiveSearch').value='';
 const search=$('messageArchiveSearch')?.value?.trim()||'';
 results.innerHTML='<div class="muted tiny">Loading archived messages…</div>';
 const {data,error}=await db.rpc('admin_read_message_archive',{search_term:search||null,result_limit:200});
 if(error){results.innerHTML=`<div class="notice error">Could not load archive: ${escapeHTML(error.message)}</div>`;return}
 const payload=data||{},messages=payload.messages||[];
 results.innerHTML=`<div class="admin-meta">Showing ${messages.length} of ${Number(payload.total_matches||0)} matching archived messages. Searches and permanent deletions are logged. Delete message everywhere removes it from both the live chat and archive.</div>${messages.length?messages.map(m=>`<article class="admin-card" style="margin-top:10px"><div class="compose-foot"><strong>${escapeHTML(m.display_name||m.username||'Member')} <span class="muted">@${escapeHTML(m.username||'member')}</span></strong><span class="muted tiny">${escapeHTML(new Date(m.sent_at).toLocaleString())}</span></div><div class="admin-meta">${m.is_group?'Group chat':'Direct message'} · ${escapeHTML(m.conversation_title||m.conversation_id)} · Sender ID ${escapeHTML(m.sender_id)}</div><p style="white-space:pre-wrap;overflow-wrap:anywhere">${escapeHTML(m.body)}</p><div class="admin-meta">Archived ${escapeHTML(new Date(m.archived_at).toLocaleString())}</div><div class="admin-actions"><button class="danger" onclick="adminDeleteMessageEverywhere('${m.message_id}')">Delete message everywhere</button></div></article>`).join(''):'<div class="admin-empty">No archived messages matched that search.</div>'}<details style="margin-top:18px"><summary style="cursor:pointer;font-weight:700">Recent archive access log (${(payload.access_log||[]).length})</summary><div class="admin-meta" style="margin-top:8px">Recent administrator archive searches and deletions</div>${(payload.access_log||[]).length?(payload.access_log||[]).map(a=>`<div class="admin-card" style="margin-top:8px"><strong>${escapeHTML(a.admin_display_name||a.admin_username||'Administrator')} <span class="muted">@${escapeHTML(a.admin_username||'admin')}</span></strong><div class="admin-meta">${escapeHTML(new Date(a.accessed_at).toLocaleString())} · ${escapeHTML(a.action==='delete_everywhere'?'Permanently deleted live message + archive':a.action==='delete_archive'?'Deleted archived copy':'Viewed archive')} · ${Number(a.returned_count||0)} result(s) · ${escapeHTML(a.search_term||'Latest messages')}${a.message_id?' · Message ID '+escapeHTML(a.message_id):''}</div></div>`).join(''):'<div class="muted tiny">No archive access recorded yet.</div>'}</details>`;
}

async function adminDeleteMessageEverywhere(messageId){
 if(!messageId)return;
 if(!confirm('Permanently delete this message from the live app AND the private archive? This cannot be undone. The deletion event will be recorded in the admin access log.'))return;
 const {data,error}=await db.rpc('admin_delete_message_everywhere',{p_message_id:messageId});
 if(error){alert('Could not permanently delete message: '+error.message);return;}
 if(!data?.success){alert(data?.message||'The message could not be deleted.');return;}
 alert(data.message||'Message permanently deleted from the live app and archive.');
 await adminLoadMessageArchive();
 if(currentView==='messages'&&currentConversation)await loadMessages().catch(()=>{});
}
