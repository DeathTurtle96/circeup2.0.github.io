
Mason Irwin <masoirwi32@ncs.charter.k12.de.us>
3:58 PM (5 minutes ago)
to me

/* CircleUp Staff Operations module.
   Loaded after app.js; uses the shared authenticated app client and helpers.
   Database authorization remains enforced by existing RLS/RPC/Edge Functions.
*/
const CU_STAFF_DEPARTMENTS={
 operations:{label:'Director of Operations',teams:['moderation','account_enforcement']},
 community:{label:'Director of Community',teams:['member_support','community_development','content_events']},
 moderation:{label:'Moderation Team',parent:'operations'},
 account_enforcement:{label:'Account Enforcement Team',parent:'operations'},
 member_support:{label:'Member Support Team',parent:'community'},
 community_development:{label:'Community Development Team',parent:'community'},
 content_events:{label:'Content & Events Team',parent:'community'}
};
const CU_STAFF_POSITIONS={director:'Director',department_leader:'Department Leader',team_member:'Team Member'};
function staffDepartmentLabel(key){return CU_STAFF_DEPARTMENTS[key]?.label||key}
async function staffRequestReversal(activityId){
 const requestReason=(prompt('Explain why this action should be reversed (at least 10 characters).')||'').trim();
 if(requestReason.length<10){if(requestReason)alert('Please provide more detail.');return}
 const {data,error}=await db.functions.invoke('circleup-admin-moderation',{body:{action:'request-reversal',activityId,requestReason}});
 if(error||data?.error){alert('Could not submit reversal request: '+(data?.error||error.message));return}
 alert(data?.message||'Request sent to the Owner.');await refreshStaffAccountWorkspace();
}
async function staffReviewReversal(requestId,decision){
 const note=(prompt(decision==='approved'?'Optional note for approving this reversal:':'Why is this reversal being denied?')||'').trim();
 const {data,error}=await db.functions.invoke('circleup-admin-moderation',{body:{action:'review-reversal-request',requestId,decision,note}});
 if(error||data?.error){alert('Could not review reversal: '+(data?.error||error.message));return}
 alert(data?.message||'Reversal request reviewed.');await refreshStaffAccountWorkspace();
}
async function staffAccountAction(action,userId){
 const selectedUser=userId||document.getElementById('staffEnforceUser')?.value;
 if(!selectedUser){alert('Choose a member account first.');return}
 const duration=document.getElementById('staffEnforceDuration')?.value||'24h';
 let reason=(document.getElementById('staffEnforceReason')?.value||'').trim();
 if(reason.length<10){reason=(prompt(action==='suspend'?'Explain what the member did and which rule was broken (at least 10 characters).':'Explain why this account is being reactivated (at least 10 characters).')||'').trim();if(reason.length<10){if(reason)alert('Please provide more detail.');return}}
 const target=(window.circleUpAdminProfiles||[]).find(x=>x.id===selectedUser);
 const name=target?.display_name||target?.username||selectedUser;
 if(!confirm(action==='suspend'?`Suspend ${name} for ${duration}?`:`Reactivate ${name}?`))return;
 const {data,error}=await db.functions.invoke('circleup-admin-account',{body:{action,userId:selectedUser,reason,duration}});
 if(error||data?.error){alert('Account action failed: '+(data?.error||error.message));return}
 alert(data?.message||'Account updated.');
 await refreshStaffAccountWorkspace();
}
async function staffReviewAppeal(appealId){
 const status=document.getElementById('staffAppealStatus-'+appealId)?.value||'reviewing';
 const note=(document.getElementById('staffAppealNote-'+appealId)?.value||'').trim();
 const {data,error}=await db.functions.invoke('circleup-admin-account',{body:{action:'review-account-appeal',appealId,status,note}});
 if(error||data?.error){alert('Could not save appeal: '+(data?.error||error.message));return}
 alert(data?.message||'Appeal review saved.');
 await refreshStaffAccountWorkspace();
}
async function refreshStaffAccountWorkspace(){
 const {data:role}=await db.from('admin_roles').select('permissions').eq('user_id',currentUser.id).maybeSingle();
 if(role?.permissions?.is_owner)await renderAdmin();
 else await renderStaffPortal();
}

