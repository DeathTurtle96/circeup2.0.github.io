
/* CircleUp admin-seasonal module.
 * Classic script by design: functions share the existing authenticated app globals.
 * Authorization remains enforced by Supabase RLS/RPCs/Edge Functions.
 */

async function adminSaveHolidayTheme(){
 const select=document.getElementById('circleUpHolidaySelect');
 const status=document.getElementById('circleUpHolidayStatus');
 if(!select||!status)return;
 const theme=select.value;
 if(!Object.prototype.hasOwnProperty.call(CIRCLEUP_HOLIDAYS,theme)){
  status.textContent='Choose a valid theme.';
  return;
 }
 status.textContent='Saving shared app theme…';
 const {error}=await db.from('circleup_holiday_theme_settings')
  .update({active_theme:theme,updated_at:new Date().toISOString(),updated_by:currentUser.id})
  .eq('id',true);
 if(error){status.textContent='Could not save: '+error.message;return}
 circleUpSharedHoliday=theme;
 applyEffectiveCircleUpHoliday();
 status.textContent=theme==='none'
  ?'Standard CircleUp appearance is now active for everyone without a personal override.'
  :CIRCLEUP_HOLIDAYS[theme].name+' theme is now active for everyone without a personal override.';
 const preview=document.getElementById('circleUpHolidayPreview');
 if(preview)preview.innerHTML=`<span class="holiday-preview-icon">${CIRCLEUP_HOLIDAYS[theme].icon}</span><div><strong>${escapeHTML(CIRCLEUP_HOLIDAYS[theme].name)}</strong><div class="holiday-status">${escapeHTML(CIRCLEUP_HOLIDAYS[theme].description)}</div><div class="holiday-swatches" aria-label="Theme color preview"><i></i><i></i><i></i><i></i></div></div>`;
}

function renderHolidayAdminControl(){
 const active=CIRCLEUP_HOLIDAYS[circleUpSharedHoliday]||CIRCLEUP_HOLIDAYS.none;
 const c=circleUpChristmasControls,e=circleUpEasterControls;
 return `<section class="holiday-admin-card">
 <div class="admin-section-head" style="margin:0 0 8px">
 <h3>Whole-app holiday theme</h3><span>Owner &amp; Content &amp; Events · shared setting</span>
 </div>
 <p>Choose a holiday to change the colors and accents across the entire CircleUp app for every member.</p>
 <label for="circleUpHolidaySelect" class="muted tiny">Active appearance</label>
 <div class="admin-actions" style="align-items:center">
 <select id="circleUpHolidaySelect" style="max-width:300px">
 <option value="none" ${circleUpSharedHoliday==='none'?'selected':''}>Standard CircleUp</option>
 <option value="christmas" ${circleUpSharedHoliday==='christmas'?'selected':''}>Christmas</option>
 <option value="halloween" ${circleUpSharedHoliday==='halloween'?'selected':''}>Halloween</option>
 <option value="easter" ${circleUpSharedHoliday==='easter'?'selected':''}>Easter</option>
 <option value="st_patricks" ${circleUpSharedHoliday==='st_patricks'?'selected':''}>St. Patrick’s Day</option>
 <option value="valentines" ${circleUpSharedHoliday==='valentines'?'selected':''}>Valentine’s Day</option>
 </select>
 <button onclick="adminSaveHolidayTheme()">Activate for everyone</button>
 </div>
 <div class="holiday-preview" id="circleUpHolidayPreview">
 <span class="holiday-preview-icon">${active.icon}</span>
 <div><strong>${escapeHTML(active.name)}</strong><div class="holiday-status">${escapeHTML(active.description)}</div></div>
 </div>
 <div class="holiday-status" id="circleUpHolidayStatus" aria-live="polite">Only the Owner and authorized Content &amp; Events staff can change this shared setting.</div>

 <div class="cu-season-admin-controls">
 <strong>Christmas controls</strong>
 <p class="muted tiny">These switches are master on/off controls.</p>
 <label><input type="checkbox" id="cuAdminAdventEnabled" ${c.adventEnabled?'checked':''}> Advent Calendar enabled</label>
 <label><input type="checkbox" id="cuAdminShopEnabled" ${c.shopEnabled?'checked':''}> Christmas Shop enabled</label>
 <label><input type="checkbox" id="cuAdminCountdownEnabled" ${c.countdownEnabled!==false?'checked':''}> Christmas Countdown enabled</label>
 <div class="admin-actions"><button onclick="adminSaveChristmasControls()">Save Christmas controls</button></div>
 <div class="holiday-status" id="cuChristmasControlsStatus" aria-live="polite"></div>
 </div>

 <div class="cu-season-admin-controls">
 <strong>Halloween controls</strong>
 <p class="muted tiny">Trick-or-Treat houses are available October 1–31. The Halloween Shop can stay open year-round.</p>
 <label><input type="checkbox" id="cuAdminHalloweenEnabled" ${circleUpHalloweenControls.trickTreatEnabled!==false?'checked':''}> Halloween Trick-or-Treat enabled</label>
 <div class="admin-actions"><button onclick="adminSaveHalloweenControls()">Save Trick-or-Treat setting</button></div>
 <div class="holiday-status" id="cuHalloweenControlsStatus" aria-live="polite"></div>
 <div style="margin-top:12px;padding:12px;border:1px solid rgba(245,145,65,.32);border-radius:12px">
 <strong>Halloween Shop switch</strong>
 <p class="muted tiny">Members can shop year-round when enabled.</p>
 <label><input type="checkbox" id="cuAdminHalloweenShopEnabled" ${circleUpHalloweenControls.shopEnabled!==false?'checked':''} onchange="adminSaveHalloweenShopToggle(this.checked)"> Halloween Shop enabled</label>
 <div class="holiday-status" id="cuHalloweenShopToggleStatus" role="status" aria-live="polite"></div>
 </div>
 </div>

 <div class="cu-season-admin-controls">
 <strong>Easter controls</strong>
 <p class="muted tiny">These switches are master on/off controls. Egg balances and purchases are preserved.</p>
 <label><input type="checkbox" id="cuAdminEasterHuntEnabled" ${e.huntEnabled?'checked':''}> Easter Egg Hunt enabled</label>
 <label><input type="checkbox" id="cuAdminEasterShopEnabled" ${e.shopEnabled?'checked':''}> Easter Shop enabled</label>
 <div class="admin-actions"><button onclick="adminSaveEasterControls()">Save Easter controls</button></div>
 <div class="holiday-status" id="cuEasterControlsStatus" aria-live="polite"></div>
 </div>
 </section>`;
}

