/* CircleUp admin-people module.
 * Classic script by design: functions share the existing authenticated app globals.
 * Authorization remains enforced by Supabase RLS/RPCs/Edge Functions.
 */

async function adminEditProfile(id){
 const profile=(window.circleUpAdminProfiles||[]).find(u=>u.id===id);if(!profile){alert('Profile not found. Refresh the dashboard.');return}
 const displayName=profile.display_name,bio=profile.bio||'';
 const name=prompt('Edit display name:',displayName);if(name===null)return;
 const about=prompt('Edit profile bio:',bio||'');if(about===null)return;
 if(name.trim().length<1||name.trim().length>60||about.length>280){alert('Display name or bio is outside the allowed length.');return}
 const {error}=await db.from('profiles').update({display_name:name.trim(),bio:about.trim(),updated_at:new Date().toISOString()}).eq('id',id);
 if(error){alert('Could not update profile: '+error.message);return}alert('Profile updated.');await renderAdmin();
}

function closeAdminActionDialog(){
 const dialog=document.getElementById('cuAdminAccountActionDialog');
 if(!dialog)return;
 try{if(dialog.open)dialog.close()}catch(_){}
 dialog.remove();
}

function adminModerateAccount(userId,action){
 if(!['suspend','unsuspend'].includes(action)){alert('Unknown account action.');return}
 const member=(window.circleUpAdminProfiles||[]).find(u=>u.id===userId);
 const name=member?.display_name||member?.username||'this member';
 closeAdminActionDialog();
 const dialog=document.createElement('dialog');
 dialog.id='cuAdminAccountActionDialog';
 dialog.className='cu-admin-action-dialog';
 dialog.dataset.userId=userId;
 dialog.dataset.action=action;
 const suspending=action==='suspend';
 dialog.innerHTML=`<form id="cuAdminAccountActionForm" class="cu-admin-action-form">
  <div class="cu-admin-action-eyebrow">ACCOUNT MANAGEMENT</div>
  <h2>${suspending?'Suspend account':'Restore account access'}</h2>
  <p class="muted">${suspending?`You are preparing to suspend <strong>${escapeHTML(name)}</strong>. Choose a duration and record the rule and evidence. The reason is saved with the account action for staff review.`:`You are preparing to restore <strong>${escapeHTML(name)}</strong>. Record why the account is being reactivated so the decision is documented.`}</p>
  ${suspending?`<label for="cuAdminAccountActionDuration">Suspension duration</label><select id="cuAdminAccountActionDuration"><option value="1h">1 hour</option><option value="24h" selected>24 hours</option><option value="7d">7 days</option><option value="30d">30 days</option><option value="permanent">Permanent · Owner only</option></select>`:''}
  <label for="cuAdminAccountActionReason">Reason and evidence summary</label>
  <textarea id="cuAdminAccountActionReason" minlength="10" maxlength="500" rows="4" required placeholder="Describe the specific rule, what happened, and the evidence reviewed. (10–500 characters)"></textarea>
  <p class="cu-admin-action-hint">Be factual and specific. Do not include passwords, private login codes, or unrelated personal information.</p>
  <p id="cuAdminAccountActionStatus" class="cu-admin-action-status" role="status" aria-live="polite"></p>
  <div class="cu-admin-action-buttons"><button type="button" class="secondary" id="cuAdminAccountActionCancel">Cancel</button><button type="submit" id="cuAdminAccountActionSubmit" class="${suspending?'danger':''}">${suspending?'Confirm suspension':'Confirm account restoration'}</button></div>
 </form>`;
 document.body.appendChild(dialog);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.querySelector('#cuAdminAccountActionCancel').addEventListener('click',closeAdminActionDialog);
 dialog.querySelector('form').addEventListener('submit',submitAdminAccountAction);
 if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
 dialog.querySelector('#cuAdminAccountActionReason')?.focus();
}

async function submitAdminAccountAction(event){
 event.preventDefault();
 const dialog=document.getElementById('cuAdminAccountActionDialog');
 if(!dialog)return;
 const userId=dialog.dataset.userId,action=dialog.dataset.action;
 const reason=(dialog.querySelector('#cuAdminAccountActionReason')?.value||'').trim();
 const duration=action==='suspend'?(dialog.querySelector('#cuAdminAccountActionDuration')?.value||'24h'):'permanent';
 const status=dialog.querySelector('#cuAdminAccountActionStatus');
 const button=dialog.querySelector('#cuAdminAccountActionSubmit');
 if(reason.length<10||reason.length>500){if(status)status.textContent='Enter a factual reason between 10 and 500 characters.';return}
 if(action==='suspend'&&!['1h','24h','7d','30d','permanent'].includes(duration)){if(status)status.textContent='Choose a valid suspension duration.';return}
 if(button){button.disabled=true;button.textContent='Saving…'}
 if(status)status.textContent='Recording account action…';
 try{
  const {data,error}=await db.functions.invoke('circleup-admin-account',{body:{action,userId,reason,duration}});
  if(error)throw error;
  if(data?.error)throw new Error(data.error);
  if(data?.success===false)throw new Error(data?.message||'The account action was not confirmed as saved.');
  closeAdminActionDialog();
  await renderAdmin();
 }catch(error){
  if(status)status.textContent='Account action was not saved: '+(error?.message||'Please try again.');
  if(button){button.disabled=false;button.textContent=action==='suspend'?'Confirm suspension':'Confirm account restoration'}
 }
}

async function adminDeleteAccount(userId){
 const member=(window.circleUpAdminProfiles||[]).find(u=>u.id===userId);
 const name=member?.display_name||member?.username||'this member';
 const deletionReason=(prompt('Why must this account be permanently deleted? (At least 10 characters)')||'').trim();if(deletionReason.length<10){if(deletionReason)alert('Please provide a clearer reason.');return}
 if(!confirm('PERMANENTLY DELETE '+name+'? Their login account and profile will be deleted. This cannot be undone.'))return;
 const typed=prompt('FINAL CONFIRMATION: type the member username exactly (@'+(member?.username||'unknown')+') to permanently delete this account.');
 if(typed!=='@'+(member?.username||'')){if(typed!==null)alert('Deletion cancelled because the username did not match.');return}
 const {data,error}=await db.functions.invoke('circleup-admin-account',{body:{action:'delete',userId,reason:deletionReason}});
 if(error||data?.error){alert('Could not delete account: '+(data?.error||error.message));return}
 alert(data?.message||'Account deleted.');
 await renderAdmin();
}