async function adminStaffRenderPanel(root,portalOnly=false){
 const {data:myRole}=await db.from('admin_roles').select('role,permissions').eq('user_id',currentUser.id).maybeSingle();
 const ownerMode=myRole?.role==='admin'&&myRole?.permissions?.is_owner===true;
 const [{data:assignments,error:assignError},{data:recommendations,error:recError}]=await Promise.all([
  db.from('circleup_staff_assignments').select('*').eq('active',true).order('department').order('position'),
  db.from('circleup_staff_recommendations').select('*').order('created_at',{ascending:false}).limit(100)
 ]);
 if(assignError)throw assignError;if(recError)throw recError;
 const ids=[...new Set([...(assignments||[]).map(x=>x.user_id),...(assignments||[]).map(x=>x.reports_to).filter(Boolean),...(recommendations||[]).map(x=>x.recommended_user_id),...(recommendations||[]).map(x=>x.recommended_by)])];
 const myAssignment=(assignments||[]).find(a=>a.user_id===currentUser.id);
 let profiles=[];
 if(ids.length){const {data,error}=await db.from('profiles').select('id,username,display_name').in('id',ids);if(error)throw error;profiles=data||[]}
 const profileMap=Object.fromEntries(profiles.map(p=>[p.id,p]));
 const labelFor=id=>{const p=profileMap[id];return p?`${p.display_name||p.username} (@${p.username})`:'CircleUp member'};
 let memberOptions=[];
 if(ownerMode||myAssignment?.position==='director'){const {data,error}=await db.from('profiles').select('id,username,display_name').order('username').limit(500);if(error)throw error;memberOptions=(data||[]).filter(p=>p.username!=='circleupo')}
 const active=assignments||[];
 const divisionTeams=myAssignment?.position==='director'?CU_STAFF_DEPARTMENTS[myAssignment.department]?.teams||[]:[];
 const relevant=ownerMode?active:active.filter(a=>a.user_id===currentUser.id||(myAssignment?.position==='director'&&divisionTeams.includes(a.department))||(myAssignment?.position==='department_leader'&&a.department===myAssignment.department));
 const grouped={};
 for(const a of relevant){(grouped[a.department]??=[]).push(a)}
 const teamHtml=Object.entries(grouped).map(([dept,rows])=>`<section class="panel" style="margin:10px 0"><h3>${escapeHTML(staffDepartmentLabel(dept))}</h3>${rows.map(a=>`<article class="admin-card"><div class="compose-foot"><strong>${escapeHTML(labelFor(a.user_id))}</strong><span class="admin-badge">${escapeHTML(CU_STAFF_POSITIONS[a.position])}</span></div><div class="admin-meta">Reports to: ${a.reports_to?escapeHTML(labelFor(a.reports_to)):'CircleUp Owner'} · Appointed ${new Date(a.appointed_at).toLocaleDateString()}</div>${ownerMode?`<div class="admin-actions"><button class="danger" onclick="adminStaffRemove('${a.user_id}')">Remove staff</button></div>`:''}</article>`).join('')}</section>`).join('')||'<div class="admin-empty">No active staff appointments yet.</div>';
 const ownerControls=ownerMode?`
 <section class="panel" style="margin:12px 0"><h3>Appoint or reassign staff</h3><p class="muted">Only the Owner can make appointments, promotions, transfers, and removals. Reassigning a person replaces their previous active appointment.</p>
 <div class="form-grid"><label>CircleUp member<select id="cuStaffTarget"><option value="">Choose a member</option>${memberOptions.map(p=>`<option value="${p.id}">${escapeHTML(p.display_name||p.username)} (@${escapeHTML(p.username)})</option>`).join('')}</select></label>
 <label>Department<select id="cuStaffDepartment" onchange="adminStaffRefreshPositionOptions()"><option value="operations">Director of Operations</option><option value="community">Director of Community</option><option value="moderation">Moderation Team</option><option value="account_enforcement">Account Enforcement Team</option><option value="member_support">Member Support Team</option><option value="community_development">Community Development Team</option><option value="content_events">Content & Events Team</option></select></label>
 <label>Position<select id="cuStaffPosition" onchange="adminStaffRefreshParentOptions()"></select></label>
 <label>Reports to<select id="cuStaffParent"><option value="">Owner (Director roles only)</option></select></label></div>
 <div class="admin-actions"><button onclick="adminStaffAppoint()">Save appointment</button></div><p id="cuStaffAppointStatus" class="muted tiny" aria-live="polite"></p></section>`:'';
 const recommendationForm=myAssignment?.position==='director'?`
 <section class="panel" style="margin:12px 0"><h3>Recommend a staff appointment</h3><p class="muted">Your recommendation goes to the Owner for a decision. It does not appoint anyone or change anyone’s permissions.</p>
 <div class="form-grid"><label>Member<select id="cuStaffRecTarget"><option value="">Choose a member</option>${memberOptions.length?memberOptions.map(p=>`<option value="${p.id}">${escapeHTML(p.display_name||p.username)} (@${escapeHTML(p.username)})</option>`).join(''):(profiles.filter(p=>p.id!==currentUser.id).map(p=>`<option value="${p.id}">${escapeHTML(p.display_name||p.username)} (@${escapeHTML(p.username)})</option>`).join(''))}</select></label>
 <label>Department<select id="cuStaffRecDepartment">${divisionTeams.map(d=>`<option value="${d}">${escapeHTML(staffDepartmentLabel(d))}</option>`).join('')}</select></label>
 <label>Suggested position<select id="cuStaffRecPosition"><option value="department_leader">Department Leader</option><option value="team_member">Team Member</option></select></label></div>
 <label>Why are you recommending this person?<textarea id="cuStaffRecReason" rows="3" maxlength="1000" placeholder="Describe their experience and why they fit this role."></textarea></label>
 <div class="admin-actions"><button onclick="adminStaffRecommend()">Send recommendation to Owner</button></div><p id="cuStaffRecStatus" class="muted tiny" aria-live="polite"></p></section>`:'';
 let enforcementHtml='';
 if(ownerMode||myAssignment?.department==='account_enforcement'||(myAssignment?.position==='director'&&divisionTeams.includes('account_enforcement'))){
  const {data:enforcementData,error:enforcementError}=await db.functions.invoke('circleup-admin-account',{body:{action:'list-ban-monitor-data'}});
  if(enforcementError||enforcementData?.error)throw new Error(enforcementData?.error||enforcementError.message);
  const activeSuspensions=(enforcementData?.suspensions||[]).filter(u=>!u.suspended_until||new Date(u.suspended_until).getTime()>Date.now());
  const appeals=enforcementData?.appeals||[];
  const {data:enforcementMembers,error:memberLoadError}=await db.from('profiles').select('id,username,display_name').order('username').limit(500);
  if(memberLoadError)throw memberLoadError;
  const enforcementMemberOptions=(enforcementMembers||[]).filter(m=>m.id!==currentUser.id).map(m=>`<option value="${m.id}">${escapeHTML(m.display_name||m.username)} (@${escapeHTML(m.username)})</option>`).join('');
  enforcementHtml=`<section class="panel" style="margin:12px 0"><h3>Account Enforcement Workspace</h3><p class="muted">Review account cases, issue temporary suspensions, restore eligible accounts, and process appeals. Every action requires a written reason and is recorded for Director and Owner review. Permanent suspensions, email bans, and account deletion remain Owner-controlled.</p><h4>Issue temporary suspension</h4><div class="admin-card"><label for="staffEnforceUser">Member account</label><select id="staffEnforceUser"><option value="">Choose a member…</option>${enforcementMemberOptions}</select><div class="admin-actions"><select id="staffEnforceDuration"><option value="1h">1 hour</option><option value="24h">24 hours</option><option value="7d">7 days</option><option value="30d">30 days</option></select><input id="staffEnforceReason" placeholder="Rule and evidence summary" maxlength="500"></div><button class="danger" onclick="staffAccountAction('suspend')">Issue temporary suspension</button></div><h4>Active suspensions · ${activeSuspensions.length}</h4>${activeSuspensions.length?activeSuspensions.map(u=>`<article class="admin-card"><strong>${escapeHTML(u.display_name||u.username)} (@${escapeHTML(u.username)})</strong><div class="admin-meta">Suspended ${u.suspended_until?'until '+new Date(u.suspended_until).toLocaleString():'indefinitely'}</div>${u.suspension_reason?`<p>${escapeHTML(u.suspension_reason)}</p>`:''}${u.suspended_until?`<button class="secondary" onclick="staffAccountAction('unsuspend','${u.id}')">Reactivate account</button>`:'<span class="muted tiny">Permanent suspension · Owner action required</span>'}</article>`).join(''):'<div class="admin-empty">No active suspended accounts.</div>'}<h4 style="margin-top:16px">Account appeals · ${appeals.length}</h4>${appeals.length?appeals.map(a=>`<article class="admin-card"><div class="compose-foot"><strong>Appeal · ${escapeHTML(a.status||'open')}</strong><span class="muted tiny">${new Date(a.created_at).toLocaleString()}</span></div><div class="admin-meta">Member ID: ${escapeHTML(a.user_id)}</div><p style="white-space:pre-wrap">${escapeHTML(a.reason||'No reason supplied')}</p><div class="admin-actions"><select id="staffAppealStatus-${a.id}"><option value="open" ${a.status==='open'?'selected':''}>Open</option><option value="reviewing" ${a.status==='reviewing'?'selected':''}>Reviewing</option><option value="approved" ${a.status==='approved'?'selected':''}>Approved</option><option value="denied" ${a.status==='denied'?'selected':''}>Denied</option></select><input id="staffAppealNote-${a.id}" placeholder="Review note (optional)" maxlength="1000"><button onclick="staffReviewAppeal('${a.id}')">Save appeal review</button></div></article>`).join(''):'<div class="admin-empty">No account appeals found.</div>'}</section>`;
 }
 let operationsAuditHtml='';
 const isOperationsDirector=myAssignment?.department==='operations'&&myAssignment?.position==='director';
 const isCommunityDirector=myAssignment?.department==='community'&&myAssignment?.position==='director';
 if(ownerMode||isOperationsDirector||isCommunityDirector){
  const {data:auditData,error:auditError}=await db.functions.invoke('circleup-admin-moderation',{body:{action:'list-operations-audit'}});
  if(auditError||auditData?.error)throw new Error(auditData?.error||auditError.message);
  const activityItems=auditData?.items||[];
  let reversalItems=[];
  if(ownerMode){const {data:requestData,error:requestError}=await db.functions.invoke('circleup-admin-moderation',{body:{action:'list-reversal-requests'}});if(requestError||requestData?.error)throw new Error(requestData?.error||requestError.message);reversalItems=requestData?.items||[];}
  const actionLabel=a=>({soft_delete_post:'Post removed',delete_comment:'Comment removed',restore_comment:'Comment restored',update_report_status:'Report status changed',delete_report:'Report deleted',suspend_account:'Account suspended',reactivate_account:'Account reactivated',ban_email:'Email banned',unban_email:'Email ban removed',restore_post:'Post restored',approve_reversal_request:'Reversal approved',deny_reversal_request:'Reversal denied'}[a]||String(a||'Action').replaceAll('_',' '));
  const reversalHtml=ownerMode?`<h4>Pending reversal requests · ${reversalItems.filter(x=>x.status==='pending').length}</h4>${reversalItems.filter(x=>x.status==='pending').map(x=>`<article class="admin-card"><div class="compose-foot"><strong>${escapeHTML(x.target_type==='post'?'Post removal':'Account suspension')}</strong><span class="admin-badge">PENDING</span></div><div class="admin-meta">Requested by ${escapeHTML(x.requester?.display_name||x.requester?.username||'Operations Director')} · ${new Date(x.created_at).toLocaleString()}</div><p>${escapeHTML(x.request_reason)}</p><div class="admin-actions"><button onclick="staffReviewReversal('${x.id}','approved')">Approve and reverse</button><button class="danger" onclick="staffReviewReversal('${x.id}','denied')">Deny request</button></div></article>`).join('')||'<div class="admin-empty">No pending reversal requests.</div>'}`:'';
  operationsAuditHtml=`<section class="panel" style="margin:12px 0"><h3>${isCommunityDirector?'Community division oversight':'Operations oversight'} · Activity log</h3><p class="muted">Every recorded action shows who did it, what changed, when it happened, and the reason supplied. ${isOperationsDirector?'You can request a reversal; the Owner makes the final decision.':isCommunityDirector?'This log is limited to your division. Escalate any issue needing moderation or account enforcement to Operations.':'You can review the full log and approve or deny reversal requests.'}</p><div class="admin-actions"><button class="secondary" onclick="renderAdmin()">Refresh activity</button></div>${reversalHtml}<h4>Recent actions · ${activityItems.length}</h4>${activityItems.length?activityItems.map(a=>`<article class="admin-card"><div class="compose-foot"><strong>${escapeHTML(actionLabel(a.action))}</strong><span class="muted tiny">${new Date(a.created_at).toLocaleString()}</span></div><div class="admin-meta">By ${escapeHTML(a.actor?.display_name||a.actor?.username||'Unknown staff member')} · ${escapeHTML(a.actor?.username?'@'+a.actor.username:'Staff identity')}</div><div class="admin-meta">Target: ${escapeHTML(a.target_type||'system')} · ${escapeHTML(a.target_user?.display_name||a.target_user?.username||a.target_id||'')}</div>${a.details?.content_excerpt?`<p style="white-space:pre-wrap"><strong>Content:</strong> ${escapeHTML(a.details.content_excerpt)}</p>`:''}${a.reason?`<p><strong>Reason:</strong> ${escapeHTML(a.reason)}</p>`:''}${a.details&&Object.keys(a.details).length?`<p class="muted tiny">Details: ${escapeHTML(JSON.stringify(a.details))}</p>`:''}${isOperationsDirector&&['soft_delete_post','delete_comment','suspend_account','reactivate_account','ban_email','unban_email'].includes(a.action)?`<button class="secondary" onclick="staffRequestReversal(${Number(a.id)})">Request reversal</button>`:''}</article>`).join(''):'<div class="admin-empty">No activity entries yet.</div>'}</section>`;
 }
 const recRows=ownerMode?(recommendations||[]):(recommendations||[]).filter(r=>r.recommended_by===currentUser.id);
 const recHtml=recRows.map(r=>`<article class="admin-card"><div class="compose-foot"><strong>${escapeHTML(labelFor(r.recommended_user_id))}</strong><span class="admin-badge">${escapeHTML(r.status.toUpperCase())}</span></div><div class="admin-meta">${escapeHTML(staffDepartmentLabel(r.recommended_department))} · ${escapeHTML(CU_STAFF_POSITIONS[r.recommended_position])} · Recommended by ${escapeHTML(labelFor(r.recommended_by))}</div><p style="white-space:pre-wrap">${escapeHTML(r.reason)}</p>${r.review_note?`<p class="muted tiny">Owner note: ${escapeHTML(r.review_note)}</p>`:''}${ownerMode&&r.status==='pending'?`<div class="admin-actions"><button onclick="adminStaffReview('${r.id}','approved')">Approve recommendation</button><button class="danger" onclick="adminStaffReview('${r.id}','declined')">Decline</button></div><p class="muted tiny">Approval records the recommendation only. Make the actual appointment above.</p>`:''}</article>`).join('')||'<div class="admin-empty">No staff recommendations yet.</div>';
 const CU_STAFF_GUIDES={
 operations:{title:'Director of Operations',purpose:'Keep CircleUp’s safety and staff operations organized. You coordinate the two Operations departments and report major issues to the Owner.',leader:['Check in with each department leader and review open issues.','Make sure reports and moderation cases are being handled consistently.','Review Account Enforcement recommendations before forwarding them to the Owner.','Handle staff workload and conduct concerns directly, keeping sensitive details limited to the people who need to know.','Send the Owner a concise weekly operations summary: completed work, unresolved issues, and decisions needed.'],member:['You are the senior Operations lead. Coordinate department leaders, remove blockers, and keep the Owner informed.','You may recommend staff changes, but only the Owner appoints, promotes, transfers, or removes staff.']},
 community:{title:'Director of Community',purpose:'Keep the member experience active, welcoming, and organized. You coordinate Member Support, Community Development, and Content & Events.',leader:['Check in with all three department leaders and review their progress.','Identify recurring member complaints and product improvements.','Coordinate upcoming announcements and events so they do not conflict.','Escalate safety, account, or policy issues to the Operations Director or Owner.','Send the Owner a weekly community summary with feedback, event status, and suggested improvements.'],member:['You are the senior Community lead. Coordinate department leaders, help prioritize work, and keep the Owner informed.','You may recommend staff changes, but only the Owner appoints, promotes, transfers, or removes staff.']},
 moderation:{title:'Moderation',purpose:'Help keep posts, comments, and other community content within CircleUp rules.',leader:['Review the reports queue regularly and make sure urgent reports are not overlooked.','Coordinate the moderation team and check that decisions are consistent and unbiased.','Review the blocked-word queue and dismiss false flags or mark valid flags reviewed.','Check that removed content actually violates a published rule; do not remove content over personal disagreements.','Escalate repeat or serious account concerns to Account Enforcement; do not issue bans unless separately authorized.'],member:['Review assigned reports and recent posts/comments in the moderation workspace.','Remove content only when it clearly breaks CircleUp rules and leave a private note when context is important.','Flag repeat behavior or uncertain cases for the Department Leader instead of guessing.','Never target members because of friendship, arguments, or personal opinions.']},
 account_enforcement:{title:'Account Enforcement',purpose:'Track account-level patterns and make fair, evidence-based recommendations. This department handles account case reviews and temporary suspensions; permanent bans and email bans remain Owner-controlled.',leader:['Review the suspended-account monitor and look for cases needing follow-up.','Check repeat-violation context with Moderation before recommending further action.','Keep recommendations factual: account, relevant rule, evidence, prior action, and proposed next step.','Send recommendations to the Operations Director and Owner for a decision.','You may issue or remove temporary suspensions up to 30 days. Permanent suspensions and email bans require the Owner.'],member:['Review suspended accounts, issue temporary suspensions up to 30 days, and process appeals.','Use the Account Enforcement Workspace for temporary suspensions and appeals; escalate permanent bans and email bans to the Owner.','Check that recommendations are based on documented behavior, not rumors or personal disputes.','Permanent suspensions and email bans require the Owner.']},
 member_support:{title:'Member Support',purpose:'Help members understand CircleUp and get routine account or app questions to the right place.',leader:['Organize incoming member questions and make sure each receives a response or referral.','Maintain a short list of recurring issues and send it to Community Development.','Escalate account access, safety, or moderation matters to the correct authorized team.','Make sure replies are polite, accurate, and do not promise features or outcomes that are not approved.','Review unresolved questions with your team and report recurring problems to the Community Director.'],member:['Answer basic how-to questions using current CircleUp features and approved guidance.','If you cannot solve an issue, record the problem and pass it to your Department Leader.','Never ask members for passwords, verification codes, or private account credentials.','Do not make moderation, suspension, or account-access decisions.']},
 community_development:{title:'Community Development',purpose:'Turn member feedback into practical ideas that improve CircleUp and its community.',leader:['Collect suggestions and group similar requests into clear themes.','Separate confirmed bugs from feature ideas and include steps or examples when available.','Prioritize ideas by member benefit, safety, and realistic effort.','Send a short proposal to the Community Director with the problem, suggested change, and expected benefit.','Follow up on approved improvements and tell members when a change is actually available.'],member:['Collect useful suggestions from members and note repeated problems.','Write clear bug reports with what happened, what was expected, and where it occurred.','Do not promise that an idea will be built; send proposals to your Department Leader.','Help explain approved changes in clear, neutral language.']},
 content_events:{title:'Content & Events',purpose:'Plan clear announcements and enjoyable community events that follow CircleUp rules.',leader:['Prepare an event calendar and coordinate dates with the Community Director.','Draft announcements with accurate dates, rules, eligibility, and reward details.','Check event ideas for fairness, accessibility, and age-appropriate participation.','Coordinate event helpers and make sure rewards or shop details are approved before publishing.','After each event, summarize participation, issues, and improvements for the Community Director.'],member:['Help prepare announcement drafts, event questions, and activity ideas.','Check dates, instructions, and reward details for accuracy before submitting drafts.','Help members understand event rules without changing them independently.','Do not promise prizes, Snowflakes, or shop items that have not been approved.']}
 };
 const roleGuide=myAssignment?(()=>{const guide=CU_STAFF_GUIDES[myAssignment.department];if(!guide)return '';const isLead=myAssignment.position==='director'||myAssignment.position==='department_leader';const tasks=isLead?guide.leader:guide.member;return `<section class="panel" style="margin:12px 0"><div class="eyebrow">YOUR STAFF ROLE</div><h3>${escapeHTML(guide.title)} · ${escapeHTML(CU_STAFF_POSITIONS[myAssignment.position]||myAssignment.position)}</h3><p>${escapeHTML(guide.purpose)}</p><h4>${isLead?'Your leadership responsibilities':'Your responsibilities'}</h4><ol class="muted">${tasks.map(t=>`<li style="margin:7px 0">${escapeHTML(t)}</li>`).join('')}</ol><p class="muted tiny">Complete work through the approved CircleUp tools and report progress to your direct supervisor. Staff access does not grant extra permissions beyond those shown in the app.</p></section>`})():'';
 const portal=`<details class="admin-menu" id="cuStaffManagementMenu" open><summary><span>Staff &amp; departments<span class="menu-hint">Appointments, reporting lines, and Director recommendations</span></span></summary><div class="admin-menu-body">
 ${roleGuide}
 <section class="panel"><h2>CircleUp staff structure</h2><p class="muted">Owner → Directors → Department Leaders → Team Members.</p>
 <div class="admin-card"><strong>CircleUp Owner</strong><p class="muted tiny">Final authority over every appointment, promotion, transfer, and removal.</p></div>
 <div class="admin-card"><strong>Director of Operations</strong><p class="muted tiny">Oversees Moderation and Account Enforcement.</p></div>
 <div class="admin-card"><strong>Director of Community</strong><p class="muted tiny">Oversees Member Support, Community Development, and Content &amp; Events.</p></div>
 <h3>Department responsibilities</h3><ul class="muted"><li><strong>Moderation:</strong> Reviews reports, removes posts/comments when rules are broken, processes blocked-word flags, and records reasons for moderation decisions.</li><li><strong>Account Enforcement:</strong> Reviews account cases, issues documented temporary suspensions, handles appeals, and escalates permanent bans to the Owner.</li><li><strong>Member Support:</strong> Answers routine questions, routes unresolved account problems, and tracks recurring member issues.</li><li><strong>Community Development:</strong> Collects feedback, documents bugs, prioritizes feature ideas, and submits improvement proposals.</li><li><strong>Content &amp; Events:</strong> Maintains an event calendar, drafts announcements, coordinates helpers, and reviews event results.</li></ul>
 ${active.some(a=>a.user_id===currentUser.id&&a.department==='moderation')?'<div class="admin-actions"><button onclick="renderModerationDepartmentWorkspace()">Open department workspace</button></div>':''}
 ${ownerControls}${recommendationForm}${enforcementHtml}${operationsAuditHtml}<h3>Current appointments</h3>${teamHtml}<h3>Staff recommendations ${ownerMode?'(Owner review)':''}</h3>${recHtml}</section></div></details>`;
 if(portalOnly){root.innerHTML=portal;const dept=$('cuStaffRecDepartment');if(dept)dept.value=divisionTeams[0]||''}
 else root.insertAdjacentHTML('afterbegin',portal);
 if(ownerMode){adminStaffRefreshPositionOptions()}
}
async function renderStaffTaskBoard(root,assignment){
 const ownerMode=!!assignment?.ownerMode;
 window.cuStaffTaskBoardOwnerMode=ownerMode;
 const division=ownerMode?Object.keys(CU_STAFF_JOB_KITS):assignment.position==='director'?(assignment.department==='operations'?['moderation','account_enforcement']:['member_support','community_development','content_events']):[assignment.department];
 const {data:tasks,error}=await db.from('circleup_staff_tasks').select('*').in('department',division).order('created_at',{ascending:false}).limit(150);
 if(error)throw error;
 const {data:staffRows,error:staffError}=await db.from('circleup_staff_assignments').select('user_id,department,position').eq('active',true).in('department',division);
 if(staffError)throw staffError;
 const staffIds=[...new Set((staffRows||[]).map(x=>x.user_id))];let people=[];
 if(staffIds.length){const {data,error}=await db.from('profiles').select('id,username,display_name').in('id',staffIds);if(error)throw error;people=data||[]}
 const names=Object.fromEntries(people.map(x=>[x.id,`${x.display_name||x.username} (@${x.username})`]));
 const isManager=ownerMode||assignment.position!=='team_member';
 const myDept=assignment.department||division[0];
 const rows=(tasks||[]).filter(t=>division.includes(t.department));
 const open=rows.filter(t=>!['completed','cancelled'].includes(t.status)).length;
 const assigned=rows.filter(t=>t.assigned_to===currentUser.id).length;
 const taskCards=rows.map(t=>`<article class="admin-card"><div class="compose-foot"><strong>${escapeHTML(t.title)}</strong><span class="admin-badge">${escapeHTML(t.priority.toUpperCase())}</span></div><div class="admin-meta">${escapeHTML(staffDepartmentLabel(t.department))} · Assigned to ${escapeHTML(names[t.assigned_to]||'Unassigned')} · ${new Date(t.created_at).toLocaleString()}</div>${t.description?`<p style="white-space:pre-wrap">${escapeHTML(t.description)}</p>`:''}<div class="admin-actions"><select id="staffTaskStatus-${t.id}" style="max-width:190px"><option value="open" ${t.status==='open'?'selected':''}>Open</option><option value="in_progress" ${t.status==='in_progress'?'selected':''}>In progress</option><option value="blocked" ${t.status==='blocked'?'selected':''}>Blocked</option><option value="completed" ${t.status==='completed'?'selected':''}>Completed</option><option value="cancelled" ${t.status==='cancelled'?'selected':''}>Cancelled</option></select><button onclick="staffUpdateTask('${t.id}')">Save status</button></div></article>`).join('');
 const assignOptions=isManager?(staffRows||[]).filter(a=>ownerMode||a.department===myDept||assignment.position==='director').map(a=>`<option value="${a.user_id}">${escapeHTML(names[a.user_id]||'Staff member')} · ${escapeHTML(staffDepartmentLabel(a.department))}</option>`).join(''):'';
 const deptOptions=(ownerMode||assignment.position==='director')?division.map(d=>`<option value="${d}">${escapeHTML(staffDepartmentLabel(d))}</option>`).join(''):`<option value="${myDept}">${escapeHTML(staffDepartmentLabel(myDept))}</option>`;
 const taskPanel=`<section class="panel" id="staffTaskBoard" style="margin:12px 0"><div class="admin-section-head"><h3>Department Work Queue</h3><span>${open} open · ${assigned} assigned to you</span></div><div class="admin-stats"><div class="admin-stat"><div class="stat-label">Open work</div><div class="stat-value">${open}</div></div><div class="admin-stat"><div class="stat-label">Assigned to you</div><div class="stat-value">${assigned}</div></div><div class="admin-stat"><div class="stat-label">Completed</div><div class="stat-value">${rows.filter(t=>t.status==='completed').length}</div></div></div>${isManager?`<details class="admin-menu" open><summary><span>Create and assign work<span class="menu-hint">Give your team a clear task and track its progress</span></span></summary><div class="admin-menu-body"><div class="form-grid"><label>Department<select id="staffTaskDepartment">${deptOptions}</select></label><label>Assign to<select id="staffTaskAssignee"><option value="">Assign to me</option>${assignOptions}</select></label><label>Priority<select id="staffTaskPriority"><option value="normal">Normal</option><option value="low">Low</option><option value="high">High</option><option value="urgent">Urgent</option></select></label></div><label>Task title<input id="staffTaskTitle" maxlength="140" placeholder="What needs to get done?"></label><label>Instructions<textarea id="staffTaskDescription" rows="3" maxlength="3000" placeholder="Add context, expected result, or steps…"></textarea></label><div class="admin-actions"><button onclick="staffCreateTask()">Create task</button></div><p id="staffTaskNotice" class="muted tiny" aria-live="polite"></p></div></details>`:''}<h3>Tasks</h3>${taskCards||'<div class="admin-empty">No work items yet. Department tasks will appear here.</div>'}</section>`;
 root.insertAdjacentHTML('afterbegin',taskPanel);
}
async function staffCreateTask(){
 const department=$('staffTaskDepartment')?.value,title=$('staffTaskTitle')?.value?.trim()||'',description=$('staffTaskDescription')?.value?.trim()||'',assigned=$('staffTaskAssignee')?.value||null,priority=$('staffTaskPriority')?.value||'normal',notice=$('staffTaskNotice');
 if(title.length<3){if(notice)notice.textContent='Enter a task title with at least 3 characters.';return}
 if(notice)notice.textContent='Creating task…';
 const {data,error}=await db.rpc('circleup_staff_task_create',{p_department:department,p_title:title,p_description:description,p_assigned_to:assigned,p_priority:priority,p_due_at:null});
 if(error){if(notice)notice.textContent=error.message;return}if(!data?.success){if(notice)notice.textContent='The task was not saved.';return}if(window.cuStaffTaskBoardOwnerMode)await renderAdmin();else await renderStaffPortal();
}
async function staffUpdateTask(id){
 const status=$('staffTaskStatus-'+id)?.value;if(!status)return;
 const {data,error}=await db.rpc('circleup_staff_task_update',{p_task_id:id,p_status:status,p_note:null});
 if(error){alert('Could not update task: '+error.message);return}if(!data?.success){alert('The task update was not confirmed.');return}if(window.cuStaffTaskBoardOwnerMode)await renderAdmin();else await renderStaffPortal();
}