async function adminSaveChristmasControls(){
 const status=document.getElementById('cuChristmasControlsStatus');
 const advent=document.getElementById('cuAdminAdventEnabled');
 const shop=document.getElementById('cuAdminShopEnabled');
 const countdown=document.getElementById('cuAdminCountdownEnabled');
 if(!status||!advent||!shop||!countdown)return;
 status.textContent='Saving Christmas controls…';
 const values={
  christmas_advent_enabled:advent.checked,
  christmas_shop_enabled:shop.checked,
  christmas_countdown_enabled:countdown.checked,
  christmas_advent_starts_at:null,
  christmas_advent_ends_at:null,
  christmas_shop_starts_at:null,
  christmas_shop_ends_at:null,
  updated_at:new Date().toISOString(),
  updated_by:currentUser.id
 };
 const {error}=await db.from('circleup_holiday_theme_settings').update(values).eq('id',true);
 if(error){status.textContent='Could not save: '+error.message;return}
 circleUpChristmasControls={adventEnabled:advent.checked,shopEnabled:shop.checked,countdownEnabled:countdown.checked};
 status.textContent='Saved. Advent Calendar: '+(advent.checked?'ON':'OFF')+' · Christmas Shop: '+(shop.checked?'ON':'OFF')+'.';
 loadChristmasAdvent().catch(e=>console.warn(e));
}

async function adminSaveHalloweenControls(){
 const status=document.getElementById('cuHalloweenControlsStatus');
 const toggle=document.getElementById('cuAdminHalloweenEnabled');
 if(!status||!toggle)return;
 status.textContent='Saving Trick-or-Treat setting…';
 const {error}=await db.from('circleup_holiday_theme_settings')
  .update({halloween_trick_treat_enabled:toggle.checked,updated_at:new Date().toISOString(),updated_by:currentUser.id})
  .eq('id',true);
 if(error){status.textContent='Could not save: '+error.message;return}
 circleUpHalloweenControls.trickTreatEnabled=toggle.checked;
 status.textContent='Saved. Trick-or-Treat: '+(toggle.checked?'ON':'OFF')+'.';
 await loadHalloweenTrickTreat();
}

async function adminSaveHalloweenShopToggle(enabled){
 const status=document.getElementById('cuHalloweenShopToggleStatus');
 if(!status)return;
 status.textContent='Saving Halloween Shop setting…';
 const {error}=await db.from('circleup_holiday_theme_settings')
  .update({halloween_shop_enabled:!!enabled,updated_at:new Date().toISOString(),updated_by:currentUser.id})
  .eq('id',true);
 if(error){
  status.textContent='Could not save: '+error.message;
  const box=document.getElementById('cuAdminHalloweenShopEnabled');
  if(box)box.checked=!enabled;
  return;
 }
 circleUpHalloweenControls.shopEnabled=!!enabled;
 status.textContent='Saved. Halloween Shop is '+(enabled?'ON':'OFF')+'.';
 await loadHalloweenTrickTreat();
 await loadHalloweenShop();
}