let cuStaffChatTarget = null;
let cuStaffMessengerRealtime = null;
let cuStaffMessengerOwnerMode = false;
let cuStaffMessageLimit = 500;
async function loadOlderStaffMessages(){cuStaffMessageLimit+=500;const panel=document.getElementById('cuStaffMessenger'),root=cuStaffMessengerOwnerMode?panel?.closest('.cu-admin-page'):document.getElementById('viewContent');if(!root)return;try{await renderStaffMessenger(root,null,cuStaffMessengerOwnerMode);const thread=document.getElementById('cuStaffMessageThread');if(thread)thread.scrollTop=0;}catch(error){console.error(error);const status=document.getElementById('cuStaffMessageStatus');if(status)status.textContent=error.message||'Could not load older messages.';}}
async function renderStaffMessenger(root,assignment,ownerMode=false){
 cuStaffMessengerOwnerMode=!!ownerMode;
 const {data:directory,error:directoryError}=await db.rpc('circleup_staff_get_directory');
 if(directoryError){root.insertAdjacentHTML('afterbegin',`<section class="panel"><h3>Staff Messages</h3><p class="notice error">Could not load the staff directory: ${escapeHTML(directoryError.message)}</p></section>`);return}
 const people=(directory||[]).filter(p=>p.user_id!==currentUser.id);
 const {data:messages,error:messageError}=await db.from('circleup_staff_messages').select('id,sender_id,receiver_id,body,sender_name,sender_job,sender_department,created_at,read_at').or(`sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`).order('created_at',{ascending:false}).range(0,cuStaffMessageLimit-1);
 if(messageError){root.insertAdjacentHTML('afterbegin',`<section class="panel"><h3>Staff Messages</h3><p class="notice error">Could not load staff messages: ${escapeHTML(messageError.message)}</p></section>`);return}
 const messageRows=(messages||[]).slice().reverse();
 if(!people.some(p=>p.user_id===cuStaffChatTarget)){
  const last=messageRows[messageRows.length-1];
  cuStaffChatTarget=last?(last.sender_id===currentUser.id?last.receiver_id:last.sender_id):(people[0]?.user_id||null);
 }
 const target=people.find(p=>p.user_id===cuStaffChatTarget)||null;
 const selectedMessages=target?messageRows.filter(m=>(m.sender_id===currentUser.id&&m.receiver_id===target.user_id)||(m.sender_id===target.user_id&&m.receiver_id===currentUser.id)):[];
 const peopleHtml=people.map(p=>{
  const latest=[...messageRows].reverse().find(m=>(m.sender_id===currentUser.id&&m.receiver_id===p.user_id)||(m.sender_id===p.user_id&&m.receiver_id===currentUser.id));
  return `<button type="button" class="staff-messenger-person ${p.user_id===cuStaffChatTarget?'active':''}" onclick="openStaffChat('${p.user_id}')"><strong>${escapeHTML(p.job_title)} — ${escapeHTML(p.display_name)}</strong><span>${latest?escapeHTML(latest.body.slice(0,54))+(latest.body.length>54?'…':''):'Start a private staff chat'}</span></button>`;
 }).join('');
 const threadHtml=(messageRows.length>=cuStaffMessageLimit?'<button type="button" class="secondary small" onclick="loadOlderStaffMessages()">Load older messages</button>':'')+(selectedMessages.length?selectedMessages.map(m=>`<div class="staff-messenger-bubble ${m.sender_id===currentUser.id?'mine':''}"><span class="staff-sender">${escapeHTML(m.sender_job)} — ${escapeHTML(m.sender_name)}</span>${escapeHTML(m.body)}<div class="muted tiny" style="text-align:right;margin-top:5px">${new Date(m.created_at).toLocaleString()}</div></div>`).join(''):'<div class="empty">No messages yet. Start the conversation with a staff-only message.</div>');
 const panel=`<section class="panel" id="cuStaffMessenger" style="margin:12px 0"><div class="compose-foot"><div><h3 style="margin:0">Staff Messages</h3><span class="muted tiny">Private internal conversations · staff identity only</span></div><button class="secondary small" type="button" onclick="refreshStaffMessenger()">↻ Refresh</button></div><p class="muted tiny">Your messages appear under your appointed job title and display name. Personal usernames and public profiles are not shown in this inbox.</p><div class="staff-messenger-layout"><div class="staff-messenger-people">${peopleHtml||'<div class="muted tiny">No other active staff members are available yet.</div>'}</div><div class="staff-messenger-chat">${target?`<div style="padding:8px 4px;border-bottom:1px solid var(--line)"><strong>${escapeHTML(target.job_title)} — ${escapeHTML(target.display_name)}</strong><div class="muted tiny">Internal staff conversation</div></div>`:'<div class="muted">Choose an active staff member to begin.</div>'}<div class="staff-messenger-thread" id="cuStaffMessageThread">${threadHtml}</div>${target?`<form class="staff-messenger-compose" onsubmit="sendStaffMessage(event,'${target.user_id}')"><textarea id="cuStaffMessageBody" maxlength="4000" rows="2" placeholder="Write an internal staff message…" required></textarea><button type="submit">Send</button></form>`:''}<p id="cuStaffMessageStatus" class="muted tiny" aria-live="polite"></p></div></div></section>`;
 const oldPanel=document.getElementById('cuStaffMessenger');if(oldPanel)oldPanel.remove();
 root.insertAdjacentHTML('afterbegin',panel);
 const thread=document.getElementById('cuStaffMessageThread');if(thread)thread.scrollTop=thread.scrollHeight;
 // Realtime is filtered by the table's SELECT RLS policy, so each staff
 // member only receives events for messages they are allowed to read.
 if(!cuStaffMessengerRealtime){
  cuStaffMessengerRealtime=db.channel('circleup-staff-private-chat-live')
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'circleup_staff_messages'},()=>{refreshStaffMessenger();})
   .subscribe();
 }
}
function refreshStaffMessenger(){if(cuStaffMessengerOwnerMode){const panel=document.getElementById('cuStaffMessenger');const root=panel?.closest('.cu-admin-page');if(!root){console.warn('Staff messenger is not mounted in an Owner workspace pane.');return;}renderStaffMessenger(root,null,true).catch(e=>{console.error(e);const status=document.getElementById('cuStaffMessageStatus');if(status)status.textContent=e.message||'Could not refresh staff messages.';});}else{renderStaffPortal().catch(e=>alert(e.message||'Could not refresh staff portal.'));}}
function openStaffChat(userId){cuStaffChatTarget=userId;refreshStaffMessenger();}
async function sendStaffMessage(event,receiverId){
 event.preventDefault();const field=document.getElementById('cuStaffMessageBody'),status=document.getElementById('cuStaffMessageStatus');const body=field?.value?.trim()||'';
 if(!body)return;if(status)status.textContent='Sending…';
 try{
  const {data,error}=await db.rpc('circleup_staff_send_message',{p_receiver_id:receiverId,p_body:body});
  if(error)throw error;if(!data?.success)throw new Error('The message was not confirmed as saved.');
  cuStaffChatTarget=receiverId;
  if(cuStaffMessengerOwnerMode){const panel=document.getElementById('cuStaffMessenger');const root=panel?.closest('.cu-admin-page');if(!root)throw new Error('The staff messenger workspace is unavailable.');await renderStaffMessenger(root,null,true);}
  else await renderStaffPortal();
 }catch(error){console.error('Staff message send failed:',error);const liveStatus=document.getElementById('cuStaffMessageStatus');if(liveStatus)liveStatus.textContent='Message not sent: '+(error?.message||'Please try again.');}
}

let cuStaffGroupDepartment = null;
let cuStaffGroupAssignment = null;
let cuStaffGroupOwnerMode = false;
let cuStaffGroupRealtime = null;
let cuStaffGroupRenderSequence = 0;
let cuStaffGroupMessages = [];
let cuStaffGroupMessageLimit = 500;
async function loadOlderStaffDepartmentMessages(){cuStaffGroupMessageLimit+=500;await refreshStaffDepartmentChats();const thread=document.getElementById('cuStaffDepartmentChatThread');if(thread)thread.scrollTop=0;}
const cuStaffDepartments = {
 moderation:'Moderation', account_enforcement:'Account Enforcement',
 member_support:'Member Support', community_development:'Community Development', content_events:'Content & Events'
};
function staffGroupDepartments(assignment,isOwner){
 if(isOwner)return Object.keys(cuStaffDepartments);
 if(!assignment)return [];
 if(assignment.position==='director'&&assignment.department==='operations')return ['moderation','account_enforcement'];
 if(assignment.position==='director'&&assignment.department==='community')return ['member_support','community_development','content_events'];
 return Object.prototype.hasOwnProperty.call(cuStaffDepartments,assignment.department)?[assignment.department]:[];
}
async function renderStaffDepartmentChats(root,assignment=null,ownerMode=false){
 const renderSequence=++cuStaffGroupRenderSequence;
 cuStaffGroupAssignment=assignment;cuStaffGroupOwnerMode=!!ownerMode;
 let isOwner=!!ownerMode;
 if(!isOwner){const {data:role}=await db.from('admin_roles').select('permissions').eq('user_id',currentUser.id).maybeSingle();isOwner=role?.permissions?.is_owner===true;}
 const departments=staffGroupDepartments(assignment,isOwner);
 if(!departments.length){const old=document.getElementById('cuStaffDepartmentChats');if(old)old.remove();return;}
 if(!departments.includes(cuStaffGroupDepartment))cuStaffGroupDepartment=departments[0];
 const {data:messages,error}=await db.from('circleup_staff_department_messages').select('id,department,sender_id,sender_name,sender_job,body,created_at').in('department',departments).order('created_at',{ascending:false}).range(0,cuStaffGroupMessageLimit-1);
 if(renderSequence!==cuStaffGroupRenderSequence||!root?.isConnected)return;
 const old=document.getElementById('cuStaffDepartmentChats');if(old)old.remove();
 if(error){root.insertAdjacentHTML('afterbegin',`<section class="panel" id="cuStaffDepartmentChats"><h3>Department Group Chats</h3><p class="notice error">Could not load department messages: ${escapeHTML(error.message)}</p></section>`);return;}
 const rows=(messages||[]).reverse();cuStaffGroupMessages=rows;const active=cuStaffGroupDepartment;
 const tabs=departments.map(d=>`<button type="button" data-department="${d}" class="cu-dept-chat-tab ${d===active?'active':''}" onclick="selectStaffDepartmentChat('${d}')">${escapeHTML(cuStaffDepartments[d])}</button>`).join('');
 const thread=(messages||[]).length>=cuStaffGroupMessageLimit?'<button type="button" class="secondary small" onclick="loadOlderStaffDepartmentMessages()">Load older department messages</button>':'';
 const departmentRows=rows.filter(m=>m.department===active);const threadHtml=thread+(departmentRows.length?departmentRows.map(m=>`<div class="cu-dept-chat-bubble ${m.sender_id===currentUser.id?'mine':''}"><span class="staff-sender">${escapeHTML(m.sender_job||'Staff member')} — ${escapeHTML(m.sender_name||'Staff member')}</span>${escapeHTML(m.body)}<div class="muted tiny" style="text-align:right;margin-top:5px">${new Date(m.created_at).toLocaleString()}</div></div>`).join(''):'<div class="empty">No messages in this department yet. Start the conversation.</div>');
 const panel=`<section class="panel" id="cuStaffDepartmentChats" style="margin:12px 0"><div class="compose-foot"><div><h3 style="margin:0">Department Group Chats</h3><span class="muted tiny">Shared staff rooms · your department access controls who can read and send</span></div><button type="button" class="secondary small" onclick="refreshStaffDepartmentChats()">↻ Refresh</button></div><div class="cu-dept-chat-tabs">${tabs}</div><div class="compose-foot" style="border-bottom:1px solid var(--line);padding-bottom:8px"><strong id="cuStaffDepartmentChatTitle">${escapeHTML(cuStaffDepartments[active])} Department</strong><span class="muted tiny" id="cuStaffDepartmentChatCount">${rows.filter(m=>m.department===active).length} loaded messages</span></div><div class="cu-dept-chat-thread" id="cuStaffDepartmentChatThread">${threadHtml}</div><form class="cu-dept-chat-compose" onsubmit="sendStaffDepartmentMessage(event)"><textarea id="cuStaffDepartmentChatBody" maxlength="4000" rows="2" placeholder="Message the ${escapeHTML(cuStaffDepartments[active])} department…" required></textarea><button type="submit">Send to department</button></form><p id="cuStaffDepartmentChatStatus" class="muted tiny" aria-live="polite"></p></section>`;
 root.insertAdjacentHTML('afterbegin',panel);
 const threadEl=document.getElementById('cuStaffDepartmentChatThread');if(threadEl)threadEl.scrollTop=threadEl.scrollHeight;
 if(!cuStaffGroupRealtime){cuStaffGroupRealtime=db.channel('circleup-staff-department-chat-live').on('postgres_changes',{event:'INSERT',schema:'public',table:'circleup_staff_department_messages'},()=>{refreshStaffDepartmentChats();}).subscribe();}
}
function refreshStaffDepartmentChats(){const panel=document.getElementById('cuStaffDepartmentChats');const root=cuStaffGroupOwnerMode?panel?.closest('.cu-admin-page'):document.getElementById('viewContent');if(!root){console.warn('Department chat workspace is not mounted.');return Promise.resolve();}return renderStaffDepartmentChats(root,cuStaffGroupAssignment,cuStaffGroupOwnerMode).catch(e=>{console.error('Could not refresh department group chat:',e);const status=document.getElementById('cuStaffDepartmentChatStatus');if(status)status.textContent=e.message||'Could not refresh department messages.';});}
function selectStaffDepartmentChat(department){
 const allowed=staffGroupDepartments(cuStaffGroupAssignment,cuStaffGroupOwnerMode||cuStaffGroupOwnerMode===true);
 if(!allowed.includes(department))return;
 cuStaffGroupDepartment=department;
 const panel=document.getElementById('cuStaffDepartmentChats');if(!panel)return;
 panel.querySelectorAll('.cu-dept-chat-tab').forEach(button=>button.classList.toggle('active',button.dataset.department===department));
 const title=document.getElementById('cuStaffDepartmentChatTitle');if(title)title.textContent=(cuStaffDepartments[department]||'Department')+' Department';
 const rows=cuStaffGroupMessages.filter(message=>message.department===department);
 const count=document.getElementById('cuStaffDepartmentChatCount');if(count)count.textContent=rows.length+' loaded messages';
 const thread=document.getElementById('cuStaffDepartmentChatThread');
 if(thread){thread.innerHTML=(cuStaffGroupMessages.length>=cuStaffGroupMessageLimit?'<button type="button" class="secondary small" onclick="loadOlderStaffDepartmentMessages()">Load older department messages</button>':'')+(rows.map(m=>`<div class="cu-dept-chat-bubble ${m.sender_id===currentUser.id?'mine':''}"><span class="staff-sender">${escapeHTML(m.sender_job||'Staff member')} — ${escapeHTML(m.sender_name||'Staff member')}</span>${escapeHTML(m.body)}<div class="muted tiny" style="text-align:right;margin-top:5px">${new Date(m.created_at).toLocaleString()}</div></div>`).join('')||'<div class="empty">No messages in this department yet. Start the conversation.</div>');thread.scrollTop=thread.scrollHeight;}
 const field=document.getElementById('cuStaffDepartmentChatBody');if(field)field.placeholder='Message the '+(cuStaffDepartments[department]||'department')+' department…';
 const status=document.getElementById('cuStaffDepartmentChatStatus');if(status)status.textContent='';
}
async function sendStaffDepartmentMessage(event){
 event.preventDefault();const field=document.getElementById('cuStaffDepartmentChatBody'),status=document.getElementById('cuStaffDepartmentChatStatus'),body=field?.value?.trim()||'';
 if(!body)return;if(status)status.textContent='Sending…';
 try{
  const {data,error}=await db.rpc('circleup_staff_send_department_message',{p_department:cuStaffGroupDepartment,p_body:body});
  if(error)throw error;
  if(!data?.success||!data?.message_id)throw new Error('The server did not confirm that the department message was saved.');
  if(field)field.value='';if(status)status.textContent='Message saved.';
  await refreshStaffDepartmentChats();
 }catch(error){console.error('Department message send failed:',error);const liveStatus=document.getElementById('cuStaffDepartmentChatStatus');if(liveStatus)liveStatus.textContent='Message not saved: '+(error?.message||'Please try again.');}
}