async function adminSaveEasterControls(){
 const status=document.getElementById('cuEasterControlsStatus');
 const hunt=document.getElementById('cuAdminEasterHuntEnabled');
 const shop=document.getElementById('cuAdminEasterShopEnabled');
 if(!status||!hunt||!shop)return;
 status.textContent='Saving Easter controls…';
 const values={
  easter_hunt_enabled:hunt.checked,
  easter_shop_enabled:shop.checked,
  easter_hunt_starts_at:null,
  easter_hunt_ends_at:null,
  easter_shop_starts_at:null,
  easter_shop_ends_at:null,
  updated_at:new Date().toISOString(),
  updated_by:currentUser.id
 };
 const {error}=await db.from('circleup_holiday_theme_settings').update(values).eq('id',true);
 if(error){status.textContent='Could not save: '+error.message;return}
 circleUpEasterControls={huntEnabled:hunt.checked,shopEnabled:shop.checked};
 status.textContent='Saved. Egg Hunt: '+(hunt.checked?'ON':'OFF')+' · Easter Shop: '+(shop.checked?'ON':'OFF')+'.';
 await loadEasterHunt().catch(e=>{status.textContent='Saved, but the event display could not refresh: '+(e.message||'Unknown error')});
}

async function adminGiftEasterEggs(){
 const target=$('adminEasterEggTarget')?.value;
 const amount=Number($('adminEasterEggAmount')?.value);
 const note=$('adminEasterEggNote')?.value?.trim()||'';
 const status=$('adminEasterEggStatus');
 const btn=$('adminEasterEggSubmit');
 if(!target){if(status)status.textContent='Choose a member first.';return}
 if(!Number.isInteger(amount)||amount<1||amount>100000){if(status)status.textContent='Enter a whole number from 1 to 100,000.';return}
 const targetLabel=$('adminEasterEggTarget')?.selectedOptions?.[0]?.textContent||'this member';
 if(!confirm(`Give ${amount.toLocaleString()} Easter egg points to ${targetLabel}? This adds to their existing Easter Egg wallet.`))return;
 if(btn){btn.disabled=true;btn.textContent='Sending gift…'}
 if(status)status.textContent='Adding Easter eggs to the member wallet…';
 try{
  const {data,error}=await db.rpc('circleup_admin_gift_easter_eggs',{p_target_user_id:target,p_amount:amount,p_note:note||null});
  if(error)throw error;
  if(!data?.success)throw new Error('The Easter egg gift was not completed.');
  if(status)status.textContent=`Gift sent! Added ${amount.toLocaleString()} Easter eggs. New balance: ${Number(data.eggs||0).toLocaleString()}.`;
  $('adminEasterEggAmount').value='';
  $('adminEasterEggNote').value='';
 }catch(e){
  if(status)status.textContent=e.message||'Could not gift Easter eggs.';
 }finally{
  if(btn){btn.disabled=false;btn.textContent='Give Easter eggs'}
 }
}

async function adminGiftHalloweenCandy(){
 const target=$('adminHalloweenCandyTarget')?.value;
 const amount=Number($('adminHalloweenCandyAmount')?.value);
 const note=$('adminHalloweenCandyNote')?.value?.trim()||'';
 const status=$('adminHalloweenCandyStatus');
 const btn=$('adminHalloweenCandySubmit');
 if(!target){if(status)status.textContent='Choose a member first.';return}
 if(!Number.isInteger(amount)||amount<1||amount>100000){if(status)status.textContent='Enter a whole number from 1 to 100,000.';return}
 const targetLabel=$('adminHalloweenCandyTarget')?.selectedOptions?.[0]?.textContent||'this member';
 if(!confirm(`Give ${amount.toLocaleString()} Halloween candy to ${targetLabel}? This adds to their saved candy balance.`))return;
 if(btn){btn.disabled=true;btn.textContent='Sending candy…'}
 if(status)status.textContent='Adding candy to the member wallet…';
 try{
  const {data,error}=await db.rpc('circleup_admin_gift_halloween_candy',{p_target_user_id:target,p_amount:amount,p_note:note||null});
  if(error)throw error;
  if(!data?.success)throw new Error('The candy gift was not completed.');
  if(status)status.textContent=`Gift sent! Added ${amount.toLocaleString()} candy. New balance: ${Number(data.candy||0).toLocaleString()}.`;
  $('adminHalloweenCandyAmount').value='';
  $('adminHalloweenCandyNote').value='';
 }catch(e){
  if(status)status.textContent=e.message||'Could not gift Halloween candy.';
 }finally{
  if(btn){btn.disabled=false;btn.textContent='Give candy'}
 }
}