const CU_STAFF_JOB_KITS={
moderation:{title:'Moderation Operations',purpose:'Keep discussions safe and respectful.',tools:['Review reports and identify the exact content involved.','Check full context and applicable community rules before acting.','Use moderation controls only when the rule violation is clear.','Review blocked-word flags and distinguish harmful context from harmless use.','Record a factual reason and escalate uncertain or serious cases.'],quick:[['Review reported content','Review the report, check context, and recommend an appropriate action.'],['Check blocked-word queue','Review flagged terms in context and record whether each flag is valid.'],['Escalate a difficult case','Summarize the concern, evidence, and help needed for a department leader.']]},
account_enforcement:{title:'Account Enforcement Operations',purpose:'Review account cases, issue temporary suspensions up to 30 days, and process appeals. Permanent bans and email bans remain Owner-controlled.',tools:['Review the suspension and appeal monitor for new cases.','Check reasons, dates, and case history for completeness.','Look for repeat patterns without assuming guilt from a report alone.','Issue temporary suspensions up to 30 days when documented evidence supports action.','Review appeals and record a clear decision note; escalate permanent bans and email bans to the Owner.'],quick:[['Review an account case','Check case facts, dates, history, and missing information.'],['Issue a temporary suspension','Use the Account Enforcement Workspace to issue a 1-hour, 24-hour, 7-day, or 30-day suspension with a documented reason.'],['Follow up on an appeal','Review the appeal and save its status and reviewer note.']]},
member_support:{title:'Member Support Operations',purpose:'Help members solve account and app problems while protecting their privacy.',tools:['Understand the member request and identify the actual problem.','Never ask for passwords, login codes, or other secrets.','Check whether the issue is already a known bug.','Create a task with reproduction steps and expected result when technical help is needed.','Give the member a clear update and close the loop.'],quick:[['Open a member support case','Record the issue, expected behavior, actual behavior, and next step.'],['Escalate a technical problem','Create a reproducible issue summary for Community Development.'],['Follow up with a member','Record the update needed and what counts as resolved.']]},
community_development:{title:'Community Development Operations',purpose:'Turn member ideas and app problems into clear improvements.',tools:['Collect suggestions and bug reports from members and support staff.','For bugs, record steps, expected behavior, actual behavior, and device/browser if relevant.','Separate confirmed defects from feature ideas and duplicates.','Prioritize by impact and number of members affected.','Test completed fixes before marking work complete.'],quick:[['Log a bug report','Record reproduction steps, expected result, actual result, and impact.'],['Evaluate a feature idea','Describe the member need, proposed behavior, and possible downsides.'],['Verify a completed fix','Test the original steps and record pass or fail.']]},
content_events:{title:'Content & Events Operations',purpose:'Plan clear announcements and enjoyable community events.',tools:['Maintain an event plan with purpose, audience, dates, rules, and owner.','Proofread announcements and verify dates, links, and eligibility.','Coordinate artwork, prizes, game settings, and moderation coverage.','Test event flows before public launch.','After the event, record participation, issues, and improvements.'],quick:[['Draft an announcement','Create a review task with draft text, audience, and planned publish date.'],['Plan a community event','Record goal, schedule, rules, rewards, staffing, and backup plan.'],['Prepare an event review','Summarize participation, feedback, issues, and improvements.']]}
};
function staffJobChecklistHTML(items){return `<ol class="cu-role-duties">${items.map(item=>`<li>${escapeHTML(item)}</li>`).join('')}</ol>`}
async function renderStaffJobWorkbench(root,assignment,ownerMode=false){
 window.cuStaffWorkbenchOwnerMode=!!ownerMode;
 if(ownerMode){
  const departments=Object.keys(CU_STAFF_JOB_KITS);
  const [{data:assignments,error:staffError},{data:tasks,error:taskError}]=await Promise.all([
   db.from('circleup_staff_assignments').select('department,position,user_id').eq('active',true).in('department',departments),
   db.from('circleup_staff_tasks').select('department,status,priority').in('department',departments).order('created_at',{ascending:false}).limit(300)
  ]);
  if(staffError||taskError)throw new Error(staffError?.message||taskError?.message||'Could not load department oversight data.');
  const cards=departments.map(d=>{
   const kit=CU_STAFF_JOB_KITS[d],team=(assignments||[]).filter(a=>a.department===d),work=(tasks||[]).filter(t=>t.department===d);
   const open=work.filter(t=>!['completed','cancelled'].includes(t.status)).length;
   const urgent=work.filter(t=>['urgent','high'].includes(t.priority)&&!['completed','cancelled'].includes(t.status)).length;
   return `<article class="admin-card cu-owner-dept"><div class="admin-section-head"><h3>${escapeHTML(kit.title)}</h3><span class="admin-badge">${team.length} active staff</span></div><p>${escapeHTML(kit.purpose)}</p><div class="admin-stats"><div class="admin-stat"><div class="stat-label">Open tasks</div><div class="stat-value">${open}</div></div><div class="admin-stat"><div class="stat-label">High priority</div><div class="stat-value">${urgent}</div></div><div class="admin-stat"><div class="stat-label">Completed</div><div class="stat-value">${work.filter(t=>t.status==='completed').length}</div></div></div></article>`;
  }).join('');
  root.insertAdjacentHTML('afterbegin',`<section class="panel" id="staffJobWorkbench"><div class="admin-eyebrow">Executive oversight</div><h2 style="margin:3px 0 8px">Owner Command Overview</h2><p class="muted">You oversee the organization; department leaders and team members handle routine execution. This page is for monitoring workload, spotting urgent issues, and stepping in only when a matter needs Owner authority.</p><div class="admin-stats"><div class="admin-stat"><div class="stat-label">Active staff</div><div class="stat-value">${(assignments||[]).length}</div></div><div class="admin-stat"><div class="stat-label">Open work</div><div class="stat-value">${(tasks||[]).filter(t=>!['completed','cancelled'].includes(t.status)).length}</div></div><div class="admin-stat"><div class="stat-label">Urgent / high priority</div><div class="stat-value">${(tasks||[]).filter(t=>['urgent','high'].includes(t.priority)&&!['completed','cancelled'].includes(t.status)).length}</div></div></div><h3>Department health</h3><div class="cu-owner-dept-grid">${cards}</div><p class="muted tiny">No employee checklists appear on the Owner page. Review the activity log, reversal requests, enforcement escalations, and work queue when oversight is needed.</p></section>`);
  return;
 }
 const director=assignment?.position==='director',leader=assignment?.position==='department_leader';
 let depts=director?(CU_STAFF_DEPARTMENTS[assignment.department]?.teams||[]):[assignment.department];
 depts=depts.filter(d=>CU_STAFF_JOB_KITS[d]);if(!depts.length)return;
 const heading=director?'Director Division Overview':leader?'Department Leader Workbench':'Your Department Workbench';
 const intro=director?'Monitor your division, clear blockers, review workload, and make sure department leaders are equipped to run daily operations.':leader?'Organize your department, assign work, support team members, and escalate matters outside your authority.':'Use these role duties as a guide. Complete actual work through the Department Work Queue and the tools provided for your branch.';
 const cards=depts.map(d=>{const k=CU_STAFF_JOB_KITS[d];const actions=k.quick.map(q=>`<button type="button" class="secondary small" style="margin:4px 6px 4px 0" onclick="staffCreateQuickJobTask('${d}',${escapeHTML(JSON.stringify(q[0]))},${escapeHTML(JSON.stringify(q[1]))})">＋ Create task: ${escapeHTML(q[0])}</button>`).join('');return `<article class="admin-card" style="margin:10px 0"><div class="admin-section-head"><h3>${escapeHTML(k.title)}</h3><span class="admin-badge">${escapeHTML(staffDepartmentLabel(d))}</span></div><p>${escapeHTML(k.purpose)}</p><h4>Role duties</h4>${staffJobChecklistHTML(k.tools)}<div style="margin-top:10px"><strong>Task shortcuts</strong><div>${actions}</div></div></article>`}).join('');
 root.insertAdjacentHTML('afterbegin',`<section class="panel" id="staffJobWorkbench"><div class="admin-section-head"><div><div class="admin-eyebrow">Role-specific workspace</div><h2 style="margin:3px 0">${escapeHTML(heading)}</h2></div><span class="admin-badge">${director?'DIRECTOR':leader?'DEPARTMENT LEADER':'TEAM MEMBER'}</span></div><p>${escapeHTML(intro)}</p>${cards}<p class="muted tiny">Role duties are reference guidance, not fake interactive checkboxes. Use Task shortcuts to create tracked work items, or use the branch workspace above to take direct actions.</p></section>`);
}
async function staffCreateQuickJobTask(department,title,description){try{const {data,error}=await db.rpc('circleup_staff_task_create',{p_department:department,p_title:title,p_description:description,p_assigned_to:currentUser.id,p_priority:'normal',p_due_at:null});if(error)throw error;if(!data?.success)throw new Error(data?.message||'Task was not saved.');if(window.cuStaffWorkbenchOwnerMode)await renderAdmin();else await renderStaffPortal();}catch(e){alert('Could not create task: '+(e.message||e));}}

async function renderStaffPortal(){
 const root=$('viewContent');root.innerHTML='<section class="panel empty">Loading your department dashboard…</section>';
 const {data:assignment,error}=await db.from('circleup_staff_assignments').select('id,department,position,reports_to').eq('user_id',currentUser.id).eq('active',true).maybeSingle();
 if(error)throw error;
 if(!assignment){root.innerHTML='<section class="panel empty"><strong>Staff access required</strong><p>You do not have an active CircleUp staff appointment.</p></section>';return}
 if(assignment.department==='moderation'){
   await renderModerationDepartmentWorkspace();
   await adminStaffRenderPanel(root,false);
 }else{
   await adminStaffRenderPanel(root,true);
   if(assignment.position==='director'&&assignment.department==='operations'){
     await renderModerationDepartmentWorkspace(true);
   }
 }
 if(assignment.department==='content_events'||(assignment.department==='community'&&assignment.position==='director')){
   root.insertAdjacentHTML('beforeend',await renderContentEventsPublishingControls());
 }
 await renderStaffMessenger(root,assignment);
 await renderStaffDepartmentChats(root,assignment,false);
 await renderStaffJobWorkbench(root,assignment,false);
 await renderStaffTaskBoard(root,assignment);
}
function adminStaffRefreshPositionOptions(){
 const dept=$('cuStaffDepartment'),pos=$('cuStaffPosition');if(!dept||!pos)return;
 const isDirector=['operations','community'].includes(dept.value);
 pos.innerHTML=isDirector?'<option value="director">Director</option>':'<option value="department_leader">Department Leader</option><option value="team_member">Team Member</option>';
 adminStaffRefreshParentOptions();
}
async function adminStaffRefreshParentOptions(){
 const dept=$('cuStaffDepartment')?.value,pos=$('cuStaffPosition')?.value,parent=$('cuStaffParent');if(!dept||!pos||!parent)return;
 const {data,error}=await db.from('circleup_staff_assignments').select('user_id,department,position').eq('active',true);
 if(error){parent.innerHTML='<option value="">Could not load reporting lines</option>';return}
 let rows=[];
 if(pos==='department_leader')rows=(data||[]).filter(a=>a.position==='director'&&((a.department==='operations'&&['moderation','account_enforcement'].includes(dept))||(a.department==='community'&&['member_support','community_development','content_events'].includes(dept))));
 else if(pos==='team_member')rows=(data||[]).filter(a=>a.position==='department_leader'&&a.department===dept);
 const ids=rows.map(a=>a.user_id);let names={};
 if(ids.length){const {data:people}=await db.from('profiles').select('id,username,display_name').in('id',ids);names=Object.fromEntries((people||[]).map(p=>[p.id,`${p.display_name||p.username} (@${p.username})`]))}
 parent.innerHTML=pos==='director'?'<option value="">Reports directly to Owner</option>':'<option value="">Choose reporting person</option>'+rows.map(a=>`<option value="${a.user_id}">${escapeHTML(names[a.user_id]||staffDepartmentLabel(a.department))} · ${escapeHTML(a.position==='director'?'Director':'Department Leader')}</option>`).join('');
}
async function adminStaffAppoint(){
 const user=$('cuStaffTarget')?.value,department=$('cuStaffDepartment')?.value,position=$('cuStaffPosition')?.value,reports=$('cuStaffParent')?.value||null,status=$('cuStaffAppointStatus');
 if(!user){status.textContent='Choose a member first.';return}
 status.textContent='Saving appointment…';
 const {data,error}=await db.rpc('circleup_staff_appoint',{p_user_id:user,p_department:department,p_position:position,p_reports_to:reports});
 if(error){status.textContent=error.message;return}
 status.textContent='Appointment saved.';await renderAdmin();
}
async function adminStaffRemove(user){
 const note=prompt('Optional reason for removing this staff appointment:');if(note===null)return;
 if(!confirm('Remove this person from their active CircleUp staff role?'))return;
 const {error}=await db.rpc('circleup_staff_remove',{p_user_id:user,p_note:note||null});
 if(error){alert(error.message);return}await renderAdmin();
}
async function adminStaffRecommend(){
 const user=$('cuStaffRecTarget')?.value,department=$('cuStaffRecDepartment')?.value,position=$('cuStaffRecPosition')?.value,reason=$('cuStaffRecReason')?.value?.trim()||'',status=$('cuStaffRecStatus');
 if(!user){status.textContent='Choose a member.';return}if(reason.length<5){status.textContent='Add a little more detail about the recommendation.';return}
 status.textContent='Sending recommendation…';
 const {error}=await db.rpc('circleup_staff_recommend',{p_user_id:user,p_department:department,p_position:position,p_reason:reason});
 if(error){status.textContent=error.message;return}status.textContent='Recommendation sent to the Owner.';await renderStaffPortal();
}
async function adminStaffReview(id,decision){
 const note=prompt('Optional note for this decision:');if(note===null)return;
 const {error}=await db.rpc('circleup_staff_review_recommendation',{p_recommendation_id:id,p_decision:decision,p_note:note||null});
 if(error){alert(error.message);return}await renderAdmin();
}

