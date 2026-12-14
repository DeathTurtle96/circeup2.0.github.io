const SUPABASE_URL = 'https://swrjqjbqcsxmwnekbaxi.supabase.co';
const SUPABASE_KEY = 'sb_publishable_nX_XbiB7UqTDWDS4iZZEkw_YO3x6rVR';
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
let currentUser=null, myProfile=null, currentView='home', publicProfileId=null, authMode='login', feedPosts=[], people=[], currentConversation=null, myConversations=[], conversationNames=new Map(), savedPostIds=new Set(), feedMode='forYou', typingChannel=null, typingTimeout=null, presenceChannel=null, onlineUserIds=new Set();
let callPeerConnection=null, callLocalStream=null, callRemoteStream=null, incomingCallOffer=null, activeCallPeerId=null, activeCallPeerName='CircleUp member', callStatus='idle', pendingIceCandidates=[];
const $=id=>document.getElementById(id);
const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function achievementSymbolHTML(item,size=40){const raw=String(item?.symbol_image_url||'').trim();let safe='';try{const u=new URL(raw);if(['http:','https:'].includes(u.protocol))safe=u.href}catch{}return safe?`<img src="${escapeHTML(safe)}" alt="" loading="lazy" referrerpolicy="no-referrer" style="width:${size}px;height:${size}px;object-fit:contain;border-radius:9px;display:block" onerror="this.style.display='none';this.nextElementSibling.style.display='block'"><span style="display:${safe?'none':'block'}">${escapeHTML(item?.icon||'✦')}</span>`:`<span>${escapeHTML(item?.icon||'✦')}</span>`}
function profileIdentityHTML(level,title,badges){const titleItem=title||{name:'Rookie',icon:'✦',rarity:'standard'};const rarity=(v)=>String(v||'standard').toUpperCase();return `<section class="cu-profile-identity" aria-label="Member level, title, and equipped badges"><div class="cu-profile-title"><div class="cu-profile-title-mark">${achievementSymbolHTML(titleItem,48)}</div><div style="min-width:0"><div class="cu-profile-eyebrow">Equipped title · Level ${Number(level)||1}</div><div class="cu-profile-title-name">${escapeHTML(titleItem.name||'Rookie')}</div></div></div><div><div class="cu-profile-eyebrow" style="color:#8bdce5;margin:0 0 8px 2px">Equipped badges · ${(badges||[]).length}/3</div>${badges?.length?`<div class="cu-profile-badges">${badges.map(a=>`<div class="cu-profile-badge"><div class="cu-profile-badge-symbol">${achievementSymbolHTML(a,36)}</div><div style="min-width:0"><div class="cu-profile-badge-name">${escapeHTML(a.name)}</div><div class="cu-profile-badge-rarity">${rarity(a.rarity)}</div></div></div>`).join('')}</div>`:'<div class="cu-profile-no-badges">No badges equipped yet — unlock some in your Vault.</div>'}</div></section>`;}
const initials=s=>(String(s||'C').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()||'C');
function avatarHTML(profile,big=false){let size=big?' big':'';let frame=profile?.id===currentUser?.id?window.circleUpChristmasEquipment?.avatar_frame:'';let frameClass=frame==='frost_avatar_frame'?' cu-frost-equipped':frame==='aurora_avatar_frame'?' cu-aurora-equipped':frame==='ruby_avatar_frame'?' cu-ruby-equipped':'';return `<div class="avatar${size}${frameClass}" ${profile?.id===currentUser?.id?'data-cu-own-avatar="1"':''}>${profile?.avatar_url?`<img src="${escapeHTML(profile.avatar_url)}" alt="">`:escapeHTML(initials(profile?.display_name||profile?.username))}</div>`}

async function submitModeratedContent(payload){
 const {data,error}=await db.functions.invoke('circleup-moderate-content',{body:payload});
 if(error){let message=error.message||'Word filter request failed.';try{if(error.context&&typeof error.context.json==='function'){const details=await error.context.json();message=details?.error||message}}catch{}throw new Error(message)}
 if(data?.error)throw new Error(data.error);
 if(!data?.success)throw new Error('The word filter did not confirm the action. Please try again.');
 return data;
}
async function uploadCircleImage(file,folder){if(!file||!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type))throw new Error('Please choose a JPG, PNG, WebP, or GIF image.');if(file.size>5*1024*1024)throw new Error('Images must be 5 MB or smaller.');if(!/\.(jpe?g|png|webp|gif)$/i.test(file.name))throw new Error('The image file extension does not match an allowed image type.');const ext=({ 'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'})[file.type];const path=`${currentUser.id}/${folder}/${crypto.randomUUID()}.${ext}`;const {error}=await db.storage.from('circleup-media').upload(path,file,{cacheControl:'3600',upsert:false,contentType:file.type});if(error)throw error;return db.storage.from('circleup-media').getPublicUrl(path).data.publicUrl}
async function uploadCircleVideo(file,folder){if(!file||!['video/mp4','video/webm','video/quicktime'].includes(file.type))throw new Error('Choose an MP4, WebM, or MOV video.');if(file.size>100*1024*1024)throw new Error('Videos must be 100 MB or smaller.');if(!/\.(mp4|webm|mov)$/i.test(file.name))throw new Error('The video file extension does not match an allowed video type.');const ext=({'video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov'})[file.type];const path=`${currentUser.id}/${folder}/${crypto.randomUUID()}.${ext}`;const {error}=await db.storage.from('circleup-media').upload(path,file,{cacheControl:'3600',upsert:false,contentType:file.type});if(error)throw error;return db.storage.from('circleup-media').getPublicUrl(path).data.publicUrl}
function timeAgo(value){const mins=Math.max(0,Math.floor((Date.now()-new Date(value).getTime())/60000));if(mins<1)return 'just now';if(mins<60)return mins+'m ago';if(mins<1440)return Math.floor(mins/60)+'h ago';return Math.floor(mins/1440)+'d ago'}
function setNotice(id,msg,error=false){$(id).innerHTML=msg?`<div class="notice ${error?'error':''}">${escapeHTML(msg)}</div>`:''}
function setAuthMode(mode){authMode=mode;const signup=mode==='signup';$('authTitle').textContent=signup?'Join CircleUp':'Welcome back';$('authSub').textContent=signup?'Create an account and find your people.':'Log in to pick up where you left off.';$('nameFields').classList.toggle('hidden',!signup);$('deviceSignupNote').classList.toggle('hidden',!signup);$('loginTab').className=signup?'secondary':'active';$('signupTab').className=signup?'active':'secondary';$('authSubmit').textContent=signup?'Create account':'Log in';$('password').autocomplete=signup?'new-password':'current-password';setNotice('authNotice','')}
function getCircleUpDeviceId(){const key='circleup_browser_device_id_v1';let id=localStorage.getItem(key);if(!id){if(!crypto?.randomUUID)throw new Error('This browser does not support secure device verification. Please update your browser.');id=crypto.randomUUID();localStorage.setItem(key,id)}if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))throw new Error("Browser verification data is invalid. Please clear this site's storage and try again.");return id}
$('loginTab').onclick=()=>setAuthMode('login');$('signupTab').onclick=()=>setAuthMode('signup');
$('authForm').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('authSubmit');
  btn.disabled = true;
  btn.textContent = 'Please wait…';
  setNotice('authNotice', '');

  try {
    const email = $('email').value.trim();
    const password = $('password').value;

    if (authMode === 'signup') {
      // Restrict new CircleUp accounts to NCS school email addresses.
      if (!email.toLowerCase().endsWith('@ncs.charter.k12.de.us')) {
        throw new Error('CircleUp is only available to NCS school email accounts.');
      }

      // The database creates the authoritative username from the first 10
      // characters of the email's local part, so it cannot be spoofed by the browser.
      const emailHandle = email.split('@')[0].slice(0, 10).toLowerCase().replace(/[^a-z0-9_]/g, '');
      const displayFallback = emailHandle.length >= 3 ? emailHandle : 'CircleUp member';

      // A stable browser ID is checked by a database trigger during account creation.
      // The database enforces one signup per browser ID; this is not a hardware identity.
      const deviceId = getCircleUpDeviceId();
      const { data, error } = await db.auth.signUp({
        email,
        password,
        options: {
          data: {
            display_name: $('displayName').value.trim() || displayFallback,
            circleup_device_id: deviceId
          }
        }
      });
      if (error) throw error;

      if (data.session) {
        await boot(data.session.user);
      } else {
        setNotice('authNotice', 'Account created! Check your email for a confirmation link, then log in.');
      }
    } else {
      // Existing users can still log in normally.
      const { data, error } = await db.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await boot(data.user);
    }
  } catch (err) {
    setNotice('authNotice', err.message || 'Something went wrong.', true);
  } finally {
    btn.disabled = false;
    btn.textContent = authMode === 'signup' ? 'Create account' : 'Log in';
  }
});
function refreshPresenceUI(){document.querySelectorAll('[data-presence-user-id]').forEach(el=>{const uid=el.getAttribute('data-presence-user-id'),status=el.querySelector('.dm-presence');if(status)status.innerHTML=uid&&onlineUserIds.has(uid)?'<span class="online-dot"></span> Online':''})}
function startPresence(){if(!currentUser)return;if(presenceChannel)db.removeChannel(presenceChannel);presenceChannel=db.channel('circleup-online',{config:{presence:{key:currentUser.id}}});presenceChannel.on('presence',{event:'sync'},()=>{const state=presenceChannel.presenceState();onlineUserIds=new Set(Object.keys(state));refreshPresenceUI()});presenceChannel.subscribe(status=>{if(status==='SUBSCRIBED')presenceChannel.track({user_id:currentUser.id,display_name:myProfile?.display_name||'Member',online_at:new Date().toISOString()})})}

const CIRCLEUP_HOLIDAYS={none:{name:'Standard CircleUp',icon:'◈',description:'Return CircleUp to its regular appearance.'},christmas:{name:'Christmas',icon:'🎄',description:'Evergreen, warm gold, and festive red accents.'},halloween:{name:'Halloween',icon:'🎃',description:'Midnight purple with pumpkin-orange accents.'},easter:{name:'Easter',icon:'🐣',description:'Soft spring colors with pastel accents.'},st_patricks:{name:"St. Patrick’s Day",icon:'☘️',description:'Emerald greens and lucky gold accents.'},valentines:{name:"Valentine’s Day",icon:'💗',description:'Rose, berry, and soft pink accents.'}};
let circleUpActiveHoliday='none';
let circleUpSharedHoliday='none';
let circleUpPersonalChristmasActive=false;
let circleUpPersonalEasterActive=false;
let circleUpPersonalHalloweenActive=false;
let circleUpChristmasControls={shopEnabled:true,adventEnabled:true,countdownEnabled:true,adventStart:null,adventEnd:null,shopStart:null,shopEnd:null,adventConfigured:true,shopConfigured:true};
let circleUpEasterControls={huntEnabled:false,shopEnabled:false,huntStart:null,huntEnd:null,shopStart:null,shopEnd:null,huntConfigured:false,shopConfigured:false};
let circleUpEasterCollected=new Set();
let circleUpEasterEggsLoading=false;
let circleUpHalloweenControls={trickTreatEnabled:true,shopEnabled:true};
function renderCircleUpHalloweenCandy(theme){const old=document.getElementById('circleupHalloweenCandy');if(old)old.remove();if(theme!=='halloween')return;const layer=document.createElement('div');layer.id='circleupHalloweenCandy';layer.setAttribute('aria-hidden','true');const sweets=['🍬','🍭','🍫','🍡'];const count=14;for(let i=0;i<count;i++){const c=document.createElement('span');c.className='cu-candy';c.textContent=sweets[i%sweets.length];c.style.setProperty('--candy-x',((i*37+5)%98)+'%');c.style.setProperty('--candy-size',(14+(i%4)*4)+'px');c.style.setProperty('--candy-time',(12+(i%5)*2)+'s');c.style.setProperty('--candy-delay',(-((i*1.35)%18))+'s');c.style.setProperty('--candy-drift',((i%2?1:-1)*(18+(i%5)*8))+'px');layer.appendChild(c)}document.body.appendChild(layer)}

function removeCircleUpAmbientEasterEggs(){const old=document.getElementById('circleupEasterAmbient');if(old)old.remove()}
function renderCircleUpAmbientEasterEggs(theme){removeCircleUpAmbientEasterEggs();if(theme!=='easter')return;const app=document.getElementById('appScreen');if(!app||app.classList.contains('hidden'))return;const layer=document.createElement('div');layer.id='circleupEasterAmbient';layer.setAttribute('aria-hidden','true');const colors=['linear-gradient(135deg,#f5b5d0,#d77ba7)','linear-gradient(135deg,#c7e9f6,#7dbbd5)','linear-gradient(135deg,#ffedb0,#e1c16c)','linear-gradient(135deg,#cce8c1,#8fbd82)','linear-gradient(135deg,#d8c9f5,#a993d6)'];for(let i=0;i<12;i++){const egg=document.createElement('span');egg.className='cu-ambient-egg';egg.style.setProperty('--egg-x',((i*37+6)%96)+'%');egg.style.setProperty('--egg-w',(12+(i%3)*2)+'px');egg.style.setProperty('--egg-h',(17+(i%3)*3)+'px');egg.style.setProperty('--egg-color',colors[i%colors.length]);egg.style.setProperty('--egg-fall',(24+(i%5)*5)+'s');egg.style.setProperty('--egg-spin',(3.8+(i%4)*1.1)+'s');egg.style.setProperty('--egg-delay',(-((i*3.7)%29))+'s');egg.style.setProperty('--egg-drift',((i%2?1:-1)*(10+(i%4)*5))+'px');egg.style.setProperty('--egg-static-y',((i*17)%88)+'vh');layer.appendChild(egg)}app.appendChild(layer)}
function applyCircleUpHoliday(theme){const safe=Object.prototype.hasOwnProperty.call(CIRCLEUP_HOLIDAYS,theme)?theme:'none';circleUpActiveHoliday=safe;document.body.dataset.holiday=safe;document.documentElement.dataset.holiday=safe;let snow=document.getElementById('circleupChristmasSnow');if(safe==='christmas'){if(!snow){snow=document.createElement('div');snow.id='circleupChristmasSnow';snow.setAttribute('aria-hidden','true');const count=26;for(let i=0;i<count;i++){const flake=document.createElement('span');flake.className='cu-snowflake';flake.textContent='❄';flake.style.setProperty('--snow-x',(i*37%100)+'%');flake.style.setProperty('--snow-y',(i*19%90)+'vh');flake.style.setProperty('--snow-size',(8+(i%3)*2)+'px');flake.style.setProperty('--snow-time',(11+(i%8)*1.7)+'s');flake.style.setProperty('--snow-delay',(-((i*1.7)%18))+'s');snow.appendChild(flake)}document.body.appendChild(snow)}}else if(snow){snow.remove()}const advent=document.getElementById('christmasAdventPanel');if(advent)advent.style.display='block';renderCircleUpAmbientEasterEggs(safe);renderCircleUpHalloweenCandy(safe)}
function applyEffectiveCircleUpHoliday(){applyCircleUpHoliday(circleUpPersonalChristmasActive?'christmas':(circleUpPersonalEasterActive?'easter':(circleUpPersonalHalloweenActive?'halloween':circleUpSharedHoliday)))}
// Refresh only the lightweight theme settings periodically; seasonal event data loads on demand.
async function refreshCircleUpHolidaySettings(){if(!currentUser)return;try{const [shared,personal]=await Promise.all([db.from('circleup_holiday_theme_settings').select('active_theme,christmas_shop_enabled,christmas_advent_enabled,christmas_countdown_enabled,easter_hunt_enabled,easter_shop_enabled,halloween_trick_treat_enabled,halloween_shop_enabled').eq('id',true).maybeSingle(),db.from('circleup_personal_theme_preferences').select('christmas_active,easter_active,halloween_active').eq('user_id',currentUser.id).maybeSingle()]);if(shared.error||personal.error)return;const nextTheme=Object.prototype.hasOwnProperty.call(CIRCLEUP_HOLIDAYS,shared.data?.active_theme)?shared.data.active_theme:'none';const nextChristmas={shopEnabled:shared.data?.christmas_shop_enabled!==false,adventEnabled:shared.data?.christmas_advent_enabled!==false,countdownEnabled:shared.data?.christmas_countdown_enabled!==false};const nextEaster={huntEnabled:shared.data?.easter_hunt_enabled===true,shopEnabled:shared.data?.easter_shop_enabled===true};const nextHalloween={trickTreatEnabled:shared.data?.halloween_trick_treat_enabled!==false,shopEnabled:shared.data?.halloween_shop_enabled!==false};const nextPersonalChristmas=personal.data?.christmas_active===true,nextPersonalEaster=personal.data?.easter_active===true,nextPersonalHalloween=personal.data?.halloween_active===true;const changed=nextTheme!==circleUpSharedHoliday||nextPersonalChristmas!==circleUpPersonalChristmasActive||nextPersonalEaster!==circleUpPersonalEasterActive||nextPersonalHalloween!==circleUpPersonalHalloweenActive||JSON.stringify(nextChristmas)!==JSON.stringify(circleUpChristmasControls)||JSON.stringify(nextEaster)!==JSON.stringify(circleUpEasterControls)||JSON.stringify(nextHalloween)!==JSON.stringify(circleUpHalloweenControls);circleUpSharedHoliday=nextTheme;circleUpChristmasControls=nextChristmas;circleUpEasterControls=nextEaster;circleUpHalloweenControls=nextHalloween;circleUpPersonalChristmasActive=nextPersonalChristmas;circleUpPersonalEasterActive=nextPersonalEaster;circleUpPersonalHalloweenActive=nextPersonalHalloween;if(changed)applyEffectiveCircleUpHoliday()}catch(e){console.warn('Could not refresh holiday settings:',e.message||e)}}
setInterval(()=>{if(currentUser&&!document.hidden)refreshCircleUpHolidaySettings()},120000);
async function loadCircleUpHoliday(){try{const [shared,personal]=await Promise.all([db.from('circleup_holiday_theme_settings').select('active_theme,christmas_shop_enabled,christmas_advent_enabled,christmas_countdown_enabled,easter_hunt_enabled,easter_shop_enabled,halloween_trick_treat_enabled,halloween_shop_enabled').eq('id',true).maybeSingle(),db.from('circleup_personal_theme_preferences').select('christmas_active,easter_active,halloween_active').eq('user_id',currentUser.id).maybeSingle()]);if(shared.error)throw shared.error;if(personal.error)throw personal.error;circleUpSharedHoliday=Object.prototype.hasOwnProperty.call(CIRCLEUP_HOLIDAYS,shared.data?.active_theme)?shared.data.active_theme:'none';circleUpChristmasControls={shopEnabled:shared.data?.christmas_shop_enabled!==false,adventEnabled:shared.data?.christmas_advent_enabled!==false,countdownEnabled:shared.data?.christmas_countdown_enabled!==false};circleUpEasterControls={huntEnabled:shared.data?.easter_hunt_enabled===true,shopEnabled:shared.data?.easter_shop_enabled===true};circleUpHalloweenControls={trickTreatEnabled:shared.data?.halloween_trick_treat_enabled!==false,shopEnabled:shared.data?.halloween_shop_enabled!==false};circleUpPersonalChristmasActive=personal.data?.christmas_active===true;circleUpPersonalEasterActive=personal.data?.easter_active===true;circleUpPersonalHalloweenActive=personal.data?.halloween_active===true;applyEffectiveCircleUpHoliday()}catch(e){console.warn('Could not load CircleUp holiday theme:',e.message||e);circleUpSharedHoliday='none';circleUpPersonalChristmasActive=false;circleUpPersonalEasterActive=false;circleUpPersonalHalloweenActive=false;applyEffectiveCircleUpHoliday()}}
async function adminSaveHolidayTheme(){const select=document.getElementById('circleUpHolidaySelect'),status=document.getElementById('circleUpHolidayStatus');if(!select||!status)return;const theme=select.value;if(!Object.prototype.hasOwnProperty.call(CIRCLEUP_HOLIDAYS,theme)){status.textContent='Choose a valid theme.';return}status.textContent='Saving shared app theme…';const {error}=await db.from('circleup_holiday_theme_settings').update({active_theme:theme,updated_at:new Date().toISOString(),updated_by:currentUser.id}).eq('id',true);if(error){status.textContent='Could not save: '+error.message;return}circleUpSharedHoliday=theme;applyEffectiveCircleUpHoliday();status.textContent=theme==='none'?'Standard CircleUp appearance is now active for everyone without a personal override.':CIRCLEUP_HOLIDAYS[theme].name+' theme is now active for everyone without a personal override.';const preview=document.getElementById('circleUpHolidayPreview');if(preview)preview.innerHTML=`<span class="holiday-preview-icon">${CIRCLEUP_HOLIDAYS[theme].icon}</span><div><strong>${escapeHTML(CIRCLEUP_HOLIDAYS[theme].name)}</strong><div class="holiday-status">${escapeHTML(CIRCLEUP_HOLIDAYS[theme].description)}</div><div class="holiday-swatches" aria-label="Theme color preview"><i></i><i></i><i></i><i></i></div></div>`}
function renderHolidayAdminControl(){const active=CIRCLEUP_HOLIDAYS[circleUpSharedHoliday]||CIRCLEUP_HOLIDAYS.none;const c=circleUpChristmasControls,e=circleUpEasterControls;return `<section class="holiday-admin-card"><div class="admin-section-head" style="margin:0 0 8px"><h3>🌟 Whole-app holiday theme</h3><span>Admin only · shared setting</span></div><p>Choose a holiday to change the colors and accents across the entire CircleUp app for every member.</p><label for="circleUpHolidaySelect" class="muted tiny">Active appearance</label><div class="admin-actions" style="align-items:center"><select id="circleUpHolidaySelect" style="max-width:300px"><option value="none" ${circleUpSharedHoliday==='none'?'selected':''}>Standard CircleUp</option><option value="christmas" ${circleUpSharedHoliday==='christmas'?'selected':''}>🎄 Christmas</option><option value="halloween" ${circleUpSharedHoliday==='halloween'?'selected':''}>🎃 Halloween</option><option value="easter" ${circleUpSharedHoliday==='easter'?'selected':''}>🐣 Easter</option><option value="st_patricks" ${circleUpSharedHoliday==='st_patricks'?'selected':''}>☘️ St. Patrick’s Day</option><option value="valentines" ${circleUpSharedHoliday==='valentines'?'selected':''}>💗 Valentine’s Day</option></select><button onclick="adminSaveHolidayTheme()">Activate for everyone</button></div><div class="holiday-preview" id="circleUpHolidayPreview"><span class="holiday-preview-icon">${active.icon}</span><div><strong>${escapeHTML(active.name)}</strong><div class="holiday-status">${escapeHTML(active.description)}</div></div></div><div class="holiday-status" id="circleUpHolidayStatus" aria-live="polite">Only an administrator can change this shared setting.</div><div class="cu-season-admin-controls"><strong>🎄 Christmas controls</strong><p class="muted tiny">Features follow the annual schedule automatically: Advent Calendar Dec 1–25; Christmas Shop Dec 1–Jan 1. These switches are master on/off controls.</p><label><input type="checkbox" id="cuAdminAdventEnabled" ${c.adventEnabled?'checked':''}> Advent Calendar enabled</label><label><input type="checkbox" id="cuAdminShopEnabled" ${c.shopEnabled?'checked':''}> Christmas Shop enabled</label><label><input type="checkbox" id="cuAdminCountdownEnabled" ${c.countdownEnabled!==false?'checked':''}> Christmas Countdown enabled</label><div class="admin-actions"><button onclick="adminSaveChristmasControls()">Save Christmas controls</button></div><div class="holiday-status" id="cuChristmasControlsStatus" aria-live="polite"></div></div><div class="cu-season-admin-controls"><strong>🎃 Halloween controls</strong><p class="muted tiny">The Halloween Shop can stay open year-round. Trick-or-Treat houses are available October 1–31. Members can spend saved candy on permanent collectibles any time. These are master on/off controls; candy and purchases remain saved between seasons.</p><label><input type="checkbox" id="cuAdminHalloweenEnabled" ${circleUpHalloweenControls.trickTreatEnabled!==false?'checked':''}> Halloween Trick-or-Treat enabled</label><div class="admin-actions"><button onclick="adminSaveHalloweenControls()">Save Trick-or-Treat setting</button></div><div class="holiday-status" id="cuHalloweenControlsStatus" aria-live="polite"></div><div style="margin-top:12px;padding:12px;border:1px solid rgba(245,145,65,.32);border-radius:12px;background:rgba(100,48,20,.12)"><strong>🎃 Halloween Shop switch</strong><p class="muted tiny">Turn the shop on or off independently. When enabled, members can shop all year; Trick-or-Treat remains October-only.</p><label><input type="checkbox" id="cuAdminHalloweenShopEnabled" ${circleUpHalloweenControls.shopEnabled!==false?'checked':''} onchange="adminSaveHalloweenShopToggle(this.checked)"> Halloween Shop enabled</label><div class="holiday-status" id="cuHalloweenShopToggleStatus" role="status" aria-live="polite"></div></div></div><div class="cu-season-admin-controls"><strong>🐣 Easter controls</strong><p class="muted tiny">The Egg Hunt and Easter Shop automatically run from Palm Sunday through Easter Sunday each year. These switches are master on/off controls. Egg balances and purchases are preserved.</p><label><input type="checkbox" id="cuAdminEasterHuntEnabled" ${e.huntEnabled?'checked':''}> Easter Egg Hunt enabled</label><label><input type="checkbox" id="cuAdminEasterShopEnabled" ${e.shopEnabled?'checked':''}> Easter Shop enabled</label><div class="admin-actions"><button onclick="adminSaveEasterControls()">Save Easter controls</button></div><div class="holiday-status" id="cuEasterControlsStatus" aria-live="polite"></div></div></section>`}
async function adminSaveChristmasControls(){const status=document.getElementById('cuChristmasControlsStatus'),advent=document.getElementById('cuAdminAdventEnabled'),shop=document.getElementById('cuAdminShopEnabled'),countdown=document.getElementById('cuAdminCountdownEnabled');if(!status||!advent||!shop||!countdown)return;status.textContent='Saving Christmas controls…';const values={christmas_advent_enabled:advent.checked,christmas_shop_enabled:shop.checked,christmas_countdown_enabled:countdown.checked,christmas_advent_starts_at:null,christmas_advent_ends_at:null,christmas_shop_starts_at:null,christmas_shop_ends_at:null,updated_at:new Date().toISOString(),updated_by:currentUser.id};const {error}=await db.from('circleup_holiday_theme_settings').update(values).eq('id',true);if(error){status.textContent='Could not save: '+error.message;return}circleUpChristmasControls={adventEnabled:advent.checked,shopEnabled:shop.checked,countdownEnabled:countdown.checked};status.textContent='Saved. Advent Calendar: '+(advent.checked?'ON':'OFF')+' · Christmas Shop: '+(shop.checked?'ON':'OFF')+'.';loadChristmasAdvent().catch(e=>console.warn(e))}
async function adminSaveHalloweenControls(){const status=document.getElementById('cuHalloweenControlsStatus'),toggle=document.getElementById('cuAdminHalloweenEnabled');if(!status||!toggle)return;status.textContent='Saving Trick-or-Treat setting…';const {error}=await db.from('circleup_holiday_theme_settings').update({halloween_trick_treat_enabled:toggle.checked,updated_at:new Date().toISOString(),updated_by:currentUser.id}).eq('id',true);if(error){status.textContent='Could not save: '+error.message;return}circleUpHalloweenControls.trickTreatEnabled=toggle.checked;status.textContent='Saved. Trick-or-Treat: '+(toggle.checked?'ON':'OFF')+'.';await loadHalloweenTrickTreat()}
async function adminSaveHalloweenShopToggle(enabled){const status=document.getElementById('cuHalloweenShopToggleStatus');if(!status)return;status.textContent='Saving Halloween Shop setting…';const {error}=await db.from('circleup_holiday_theme_settings').update({halloween_shop_enabled:!!enabled,updated_at:new Date().toISOString(),updated_by:currentUser.id}).eq('id',true);if(error){status.textContent='Could not save: '+error.message;const box=document.getElementById('cuAdminHalloweenShopEnabled');if(box)box.checked=!enabled;return}circleUpHalloweenControls.shopEnabled=!!enabled;status.textContent='Saved. Halloween Shop is '+(enabled?'ON':'OFF')+'. '+(enabled?'Members can shop year-round.':'Members cannot open or purchase from the shop.');await loadHalloweenTrickTreat();await loadHalloweenShop()}
async function adminSaveEasterControls(){const status=document.getElementById('cuEasterControlsStatus'),hunt=document.getElementById('cuAdminEasterHuntEnabled'),shop=document.getElementById('cuAdminEasterShopEnabled');if(!status||!hunt||!shop)return;status.textContent='Saving Easter controls…';const values={easter_hunt_enabled:hunt.checked,easter_shop_enabled:shop.checked,easter_hunt_starts_at:null,easter_hunt_ends_at:null,easter_shop_starts_at:null,easter_shop_ends_at:null,updated_at:new Date().toISOString(),updated_by:currentUser.id};const {error}=await db.from('circleup_holiday_theme_settings').update(values).eq('id',true);if(error){status.textContent='Could not save: '+error.message;return}circleUpEasterControls={huntEnabled:hunt.checked,shopEnabled:shop.checked};status.textContent='Saved. Egg Hunt: '+(hunt.checked?'ON':'OFF')+' · Easter Shop: '+(shop.checked?'ON':'OFF')+'.';await loadEasterHunt().catch(e=>{status.textContent='Saved, but the event display could not refresh: '+(e.message||'Unknown error')})}

async function boot(user){currentUser=user;const {data:profile,error}=await db.from('profiles').select('*').eq('id',user.id).maybeSingle();if(error)throw error;if(!profile)throw new Error('Your profile is still being prepared. Please log out and try again in a moment.');myProfile=profile;await loadCircleUpHoliday();startPresence();$('authScreen').classList.add('hidden');$('appScreen').classList.remove('hidden');renderCircleUpAmbientEasterEggs(circleUpActiveHoliday);$('miniName').textContent=profile.display_name;$('miniHandle').textContent='@'+profile.username;$('miniAvatar').innerHTML=profile.avatar_url?`<img src="${escapeHTML(profile.avatar_url)}" alt="">`:escapeHTML(initials(profile.display_name));const [{data:admin},{data:staffAssignment}]=await Promise.all([db.from('admin_roles').select('user_id').eq('user_id',user.id).maybeSingle(),db.from('circleup_staff_assignments').select('id').eq('user_id',user.id).eq('active',true).maybeSingle()]);$('adminNav').classList.toggle('hidden',!admin&&!staffAssignment);$('adminNav').innerHTML=staffAssignment&&!admin?'<span class="nav-icon">⚙</span> Staff Portal':'<span class="nav-icon">⚙</span> Admin';showView('home');refreshNotificationCount()}
db.auth.getSession().then(({data})=>{if(data.session)boot(data.session.user).catch(e=>{setNotice('authNotice',e.message,true);$('authScreen').classList.remove('hidden')})});
setInterval(()=>{if(currentUser&&!document.hidden){refreshNotificationCount();if(currentView==='messages'&&currentConversation)loadMessages().catch(()=>{})}},5000);
db.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'){currentUser=null;myProfile=null;$('appScreen').classList.add('hidden');$('authScreen').classList.remove('hidden');if(presenceChannel){db.removeChannel(presenceChannel);presenceChannel=null}onlineUserIds.clear()}});
$('signOutBtn').onclick=async()=>{await db.auth.signOut();};
$('nav').addEventListener('click',e=>{const b=e.target.closest('button[data-view]');if(b)showView(b.dataset.view)});
let viewRenderSequence=0;
function showView(view){const sequence=++viewRenderSequence;currentView=view;$('appScreen').classList.toggle('admin-workspace-mode',view==='admin');document.querySelectorAll('.nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===view));const titles={home:'Home feed',stories:'Stories',reels:'Reels & videos',discover:'Discover people',explore:'Explore community',polls:'Community polls',saved:'Saved posts',studio:'Creator Studio',music:'Music',games:'Games Arcade',youtube:'CircleUp Video',messages:'Messages',notifications:'Notifications',vault:'Your Vault',profile:'My profile',publicProfile:'Member profile',admin:'Staff & Admin'};$('viewTitle').textContent=titles[view]||'CircleUp';renderView(view,sequence).catch(e=>{if(sequence!==viewRenderSequence||currentView!==view)return;console.error('View render failed:',e);$('viewContent').innerHTML=`<div class="panel notice error">${escapeHTML(e.message||'Could not load this section.')}</div>`}).then(()=>{if(sequence===viewRenderSequence&&currentView===view&&currentUser)loadEasterHunt().catch(e=>console.warn('Easter refresh failed:',e.message||e))})}
async function renderView(view=currentView,sequence=viewRenderSequence){if(!currentUser||sequence!==viewRenderSequence||view!==currentView)return;const root=$('viewContent');if(view==='home')return renderHome();if(view==='stories')return renderStories();if(view==='reels')return renderReels();if(view==='discover')return renderDiscover();if(view==='explore')return renderExplore();if(view==='polls')return renderPolls();if(view==='saved')return renderSavedPosts();if(view==='studio')return renderCreatorStudio();if(view==='music')return renderMusic();if(view==='games')return renderGames();if(view==='youtube')return renderCircleUpVideo();if(view==='settings')return renderSafetySettings();if(view==='profile')return renderProfile();if(view==='publicProfile')return renderPublicProfile();if(view==='notifications'){await renderNotifications();if(sequence===viewRenderSequence&&view===currentView)await refreshNotificationCount();return;}if(view==='vault')return renderVault();if(view==='messages')return renderMessages();if(view==='admin')return renderAdmin(sequence);root.innerHTML=''}
let circleUpMutedIds = new Set();
let circleUpBlockedIds = new Set();
async function refreshMutedUsers(){
 const [{data,error},{data:blocked,error:blockedError}]=await Promise.all([db.from('muted_users').select('muted_id').eq('muter_id',currentUser.id),db.from('blocked_users').select('blocked_id').eq('blocker_id',currentUser.id)]);
 if(error)throw error;if(blockedError)throw blockedError;circleUpMutedIds=new Set((data||[]).map(x=>x.muted_id));circleUpBlockedIds=new Set((blocked||[]).map(x=>x.blocked_id));
}
async function muteMember(id){
 if(!id||id===currentUser.id)return;
 const {error}=await db.from('muted_users').upsert({muter_id:currentUser.id,muted_id:id},{onConflict:'muter_id,muted_id'});
 if(error){alert('Could not mute member: '+error.message);return}
 circleUpMutedIds.add(id);await loadFeed();
}
async function unmuteMember(id){
 const {error}=await db.from('muted_users').delete().eq('muter_id',currentUser.id).eq('muted_id',id);
 if(error){alert('Could not unmute member: '+error.message);return}
 circleUpMutedIds.delete(id);await renderSafetySettings();
}
function requestEmailChange(){
 const notice=$('emailChangeNotice');
 const nextEmail=(prompt('Enter your new NCS school email address:')||'').trim().toLowerCase();
 if(!nextEmail)return;
 if(!/^[^\s@]+@ncs\.charter\.k12\.de\.us$/.test(nextEmail)){
  if(notice)notice.textContent='Use your NCS school email address ending in @ncs.charter.k12.de.us.';
  return;
 }
 if(nextEmail===String(currentUser?.email||'').toLowerCase()){
  if(notice)notice.textContent='That is already the email on your account.';
  return;
 }
 if(notice)notice.textContent='Sending confirmation…';
 db.auth.updateUser({email:nextEmail}).then(({error})=>{
  if(error)throw error;
  if(notice)notice.textContent='Confirmation sent. Open the email from Supabase to finish changing your address. Your current email stays active until confirmation.';
 }).catch(error=>{
  if(notice)notice.textContent='Could not request the email change: '+(error.message||'Please try again.');
 });
}
function filterFeedCards(){
 const root=$('feed'),input=$('feedSearch');
 if(!root||!input)return;
 const term=input.value.trim().toLowerCase();
 const cards=[...root.querySelectorAll('article.panel[id^="post-"]')];
 let visible=0;
 for(const card of cards){
  const match=!term||card.textContent.toLowerCase().includes(term);
  card.hidden=!match;
  if(match)visible++;
 }
 let empty=$('feedSearchEmpty');
 if(!empty){empty=document.createElement('div');empty.id='feedSearchEmpty';empty.className='empty';empty.textContent='No posts match that search.';root.appendChild(empty);}
 empty.hidden=!term||!cards.length||visible>0;
}
function clearFeedSearch(){
 const input=$('feedSearch');
 if(input)input.value='';
 filterFeedCards();
}

function warnForLinks(value){
 const text=String(value||'');const urls=text.match(/https?:\/\/[^\s<>()]+/gi)||[];
 for(const raw of urls){try{const u=new URL(raw);const host=u.hostname.toLowerCase();if(u.protocol!=='https:'||/^\d{1,3}(\.\d{1,3}){3}$/.test(host)||['bit.ly','tinyurl.com','t.co','is.gd','cutt.ly','shorturl.at'].some(d=>host===d||host.endsWith('.'+d)))return true;}catch{return true}}
 return false;
}
async function renderSafetySettings(){
 const root=$('viewContent');
 const {data:prefsRow,error:prefsError}=await db.from('circleup_user_preferences').select('message_privacy,comment_privacy,notifications_enabled').eq('user_id',currentUser.id).maybeSingle();if(prefsError)throw prefsError;const prefs=prefsRow||{message_privacy:'everyone',comment_privacy:'everyone',notifications_enabled:true};
 const {data:blocks,error}=await db.from('blocked_users').select('blocked_id,created_at').eq('blocker_id',currentUser.id).order('created_at',{ascending:false});
 if(error)throw error;circleUpBlockedIds=new Set((blocks||[]).map(x=>x.blocked_id));
 const {data:muted,error:mutedError}=await db.from('muted_users').select('muted_id,created_at').eq('muter_id',currentUser.id).order('created_at',{ascending:false});if(mutedError)throw mutedError;
 const ids=[...(blocks||[]).map(x=>x.blocked_id),...(muted||[]).map(x=>x.muted_id)];let profiles=[];
 if(ids.length){const result=await db.from('profiles').select('id,username,display_name,avatar_url').in('id',[...new Set(ids)]);if(result.error)throw result.error;profiles=result.data||[]}
 circleUpMutedIds=new Set((muted||[]).map(x=>x.muted_id));
 root.innerHTML=`<section class="panel"><h2>Account security</h2><p class="muted">Change your CircleUp password. Your current password is checked first.</p><form id="passwordChangeForm"><div class="field"><label for="currentPassword">Current password</label><input id="currentPassword" type="password" autocomplete="current-password" required></div><div class="field"><label for="newPassword">New password</label><input id="newPassword" type="password" autocomplete="new-password" minlength="10" maxlength="128" required><span class="muted tiny">Use at least 10 characters and avoid reusing passwords.</span></div><div class="field"><label for="confirmNewPassword">Confirm new password</label><input id="confirmNewPassword" type="password" autocomplete="new-password" minlength="10" maxlength="128" required></div><button id="changePasswordBtn">Change password</button><div id="passwordNotice" aria-live="polite"></div></form></section>
 <section class="panel"><h2>Privacy and notifications</h2><p class="muted">These choices are checked by the database for message requests, comments, and notifications.</p><form id="circleupPrivacyForm"><div class="field"><label for="messagePrivacy">Who can send you message requests?</label><select id="messagePrivacy"><option value="everyone" ${prefs.message_privacy==='everyone'?'selected':''}>Everyone</option><option value="followers" ${prefs.message_privacy==='followers'?'selected':''}>People you follow</option><option value="no_one" ${prefs.message_privacy==='no_one'?'selected':''}>No one</option></select></div><div class="field"><label for="commentPrivacy">Who can comment on your posts?</label><select id="commentPrivacy"><option value="everyone" ${prefs.comment_privacy==='everyone'?'selected':''}>Everyone</option><option value="followers" ${prefs.comment_privacy==='followers'?'selected':''}>People who follow you</option><option value="no_one" ${prefs.comment_privacy==='no_one'?'selected':''}>No one</option></select></div><label class="check-row"><input id="notificationsEnabled" type="checkbox" ${prefs.notifications_enabled?'checked':''}> Receive in-app notifications</label><button id="saveCircleupPrivacy">Save privacy settings</button><div id="privacyNotice" class="muted tiny" aria-live="polite"></div></form></section>
 <section class="panel"><h2>Blocked users</h2><p class="muted">Blocking prevents new messages, follows, friend requests, and comments between the two accounts.</p><div>${profiles.filter(x=>(blocks||[]).some(b=>b.blocked_id===x.id)).length?profiles.filter(x=>(blocks||[]).some(b=>b.blocked_id===x.id)).map(x=>`<div class="person-row">${avatarHTML(x)}<div class="person-info"><strong>${escapeHTML(x.display_name||'Member')}</strong><span>@${escapeHTML(x.username||'member')}</span></div><button class="secondary small" onclick="unblockUser('${x.id}')">Unblock</button></div>`).join(''):'<span class="muted tiny">You have not blocked anyone.</span>'}</div><button class="secondary small" onclick="openBlockPicker()">＋ Block someone</button></section>
 <section class="panel"><h2>Muted users</h2><p class="muted">Muted members are hidden from your main feed. They are not notified.</p><div>${profiles.filter(x=>(muted||[]).some(m=>m.muted_id===x.id)).length?profiles.filter(x=>(muted||[]).some(m=>m.muted_id===x.id)).map(x=>`<div class="person-row">${avatarHTML(x)}<div class="person-info"><strong>${escapeHTML(x.display_name||'Member')}</strong><span>@${escapeHTML(x.username||'member')}</span></div><button class="secondary small" onclick="unmuteMember('${x.id}')">Unmute</button></div>`).join(''):'<span class="muted tiny">You have not muted anyone.</span>'}</div></section>
 <section class="panel"><h2>Profile and email</h2><p class="muted">Edit your display name, bio, and profile photos from My profile. Your username is generated from your email and cannot be edited. Email changes require confirmation.</p><button class="secondary" onclick="showView('profile')">Edit profile</button> <button class="secondary" onclick="requestEmailChange()">Change email</button><div id="emailChangeNotice" class="muted tiny"></div></section>
 <section class="panel"><h2>Stay safe</h2><ul class="muted"><li>Never share your password, home address, phone number, or private photos.</li><li>Report posts, comments, profiles, or messages that break the rules.</li><li>Sign out on shared devices.</li><li>Contact a trusted adult or school staff member if someone makes you feel unsafe.</li></ul></section>`;
 $('circleupPrivacyForm').onsubmit=async e=>{e.preventDefault();const btn=$('saveCircleupPrivacy'),notice=$('privacyNotice');btn.disabled=true;try{const values={user_id:currentUser.id,message_privacy:$('messagePrivacy').value,comment_privacy:$('commentPrivacy').value,notifications_enabled:$('notificationsEnabled').checked,updated_at:new Date().toISOString()};const {error}=await db.from('circleup_user_preferences').upsert(values,{onConflict:'user_id'});if(error)throw error;notice.textContent='Privacy settings saved.'}catch(err){notice.textContent='Could not save: '+(err.message||err)}finally{btn.disabled=false}};
 $('passwordChangeForm').onsubmit=async e=>{
  e.preventDefault();const btn=$('changePasswordBtn'),notice=$('passwordNotice');btn.disabled=true;btn.textContent='Updating…';notice.innerHTML='';
  try{
   const current=$('currentPassword').value,n=$('newPassword').value,c=$('confirmNewPassword').value;
   if(n.length<10)throw new Error('Your new password must be at least 10 characters.');
   if(n!==c)throw new Error('The new passwords do not match.');
   if(n===current)throw new Error('Choose a different password from your current one.');
   if(!currentUser.email)throw new Error('Your account email is unavailable. Sign out and back in, then retry.');
   const check=await db.auth.signInWithPassword({email:currentUser.email,password:current});
   if(check.error)throw new Error('Your current password was not accepted.');
   const changed=await db.auth.updateUser({password:n});if(changed.error)throw changed.error;
   $('currentPassword').value='';$('newPassword').value='';$('confirmNewPassword').value='';
   notice.innerHTML='<div class="notice">Password changed successfully.</div>';
  }catch(err){notice.innerHTML=`<div class="notice error">${escapeHTML(err.message||'Could not change password.')}</div>`}
  finally{btn.disabled=false;btn.textContent='Change password'}
 };
}
function decodePostEntities(value){
 const decoder=document.createElement('textarea');
 decoder.innerHTML=String(value??'');
 return decoder.value;
}
function renderPostTextWithTags(value){return escapeHTML(decodePostEntities(value)).replace(/#([a-z0-9_]{1,40})/gi,(m,t)=>`<button class="tag-link" type="button" onclick="openHashtag('${t.toLowerCase()}')">#${t}</button>`)}
async function openHashtag(tag){const clean=String(tag||'').toLowerCase().replace(/[^a-z0-9_]/g,'').slice(0,40);if(!clean)return;const {data:links,error}=await db.from('circleup_post_hashtags').select('post_id').eq('hashtag',clean).limit(100);if(error){alert('Could not load hashtag: '+error.message);return}const ids=(links||[]).map(x=>x.post_id);$('viewTitle').textContent='#'+clean;$('viewContent').innerHTML=`<section class="panel"><h2>#${escapeHTML(clean)}</h2><p class="muted">Posts using this hashtag</p><button class="secondary small" onclick="showView('explore')">Back to Explore</button></section><div id="hashtagPosts"><section class="panel empty">Loading…</section></div>`;if(!ids.length){$('hashtagPosts').innerHTML='<section class="panel empty">No posts use this hashtag yet.</section>';return}const {data:posts,error:e}=await db.from('posts').select('id,author_id,body,image_url,media_type,created_at,profiles!posts_author_id_fkey(id,username,display_name,avatar_url),likes(user_id),comments(id)').in('id',ids).order('created_at',{ascending:false});if(e)throw e;$('hashtagPosts').innerHTML=posts?.length?renderPostCards(posts):'<section class="panel empty">No posts available.</section>'}
async function repostPost(postId){const {data:existing,error:lookupError}=await db.from('circleup_reposts').select('id').eq('user_id',currentUser.id).eq('post_id',postId).maybeSingle();if(lookupError){alert('Could not check repost status: '+lookupError.message);return}if(existing){if(!confirm('Remove your repost?'))return;const {error}=await db.from('circleup_reposts').delete().eq('id',existing.id).eq('user_id',currentUser.id);if(error){alert('Could not remove repost: '+error.message);return}alert('Repost removed.')}else{const commentary=prompt('Add a note to your repost (optional):','');if(commentary===null)return;const {error}=await db.from('circleup_reposts').insert({user_id:currentUser.id,post_id:postId,commentary:commentary.trim().slice(0,500)});if(error){alert('Could not repost: '+error.message);return}alert('Post reposted to your profile and feed.')}if(currentView==='home')await loadFeed();else if(currentView==='profile')await renderProfile();}
async function toggleFeaturedPost(postId){try{const {data:theme,error}=await db.from('circleup_profile_themes').select('featured_post_ids').eq('user_id',currentUser.id).maybeSingle();if(error)throw error;const ids=Array.isArray(theme?.featured_post_ids)?theme.featured_post_ids:[];const next=ids.includes(postId)?ids.filter(x=>x!==postId):[...ids,postId];if(next.length>3)throw new Error('You can feature up to 3 posts.');const {error:saveError}=await db.from('circleup_profile_themes').upsert({user_id:currentUser.id,featured_post_ids:next,updated_at:new Date().toISOString()},{onConflict:'user_id'});if(saveError)throw saveError;await renderProfile()}catch(e){alert('Could not update featured posts: '+(e.message||e))}}
async function togglePinPost(postId){const {data:existing,error}=await db.from('circleup_post_pins').select('post_id').eq('user_id',currentUser.id).eq('post_id',postId).maybeSingle();if(error){alert(error.message);return}const result=existing?await db.from('circleup_post_pins').delete().eq('user_id',currentUser.id).eq('post_id',postId):await db.from('circleup_post_pins').insert({user_id:currentUser.id,post_id:postId});if(result.error){alert('Could not update pinned post: '+result.error.message);return}alert(existing?'Post unpinned.':'Post pinned to your profile.');if(currentView==='profile')await renderProfile();}
async function createSavedCollection(){const name=prompt('Name this saved collection:','Favorites');if(name===null)return;const clean=name.trim();if(!clean)return;const {error}=await db.from('circleup_saved_collections').insert({user_id:currentUser.id,name:clean});if(error){alert('Could not create collection: '+error.message);return}if(currentView==='saved')await renderSavedPosts()}
async function addPostToCollection(postId){const {data:collections,error}=await db.from('circleup_saved_collections').select('id,name').eq('user_id',currentUser.id).order('created_at');if(error){alert(error.message);return}if(!collections?.length){alert('Create a saved collection first from Saved posts.');return}const promptText=collections.map((c,i)=>`${i+1}. ${c.name}`).join('\n');const choice=prompt('Choose a collection by number:\n'+promptText,'1');if(choice===null)return;const c=collections[Number(choice)-1];if(!c){alert('That collection number is not valid.');return}const {error:e}=await db.from('circleup_saved_collection_posts').insert({collection_id:c.id,post_id:postId});if(e&&e.code!=='23505'){alert('Could not add post: '+e.message);return}alert('Added to '+c.name+'.')}
async function loadProfileHighlights(ownerId,containerId,canEdit=false){const box=$(containerId);if(!box)return;const {data:highlights,error}=await db.from('circleup_story_highlights').select('id,title,cover_url,position').eq('user_id',ownerId).order('position').order('created_at');if(error){box.innerHTML=`<span class="muted tiny">Highlights unavailable: ${escapeHTML(error.message)}</span>`;return}if(!highlights?.length){box.innerHTML=canEdit?'<div class="muted tiny">No highlights yet. Add a story to keep it on your profile.</div>':'<div class="muted tiny">No story highlights yet.</div>';return}box.innerHTML=`<div class="highlight-rail">${highlights.map(h=>`<button class="highlight-chip" onclick="openStoryHighlight('${h.id}')"><span class="highlight-cover">${h.cover_url?`<img src="${escapeHTML(h.cover_url)}" alt="">`:'✦'}</span><span>${escapeHTML(h.title)}</span></button>`).join('')}</div>`}
async function addStoryToHighlight(storyId){const {data:story,error:storyError}=await db.from('stories').select('id,user_id,media_url,media_type,caption').eq('id',storyId).eq('user_id',currentUser.id).maybeSingle();if(storyError||!story){alert(storyError?.message||'You can only highlight your own stories.');return}const {data:highlights,error}=await db.from('circleup_story_highlights').select('id,title').eq('user_id',currentUser.id).order('created_at');if(error){alert(error.message);return}let target=null;if(!highlights?.length){const title=prompt('Name your new story highlight:','My stories');if(title===null)return;const {data:created,error:createError}=await db.from('circleup_story_highlights').insert({user_id:currentUser.id,title:title.trim()}).select('id').single();if(createError){alert(createError.message);return}target=created}else{const options=highlights.map((h,i)=>`${i+1}. ${h.title}`).join('\n');const answer=prompt('Choose a highlight number, or type NEW to create one:\n'+options,'1');if(answer===null)return;if(answer.trim().toLowerCase()==='new'){const title=prompt('Name your new highlight:','My stories');if(title===null)return;const {data:created,error:createError}=await db.from('circleup_story_highlights').insert({user_id:currentUser.id,title:title.trim()}).select('id').single();if(createError){alert(createError.message);return}target=created}else target=highlights[Number(answer)-1]}if(!target?.id){alert('That highlight choice was not valid.');return}const {error:addError}=await db.from('circleup_story_highlight_items').insert({highlight_id:target.id,story_id:story.id,media_url:story.media_url,media_type:story.media_type==='video'?'video':'image',caption:story.caption||''});if(addError){alert(addError.code==='23505'?'That story is already in this highlight.':addError.message);return}alert('Story added to your profile highlights.');}
async function openStoryHighlight(id){const {data:h,error}=await db.from('circleup_story_highlights').select('id,title,user_id').eq('id',id).maybeSingle();if(error||!h){alert(error?.message||'Highlight not found.');return}const {data:items,error:e}=await db.from('circleup_story_highlight_items').select('id,media_url,media_type,caption,added_at').eq('highlight_id',id).order('position').order('added_at');if(e){alert(e.message);return}const root=$('viewContent');root.innerHTML=`<section class="panel"><div class="compose-foot"><div><h2>${escapeHTML(h.title)}</h2><p class="muted tiny">Story highlight</p></div><button class="secondary small" onclick="${h.user_id===currentUser.id?'showView(\'profile\')':'showView(\'discover\')'}">Close</button></div>${items?.length?items.map(it=>`${it.media_type==='video'?`<video class="post-image" controls playsinline src="${escapeHTML(it.media_url)}"></video>`:`<img class="post-image" src="${escapeHTML(it.media_url)}" alt="Story highlight">`}<p>${escapeHTML(it.caption||'')}</p>`).join(''):'<div class="empty">This highlight is empty.</div>'}</section>`}
async function requestProfileVerification(){const reason=prompt('Why should your CircleUp profile receive a verification badge? (10–1,000 characters)');if(reason===null)return;const clean=reason.trim();if(clean.length<10||clean.length>1000){alert('Please enter between 10 and 1,000 characters.');return}const {error}=await db.from('circleup_verification_requests').insert({user_id:currentUser.id,reason:clean});if(error){alert(error.code==='23505'?'You already have a pending verification request.':'Could not submit request: '+error.message);return}const n=$('verificationNotice');if(n)n.textContent='Request submitted for admin review.'}
async function renderWeeklyCircleChallenges(){
 const box=$('weeklyCircleChallenges');if(!box||!currentUser)return;
 const now=new Date(),weekStart=new Date(now);weekStart.setHours(0,0,0,0);weekStart.setDate(weekStart.getDate()-((weekStart.getDay()+6)%7));const since=weekStart.toISOString();
 const [posts,stories,polls,likes,storyReactions]=await Promise.all([
  db.from('posts').select('id',{count:'exact',head:true}).eq('author_id',currentUser.id).gte('created_at',since),
  db.from('circleup_story_activity').select('id',{count:'exact',head:true}).eq('user_id',currentUser.id).gte('created_at',since),
  db.from('polls').select('id',{count:'exact',head:true}).eq('creator_id',currentUser.id).gte('created_at',since),
  db.from('likes').select('user_id,posts!likes_post_id_fkey!inner(author_id)').eq('posts.author_id',currentUser.id).gte('created_at',since).limit(300),
  db.from('circleup_story_interactions').select('author_id,stories!inner(user_id)').eq('kind','reaction').eq('stories.user_id',currentUser.id).gte('created_at',since).limit(300)
 ]);
 const bad=[posts,stories,polls,likes,storyReactions].find(x=>x.error);if(bad){box.innerHTML=`<h3 class="section-title">Weekly Circle challenges</h3><p class="muted tiny">Could not load challenge progress: ${escapeHTML(bad.error.message)}</p>`;return}
 const distinctReactors=new Set([...(likes.data||[]).map(x=>x.user_id),...(storyReactions.data||[]).map(x=>x.author_id)]).size;
 const challenges=[{name:'Story starter',desc:'Share 3 Stories this week.',value:stories.count||0,target:3,icon:'◉'},{name:'Conversation starter',desc:'Create 2 community polls.',value:polls.count||0,target:2,icon:'▤'},{name:'Show up in your Circle',desc:'Share 3 feed posts.',value:posts.count||0,target:3,icon:'✦'},{name:'Spread the love',desc:'Get reactions from 5 different people.',value:distinctReactors,target:5,icon:'♥'}];
 const cards=challenges.map(c=>`<article class="weekly-challenge"><div class="compose-foot"><strong>${c.icon} ${c.name}</strong><span class="cu-pill">${Math.min(c.value,c.target)}/${c.target}</span></div><p class="muted tiny">${c.desc}</p><div class="cu-levelbar"><span style="width:${Math.min(100,Math.round(c.value/c.target*100))}%"></span></div>${c.value>=c.target?'<span class="muted tiny">Complete this week</span>':''}</article>`).join('');
 let friends=[];const {data:reqs,error:reqError}=await db.from('friend_requests').select('sender_id,receiver_id').eq('status','accepted').or(`sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`).limit(100);
 if(!reqError){friends=[...new Set((reqs||[]).map(x=>x.sender_id===currentUser.id?x.receiver_id:x.sender_id).filter(id=>id&&!circleUpBlockedIds.has(id)))]}
 let leaderboard='<p class="muted tiny">Add friends to start a private weekly leaderboard. This is never a global ranking.</p>';
 if(friends.length){const ids=[currentUser.id,...friends];const [progress,profiles]=await Promise.all([db.from('circleup_member_progress').select('user_id,xp,level').in('user_id',ids),db.from('profiles').select('id,display_name,username,avatar_url').in('id',ids)]);if(!progress.error&&!profiles.error){const sums=new Map((progress.data||[]).map(x=>[x.user_id,x.xp||0]));const levels=new Map((progress.data||[]).map(x=>[x.user_id,x.level||1]));const profileMap=new Map((profiles.data||[]).map(p=>[p.id,p]));const ranked=ids.map(id=>({id,xp:sums.get(id)||0,level:levels.get(id)||1,p:profileMap.get(id)})).filter(x=>x.p).sort((a,b)=>b.xp-a.xp).slice(0,5);leaderboard=ranked.map((x,i)=>`<div class="person-row"><span class="cu-pill">${i+1}</span>${avatarHTML(x.p)}<div class="person-info"><strong>${escapeHTML(x.p.display_name||x.p.username||'Member')}${x.id===currentUser.id?' (you)':''}</strong><span>Level ${x.level} · ${x.xp} total XP</span></div></div>`).join('')||leaderboard}}
 box.innerHTML=`<div class="muted tiny">THIS WEEK · FRIENDS ONLY</div><h3 class="section-title">Weekly Circle challenges</h3><p class="muted tiny">Small creative goals, not an endless grind. Progress resets each Monday.</p><div class="weekly-challenge-grid">${cards}</div><div class="divider" style="height:1px;background:var(--line,#29404a);margin:16px 0"></div><h3 class="section-title">Friends leaderboard</h3>${leaderboard}`;
}

async function renderProfile(){
 const root=$('viewContent');
 const {data:profile,error:profileError}=await db.from('profiles').select('id,username,display_name,bio,avatar_url,cover_url,created_at,is_verified').eq('id',currentUser.id).maybeSingle();
 if(profileError)throw profileError;
 if(!profile)throw new Error('Your profile could not be found. Try logging out and back in.');
 const {data:bioRestriction,error:bioRestrictionError}=await db.from('member_feature_restrictions').select('can_edit_bio').eq('user_id',currentUser.id).maybeSingle();if(bioRestrictionError)throw bioRestrictionError;const canEditBio=bioRestriction?.can_edit_bio!==false;
 const {data:profileTheme,error:themeError}=await db.from('circleup_profile_themes').select('accent_color,background_color,text_color,banner_url,featured_post_ids').eq('user_id',currentUser.id).maybeSingle();if(themeError)throw themeError;
 myProfile=profile;
 const [{data:memberProgress,error:memberProgressError},{data:memberLoadout,error:memberLoadoutError},{data:memberBadges,error:memberBadgesError},{data:memberCatalog,error:memberCatalogError}]=await Promise.all([
  db.from('circleup_member_progress').select('xp,level').eq('user_id',currentUser.id).maybeSingle(),
  db.from('circleup_member_loadout').select('equipped_title_code').eq('user_id',currentUser.id).maybeSingle(),
  db.from('circleup_member_equipped_badges').select('achievement_code').eq('user_id',currentUser.id),
  db.from('circleup_achievement_catalog').select('code,name,icon,symbol_image_url,is_title,rarity')
 ]);
 if(memberProgressError)throw memberProgressError;if(memberLoadoutError)throw memberLoadoutError;if(memberBadgesError)throw memberBadgesError;if(memberCatalogError)throw memberCatalogError;
 const memberCatalogMap=new Map((memberCatalog||[]).map(a=>[a.code,a]));
 const memberTitle=memberCatalogMap.get(memberLoadout?.equipped_title_code);
 const memberBadgeItems=(memberBadges||[]).map(b=>memberCatalogMap.get(b.achievement_code)).filter(Boolean);
 const [{count:followers,error:followersError},{count:following,error:followingError},{data:posts,error:postsError}]=await Promise.all([
  db.from('follows').select('*',{count:'exact',head:true}).eq('following_id',currentUser.id),
  db.from('follows').select('*',{count:'exact',head:true}).eq('follower_id',currentUser.id),
  db.from('posts').select('id,author_id,body,image_url,media_type,created_at,likes(user_id),comments(id)').eq('author_id',currentUser.id).order('created_at',{ascending:false}).limit(50)
 ]);
 if(followersError)throw followersError;if(followingError)throw followingError;if(postsError)throw postsError;
 const {data:myPins,error:pinsError}=await db.from('circleup_post_pins').select('post_id').eq('user_id',currentUser.id);if(pinsError)throw pinsError;const pinnedIds=new Set((myPins||[]).map(x=>x.post_id));const featuredIds=new Set(Array.isArray(profileTheme?.featured_post_ids)?profileTheme.featured_post_ids:[]);const profilePosts=[...(posts||[])].sort((a,b)=>(Number(featuredIds.has(b.id))-Number(featuredIds.has(a.id)))||(Number(pinnedIds.has(b.id))-Number(pinnedIds.has(a.id)))||new Date(b.created_at)-new Date(a.created_at));
 root.innerHTML=`<section class="panel"><div class="profile-cover" style="${(profileTheme?.banner_url||profile.cover_url)?`background-image:url(&quot;${escapeHTML(profileTheme?.banner_url||profile.cover_url)}&quot;)`:``}"></div><div class="profile-top">${avatarHTML(profile,true)}<div style="min-width:0"><h2 class="${profile.id===currentUser.id?'cu-own-name':''}" style="margin:0">${escapeHTML(profile.display_name||'New Member')} ${profile.id===currentUser.id?'<span class="cu-own-badge"></span>':''} ${profile.is_verified?'<span class="verified-mark" title="Verified by CircleUp">✓</span>':''}</h2><div class="muted">@${escapeHTML(profile.username||'member')}</div></div></div><p>${escapeHTML(profile.bio||'You have not added a bio yet.')}</p><div class="profile-stats"><span><strong>${(posts||[]).length}</strong> posts</span><span><strong>${followers||0}</strong> followers</span><span><strong>${following||0}</strong> following</span></div>${profileIdentityHTML(memberProgress?.level,memberTitle,memberBadgeItems)}<div class="muted tiny">Member since ${new Date(profile.created_at).toLocaleDateString()}</div></section>
 <section class="panel" style="border-color:${escapeHTML(profileTheme?.accent_color||'#19b6b0')};background:${escapeHTML(profileTheme?.background_color||'#102a32')};color:${escapeHTML(profileTheme?.text_color||'#f4fbfb')}"><div class="profile-cover" style="${(profileTheme?.banner_url||profile.cover_url)?`background-image:url(&quot;${escapeHTML(profileTheme?.banner_url||profile.cover_url)}&quot;)`:``}"></div><div class="profile-top">${avatarHTML(profile,true)}<div><h2 style="margin:0">${escapeHTML(profile.display_name||'New Member')}</h2><div>@${escapeHTML(profile.username||'member')}</div></div></div><p>${escapeHTML(profile.bio||'You have not added a bio yet.')}</p><div class="muted tiny">Your profile theme preview</div></section>
 <section class="panel"><div class="compose-foot"><h3 class="section-title">Story highlights</h3><span class="muted tiny">Saved to your profile</span></div><div id="myHighlights"></div></section>
 <section class="panel"><h3 class="section-title">Customize your profile theme</h3><p class="muted tiny">Choose colors for your profile. Your regular profile information and security settings stay unchanged.</p><form id="profileThemeForm"><div class="split"><div class="field"><label for="themeAccent">Accent color</label><input id="themeAccent" type="color" value="${escapeHTML(profileTheme?.accent_color||'#19b6b0')}"></div><div class="field"><label for="themeBackground">Background color</label><input id="themeBackground" type="color" value="${escapeHTML(profileTheme?.background_color||'#102a32')}"></div><div class="field"><label for="themeText">Text color</label><input id="themeText" type="color" value="${escapeHTML(profileTheme?.text_color||'#f4fbfb')}"></div><div class="field"><label for="themeBanner">Banner image URL (optional)</label><input id="themeBanner" type="url" maxlength="1000" placeholder="https://…" value="${escapeHTML(profileTheme?.banner_url||'')}"></div></div><button type="submit" id="saveThemeBtn">Save theme</button><span id="themeNotice" class="muted tiny" style="margin-left:10px"></span></form></section>
 <section class="panel"><h3 class="section-title">Profile verification</h3><p class="muted tiny">Request a verified badge. An administrator reviews requests before a badge is added.</p><button class="secondary" onclick="requestProfileVerification()">Request verification</button><span id="verificationNotice" class="muted tiny" style="margin-left:10px"></span></section>
 <section class="panel"><h3 class="section-title">Edit your profile</h3><form id="editProfileForm"><div class="field"><label for="editDisplayName">Display name</label><input id="editDisplayName" maxlength="60" required value="${escapeHTML(profile.display_name||'')}"></div><div class="field"><label>Username</label><div class="muted tiny">@${escapeHTML(profile.username||'member')} · generated from your email and cannot be changed.</div></div><div class="field"><label for="editBio">Bio</label><textarea id="editBio" maxlength="300" placeholder="A little about you…" ${canEditBio?'':'disabled'}>${escapeHTML(profile.bio||'')}</textarea>${canEditBio?'':'<div class="muted tiny">Bio editing has been disabled by a CircleUp administrator. You can still edit the other parts of your profile.</div>'}</div><div class="field"><label for="editAvatar">Profile picture (JPG, PNG, WebP, GIF; max 5 MB)</label><input id="editAvatar" type="file" accept="image/jpeg,image/png,image/webp,image/gif"></div><div class="field"><label for="editCover">Profile cover photo (JPG, PNG, WebP, GIF; max 5 MB)</label><input id="editCover" type="file" accept="image/jpeg,image/png,image/webp,image/gif"></div><button id="saveProfileBtn" type="submit">Save profile</button><span id="profileNotice" class="muted tiny" style="margin-left:10px"></span></form></section>
 <section class="panel"><div class="compose-foot"><h3 class="section-title">Your reposts</h3><span class="muted tiny">Posts you have shared again</span></div><div id="myReposts" class="muted tiny">Loading reposts…</div></section>
 <h2 class="section-title">Your posts</h2><div id="myProfilePosts">${profilePosts.length?profilePosts.map(p=>`<article class="panel"><div class="muted tiny">${featuredIds.has(p.id)?'★ Featured · ':''}${pinnedIds.has(p.id)?'⌖ Pinned · ':''}${timeAgo(p.created_at)}</div><div class="post-body">${escapeHTML(p.body||'')}</div>${p.image_url?`<img class="post-image" src="${escapeHTML(p.image_url)}" alt="Your post" loading="lazy">`:''}<div class="post-actions"><span class="muted tiny">♥ ${(p.likes||[]).length} likes · ${(p.comments||[]).length} comments</span><button class="secondary small" onclick="togglePinPost('${p.id}')">${pinnedIds.has(p.id)?'Unpin':'Pin to profile'}</button><button class="secondary small" onclick="toggleFeaturedPost('${p.id}')">${featuredIds.has(p.id)?'Unfeature':'Feature post'}</button><button class="secondary small" onclick="deleteProfilePost('${p.id}')">Delete post</button></div></article>`).join(''):'<section class="panel empty"><div class="symbol">◉</div><strong>No posts yet</strong><p>Your posts will appear here after you share something.</p><button onclick="showView(\'home\')">Create a post</button></section>'}</div>`;
 await loadProfileHighlights(currentUser.id,'myHighlights',true);
 const {data:myReposts,error:myRepostsError}=await db.from('circleup_reposts').select('id,post_id,commentary,created_at').eq('user_id',currentUser.id).order('created_at',{ascending:false}).limit(30);
 if(myRepostsError){$('myReposts').textContent='Could not load reposts: '+myRepostsError.message;}else if(!myReposts?.length){$('myReposts').textContent='You have not reposted anything yet.';}else{const ids=myReposts.map(x=>x.post_id);const {data:repostPosts,error:repostPostsError}=await db.from('posts').select('id,body,author_id,created_at').in('id',ids);if(repostPostsError){$('myReposts').textContent='Could not load reposted posts.';}else{const byId=new Map((repostPosts||[]).map(p=>[p.id,p]));$('myReposts').innerHTML=myReposts.map(r=>{const p=byId.get(r.post_id);return p?`<div class="person-row"><div class="person-info"><strong>${escapeHTML((p.body||'Media post').slice(0,110))}</strong><span>${r.commentary?escapeHTML(r.commentary)+' · ':''}${timeAgo(r.created_at)}</span></div><button class="secondary small" onclick="location.hash='post-${p.id}';showView('home')">Open</button></div>`:''}).join('')||'Those posts are no longer available.';}}
 $('profileThemeForm').onsubmit=async e=>{e.preventDefault();const btn=$('saveThemeBtn'),notice=$('themeNotice');btn.disabled=true;btn.textContent='Saving…';try{const theme={user_id:currentUser.id,accent_color:$('themeAccent').value,background_color:$('themeBackground').value,text_color:$('themeText').value,banner_url:$('themeBanner').value.trim()||null,updated_at:new Date().toISOString()};const {error}=await db.from('circleup_profile_themes').upsert(theme,{onConflict:'user_id'});if(error)throw error;notice.textContent='Theme saved.';await renderProfile()}catch(err){notice.textContent=err.message||'Could not save theme.';notice.style.color='#ffb7c4'}finally{btn.disabled=false;btn.textContent='Save theme'}};
 $('editProfileForm').onsubmit=async e=>{e.preventDefault();const btn=$('saveProfileBtn'),notice=$('profileNotice');btn.disabled=true;btn.textContent='Saving…';notice.textContent='';try{const display_name=$('editDisplayName').value.trim();const username=profile.username;const bio=canEditBio?$('editBio').value.trim():(profile.bio||'');if(display_name.length<1)throw new Error('Please enter a display name.');const file=$('editAvatar').files[0],coverFile=$('editCover').files[0];let avatar_url=profile.avatar_url,cover_url=profile.cover_url||null;if(file)avatar_url=await uploadCircleImage(file,'avatars');if(coverFile)cover_url=await uploadCircleImage(coverFile,'covers');const {data:updated,error}=await db.from('profiles').update({display_name,username,bio,avatar_url,cover_url,updated_at:new Date().toISOString()}).eq('id',currentUser.id).select('id,username,display_name,bio,avatar_url,cover_url,created_at,is_verified').maybeSingle();if(error)throw error;if(!updated)throw new Error('Profile was not updated. Check your profile permissions and try again.');myProfile=updated;$('miniName').textContent=updated.display_name;$('miniHandle').textContent='@'+updated.username;$('miniAvatar').innerHTML=updated.avatar_url?`<img src="${escapeHTML(updated.avatar_url)}" alt="">`:escapeHTML(initials(updated.display_name));notice.textContent='Profile saved.';await renderProfile()}catch(err){notice.textContent=err.message||'Could not save profile.';notice.style.color='#ffb7c4'}finally{btn.disabled=false;btn.textContent='Save profile'}};
}
async function deleteProfilePost(id){if(!confirm('Delete this post? This cannot be undone.'))return;const {error}=await db.from('posts').delete().eq('id',id).eq('author_id',currentUser.id);if(error){alert('Could not delete post: '+error.message);return}await renderProfile()}

async function openPublicProfile(id){if(!id)return;if(id===currentUser?.id){showView('profile');return}publicProfileId=id;showView('publicProfile')}
async function renderPublicProfile(){const root=$('viewContent');const id=publicProfileId;if(!id){root.innerHTML='<section class="panel empty">Choose a member to view their profile.</section>';return}root.innerHTML='<section class="panel empty">Loading member profile…</section>';const [{data:profile,error:profileError},{data:posts,error:postsError},{count:followers,error:followersError},{count:following,error:followingError}]=await Promise.all([db.from('profiles').select('id,username,display_name,bio,avatar_url,cover_url,created_at,is_verified').eq('id',id).maybeSingle(),db.from('posts').select('id,author_id,body,image_url,media_type,created_at,profiles!posts_author_id_fkey(id,username,display_name,avatar_url),likes(user_id),comments(id)').eq('author_id',id).order('created_at',{ascending:false}).limit(50),db.from('follows').select('*',{count:'exact',head:true}).eq('following_id',id),db.from('follows').select('*',{count:'exact',head:true}).eq('follower_id',id)]);if(profileError)throw profileError;if(postsError)throw postsError;if(followersError)throw followersError;if(followingError)throw followingError;if(!profile){root.innerHTML='<section class="panel empty">This profile is unavailable.</section>';return}const [{data:publicTheme,error:publicThemeError},{data:publicProgress,error:publicProgressError},{data:publicLoadout,error:publicLoadoutError},{data:publicBadges,error:publicBadgesError},{data:publicCatalog,error:publicCatalogError}]=await Promise.all([db.from('circleup_profile_themes').select('accent_color,background_color,text_color,banner_url,featured_post_ids').eq('user_id',id).maybeSingle(),db.from('circleup_member_progress').select('xp,level').eq('user_id',id).maybeSingle(),db.from('circleup_member_loadout').select('equipped_title_code').eq('user_id',id).maybeSingle(),db.from('circleup_member_equipped_badges').select('achievement_code').eq('user_id',id),db.from('circleup_achievement_catalog').select('code,name,icon,symbol_image_url,rarity')]);if(publicThemeError)throw publicThemeError;if(publicProgressError)throw publicProgressError;if(publicLoadoutError)throw publicLoadoutError;if(publicBadgesError)throw publicBadgesError;if(publicCatalogError)throw publicCatalogError;const publicCatalogMap=new Map((publicCatalog||[]).map(a=>[a.code,a]));const publicTitle=publicCatalogMap.get(publicLoadout?.equipped_title_code);const publicBadgeItems=(publicBadges||[]).map(b=>publicCatalogMap.get(b.achievement_code)).filter(Boolean);const publicFeaturedIds=new Set(Array.isArray(publicTheme?.featured_post_ids)?publicTheme.featured_post_ids:[]);(posts||[]).sort((a,b)=>(Number(publicFeaturedIds.has(b.id))-Number(publicFeaturedIds.has(a.id)))||new Date(b.created_at)-new Date(a.created_at));const {data:myFollow,error:myFollowError}=await db.from('follows').select('follower_id').eq('follower_id',currentUser.id).eq('following_id',id).maybeSingle();if(myFollowError)throw myFollowError;const {data:request,error:requestError}=await db.from('friend_requests').select('id,status,sender_id,receiver_id').or(`and(sender_id.eq.${currentUser.id},receiver_id.eq.${id}),and(sender_id.eq.${id},receiver_id.eq.${currentUser.id})`).maybeSingle();if(requestError)throw requestError;let friendButton=`<button onclick="sendFriendRequest('${profile.id}')">Add friend</button>`;if(request?.status==='accepted')friendButton='<button class="secondary" disabled>Already friends</button>';else if(request?.status==='pending')friendButton=`<button class="secondary" disabled>${request.sender_id===currentUser.id?'Request sent':'Request pending'}</button>`;root.innerHTML=`<section class="panel" style="border-color:${/^#[0-9a-f]{6}$/i.test(publicTheme?.accent_color||'')?publicTheme.accent_color:'#2a3b52'};background:${/^#[0-9a-f]{6}$/i.test(publicTheme?.background_color||'')?publicTheme.background_color:'#10252a'};color:${/^#[0-9a-f]{6}$/i.test(publicTheme?.text_color||'')?publicTheme.text_color:'#edf4ff'}"><button class="secondary small" onclick="showView('discover')">← Back to Discover</button><div class="profile-cover" style="${(publicTheme?.banner_url||profile.cover_url)?`background-image:url(&quot;${escapeHTML(publicTheme?.banner_url||profile.cover_url)}&quot;)`:''}"></div><div class="profile-top">${avatarHTML(profile,true)}<div style="min-width:0"><h2 style="margin:0">${escapeHTML(profile.display_name||'CircleUp member')} ${profile.is_verified?'<span class="verified-mark" title="Verified by CircleUp">✓</span>':''}</h2><div class="muted">@${escapeHTML(profile.username||'member')}</div></div></div><p>${escapeHTML(profile.bio||'This member has not added a bio yet.')}</p><div class="profile-stats"><span><strong>${(posts||[]).length}</strong> posts</span><span><strong>${followers||0}</strong> followers</span><span><strong>${following||0}</strong> following</span></div>${profileIdentityHTML(publicProgress?.level,publicTitle,publicBadgeItems)}<div class="compose-foot"><button class="${myFollow?'secondary':''}" onclick="toggleFollow('${profile.id}',${!!myFollow})">${myFollow?'Following · Unfollow':'＋ Follow'}</button>${friendButton}<button class="secondary" onclick="newConversationWith('${escapeHTML(profile.username)}')">Message</button><button class="secondary small" onclick="reportUser('${profile.id}')">Report profile</button></div><div class="muted tiny" style="margin-top:10px">Member since ${new Date(profile.created_at).toLocaleDateString()}</div></section><section class="panel"><h3 class="section-title">Story highlights</h3><div id="publicHighlights"></div></section><h2 class="section-title">${escapeHTML(profile.display_name||'Member')}'s posts</h2><div id="publicProfilePosts">${(posts||[]).length?renderPostCards(posts):'<section class="panel empty"><strong>No posts yet</strong><p>This member has not shared any posts.</p></section>'}</div>`;await loadProfileHighlights(id,'publicHighlights',false);const {data:saved}=await db.from('saved_posts').select('post_id').eq('user_id',currentUser.id);savedPostIds=new Set((saved||[]).map(x=>x.post_id));const postsBox=$('publicProfilePosts');if(postsBox&&posts?.length)postsBox.innerHTML=renderPostCards(posts)}
async function renderStories(){const root=$('viewContent');root.innerHTML=`<section class="panel"><div class="compose-foot"><div><h2 style="margin:0">Stories</h2><p class="muted tiny">Short-lived updates disappear after 24 hours.</p></div><button onclick="createStory()">＋ Add story</button></div><div id="storyRail" class="story-rail"><span class="muted tiny">Loading stories…</span></div></section><section class="panel empty"><strong>Keep it in the moment</strong><p>Share a photo or short video with your CircleUp community.</p><button onclick="createStory()">Create a story</button></section>`;await loadStoryRail()}
async function loadStoryRail(){const rail=$('storyRail');if(!rail||!currentUser)return;const {data,error}=await db.from('stories').select('id,user_id,media_url,media_type,caption,created_at,expires_at,profiles!stories_user_id_fkey(id,username,display_name,avatar_url)').gt('expires_at',new Date().toISOString()).order('created_at',{ascending:false}).limit(80);if(error){rail.innerHTML='<span class="muted tiny">Stories are temporarily unavailable.</span>';return}const rows=data||[];const own=rows.filter(x=>x.user_id===currentUser.id);const other=rows.filter(x=>x.user_id!==currentUser.id);rail.innerHTML=`<button class="story-tile" onclick="createStory()"><span class="avatar big">＋</span><strong>Your story</strong><span class="muted tiny">Add update</span></button>`+other.map(st=>{const pr=st.profiles||{};return `<button class="story-tile" onclick="viewStory('${st.id}')">${pr.avatar_url?`<img src="${escapeHTML(pr.avatar_url)}" alt="">`:`<span class="avatar big">${escapeHTML(initials(pr.display_name||pr.username))}</span>`}<strong>${escapeHTML(pr.display_name||pr.username||'Member')}</strong><span class="muted tiny">${timeAgo(st.created_at)}</span></button>`}).join('')+own.map(st=>`<button class="story-tile" onclick="viewStory('${st.id}')"><span class="avatar big">${st.media_type==='video'?'▶':'◉'}</span><strong>Your story</strong><span class="muted tiny">${timeAgo(st.created_at)}</span></button>`).join('')}
async function createStory(){const picker=document.createElement('input');picker.type='file';picker.accept='image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime';picker.setAttribute('capture','environment');picker.onchange=async()=>{const file=picker.files?.[0];if(!file)return;const draftKey='circleup_story_draft_'+currentUser.id;let draft={};try{draft=JSON.parse(localStorage.getItem(draftKey)||'{}')}catch(e){}try{const caption=(prompt('Add a caption (optional):',draft.caption||'')||'').trim().slice(0,300);const sticker_text=(prompt('Add a text sticker (optional):',draft.sticker_text||'')||'').trim().slice(0,80);const filterChoice=prompt('Choose a Story filter: 0 None, 1 Vivid, 2 Mono, 3 Warm, 4 Cool',draft.filterChoice||'0')||'0';const filter_key=({'0':'none','1':'vivid','2':'mono','3':'warm','4':'cool'})[filterChoice.trim()]||'none';const musicInput=(prompt('Add a music link (optional — YouTube, Spotify, SoundCloud, or Bandcamp):',draft.music_url||'')||'').trim();const music_url=musicInput?validateMusicLink(musicInput):null;const poll_question=(prompt('Add a Story poll question (optional):',draft.poll_question||'')||'').trim().slice(0,120)||null;let poll_options=[];if(poll_question){poll_options=(prompt('Enter 2–4 poll choices separated by commas:',(draft.poll_options||[]).join(', '))||'').split(',').map(x=>x.trim().slice(0,40)).filter(Boolean).slice(0,4);if(poll_options.length<2){poll_question=null;poll_options=[]}}try{localStorage.setItem(draftKey,JSON.stringify({caption,sticker_text,filterChoice,music_url,poll_question,poll_options}))}catch(e){}let media_url,media_type;if(file.type.startsWith('video/')){media_url=await uploadCircleVideo(file,'stories');media_type='video'}else{media_url=await uploadCircleImage(file,'stories');media_type='image'}const {error}=await db.from('stories').insert({user_id:currentUser.id,media_url,media_type,caption,sticker_text,filter_key,music_url,poll_question,poll_options,expires_at:new Date(Date.now()+24*60*60*1000).toISOString()});if(error)throw error;try{localStorage.removeItem(draftKey)}catch(e){}await loadStoryRail();alert('Story posted. It will expire in 24 hours.')}catch(e){alert('Could not post story: '+(e.message||e))}};picker.click()}
async function viewStory(id){
 const {data:st,error}=await db.from('stories').select('id,user_id,media_url,media_type,caption,sticker_text,filter_key,music_url,poll_question,poll_options,created_at,expires_at,profiles!stories_user_id_fkey(id,username,display_name,avatar_url)').eq('id',id).gt('expires_at',new Date().toISOString()).maybeSingle();
 if(error||!st){alert(error?.message||'This story has expired.');await loadStoryRail();return}
 const pr=st.profiles||{};
 const filterCSS=({vivid:'saturate(1.45) contrast(1.08)',mono:'grayscale(1)',warm:'sepia(.28) saturate(1.25)',cool:'hue-rotate(12deg) saturate(1.1)'})[st.filter_key]||'none';const content=st.media_type==='video'?`<video style="filter:${filterCSS}" controls autoplay playsinline src="${escapeHTML(st.media_url)}"></video>`:`<img style="filter:${filterCSS}" src="${escapeHTML(st.media_url)}" alt="Story">`;
 const {data:interactions,error:interactionError}=await db.from('circleup_story_interactions').select('id,author_id,kind,reaction,message,created_at').eq('story_id',st.id).order('created_at',{ascending:false}).limit(60);
 if(interactionError){alert('Could not load Story interactions: '+interactionError.message);return}
 const peopleIds=[...new Set((interactions||[]).map(x=>x.author_id))];let people=[];
 if(peopleIds.length){const result=await db.from('profiles').select('id,username,display_name').in('id',peopleIds);if(!result.error)people=result.data||[]}
 const peopleMap=new Map(people.map(x=>[x.id,x]));
 const isOwn=st.user_id===currentUser.id;
 const reactions=(interactions||[]).filter(x=>x.kind==='reaction');
 const reactionCounts=['❤️','😂','🔥','👏','😍'].map(e=>({emoji:e,count:reactions.filter(x=>x.reaction===e).length})).filter(x=>x.count);
 const myReaction=reactions.find(x=>x.author_id===currentUser.id)?.reaction;
 const interactionPanel=isOwn?`<div class="story-responses"><strong>Story reactions & replies</strong>${reactionCounts.length?`<div class="story-reaction-counts">${reactionCounts.map(x=>`<span class="cu-pill">${x.emoji} ${x.count}</span>`).join('')}</div>`:'<p class="muted tiny">No reactions yet. Your friends can react or reply privately.</p>'}${(interactions||[]).filter(x=>x.kind==='reply').map(x=>`<div class="story-response"><strong>${escapeHTML(peopleMap.get(x.author_id)?.display_name||'Member')}</strong><span>${escapeHTML(x.message||'')}</span><small>${timeAgo(x.created_at)}</small></div>`).join('')}</div>`:`<div class="story-actions"><div class="story-reaction-buttons">${['❤️','😂','🔥','👏','😍'].map(e=>`<button class="secondary small ${myReaction===e?'cu-equipped':''}" onclick="reactToStory('${st.id}','${e}')">${e}</button>`).join('')}</div><button onclick="replyToStory('${st.id}','${escapeHTML(pr.username||'') }')">Reply privately</button></div>`;
 let pollMarkup='';const pollOptions=Array.isArray(st.poll_options)?st.poll_options:[];if(st.poll_question&&pollOptions.length>=2){const voteRes=await db.from('circleup_story_poll_votes').select('voter_id,option_index').eq('story_id',st.id);const votes=voteRes.error?[]:(voteRes.data||[]);const myVote=votes.find(v=>v.voter_id===currentUser.id);pollMarkup=`<div class="story-actions"><strong>${escapeHTML(st.poll_question)}</strong><div class="story-poll-options">${pollOptions.map((option,i)=>{const count=votes.filter(v=>v.option_index===i).length;return `<button class="secondary small" ${isOwn||myVote?'disabled':''} onclick="voteOnStory('${st.id}',${i})">${escapeHTML(option)}${isOwn?` · ${count}`:myVote&&myVote.option_index===i?' · Your vote':''}</button>`}).join('')}</div>${myVote?'<span class="muted tiny">Your vote has been recorded.</span>':isOwn?'<span class="muted tiny">Poll results are visible to you.</span>':''}</div>`}
 const musicMarkup=st.music_url?`<p class="muted tiny">♫ <a href="${escapeHTML(st.music_url)}" target="_blank" rel="noopener noreferrer">Open the song link</a></p>`:'';
 const root=$('viewContent');
 root.innerHTML=`<section class="panel story-viewer"><div class="compose-foot"><div><strong>${escapeHTML(pr.display_name||'CircleUp member')}</strong><div class="muted tiny">@${escapeHTML(pr.username||'member')} · ${timeAgo(st.created_at)}</div></div><button class="secondary small" onclick="showView('home')">Close</button></div><div class="story-media-wrap">${content}${st.sticker_text?`<div class="story-text-sticker">${escapeHTML(st.sticker_text)}</div>`:''}</div><div class="story-caption">${escapeHTML(st.caption||'')}</div>${musicMarkup}${pollMarkup}${interactionPanel}${isOwn?`<div class="compose-foot"><button class="secondary" onclick="addStoryToHighlight('${st.id}')">＋ Add to highlight</button><button class="danger" onclick="deleteStory('${st.id}')">Delete story</button></div>`:''}</section>`;
}
async function reactToStory(storyId,emoji){
 if(!['❤️','😂','🔥','👏','😍'].includes(emoji))return;
 const {data:existing,error:findError}=await db.from('circleup_story_interactions').select('id,reaction').eq('story_id',storyId).eq('author_id',currentUser.id).eq('kind','reaction').maybeSingle();
 if(findError){alert(findError.message);return}
 if(existing?.reaction===emoji){const {error}=await db.from('circleup_story_interactions').delete().eq('id',existing.id);if(error){alert(error.message);return}}
 else{if(existing){const {error:delError}=await db.from('circleup_story_interactions').delete().eq('id',existing.id);if(delError){alert(delError.message);return}}const {error}=await db.from('circleup_story_interactions').insert({story_id:storyId,author_id:currentUser.id,kind:'reaction',reaction:emoji});if(error){alert(error.message);return}}
 await viewStory(storyId);await refreshNotificationCount();
}
async function replyToStory(storyId,username){
 const reply=prompt('Write a private reply to this Story (up to 1,000 characters):');if(reply===null)return;const clean=reply.trim();if(!clean||clean.length>1000){alert('Replies must be between 1 and 1,000 characters.');return}
 const {data:story,error}=await db.from('stories').select('id,user_id,caption').eq('id',storyId).gt('expires_at',new Date().toISOString()).maybeSingle();if(error||!story){alert(error?.message||'This Story has expired.');return}
 try{await submitModeratedContent({action:'send-message-request',receiver_id:story.user_id,body:`Replying to your Story: ${clean}`});const tracked=await db.from('circleup_story_interactions').insert({story_id:storyId,author_id:currentUser.id,kind:'reply',message:'Sent a private reply. Check Message requests.'});if(tracked.error)console.warn('Private reply sent, but Story activity could not be linked:',tracked.error.message);alert('Private reply sent as a message request. They will see it in Message requests.');await refreshNotificationCount()}catch(e){alert('Could not send private reply: '+(e.message||e))}
}

async function voteOnStory(storyId,optionIndex){const {error}=await db.from('circleup_story_poll_votes').insert({story_id:storyId,voter_id:currentUser.id,option_index:optionIndex});if(error){alert(error.code==='23505'?'You have already voted in this Story poll.':error.message);return}await viewStory(storyId)}
async function deleteStory(id){if(!confirm('Delete this story?'))return;const {error}=await db.from('stories').delete().eq('id',id).eq('user_id',currentUser.id);if(error){alert(error.message);return}await showView('home')}
function startChristmasCountdown(){if(window.circleUpChristmasCountdownTimer)clearInterval(window.circleUpChristmasCountdownTimer);const tick=()=>{const now=new Date();let year=now.getFullYear();let target=new Date(year,11,25,0,0,0,0);if(now>=target)target=new Date(year+1,11,25,0,0,0,0);let ms=Math.max(0,target-now);const days=Math.floor(ms/86400000);ms%=86400000;const hours=Math.floor(ms/3600000);ms%=3600000;const minutes=Math.floor(ms/60000);ms%=60000;const seconds=Math.floor(ms/1000);const put=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=String(value).padStart(2,'0')};put('cuClockDays',days);put('cuClockHours',hours);put('cuClockMinutes',minutes);put('cuClockSeconds',seconds);const label=document.getElementById('cuChristmasCountdownLabel');if(label)label.textContent='Until December 25, '+target.getFullYear()};tick();window.circleUpChristmasCountdownTimer=setInterval(tick,1000)}
async function renderHome(){const root=$('viewContent');root.innerHTML=`<section class="panel cu-xmas-countdown" id="cuChristmasCountdown" style="${circleUpChristmasControls.countdownEnabled===false?'display:none;':''}"><div><div class="cu-advent-kicker">COUNTDOWN TO CHRISTMAS</div><h3>Christmas Day</h3><div class="muted tiny" id="cuChristmasCountdownLabel">Counting down to December 25</div></div><div class="cu-clock-digits" aria-live="off"><div class="cu-clock-unit"><strong id="cuClockDays">00</strong><span>Days</span></div><div class="cu-clock-unit"><strong id="cuClockHours">00</strong><span>Hours</span></div><div class="cu-clock-unit"><strong id="cuClockMinutes">00</strong><span>Minutes</span></div><div class="cu-clock-unit"><strong id="cuClockSeconds">00</strong><span>Seconds</span></div></div></section><section class="panel cu-recap" id="whileAwayCard"><div class="muted tiny">YOUR CIRCLEUP RECAP</div><strong>Loading your recap…</strong></section><section class="panel cu-christmas-advent" id="christmasAdventPanel"><div class="cu-advent-heading"><div><div class="cu-advent-kicker">CIRCLEUP CHRISTMAS</div><h2>Advent Calendar</h2><p>Open one door each day and earn <strong>25 snowflakes</strong>. Spend them in the Christmas Shop.</p></div><div class="cu-snowflake-balance"><span>YOUR SNOWFLAKES</span><strong id="cuSnowflakeBalance">0 ❄</strong></div></div><div id="cuAdventFeature"><div id="cuAdventStatus" class="cu-advent-status">Loading your Christmas calendar…</div><div id="cuAdventDoors" class="cu-advent-doors"></div></div><div id="cuShopFeature"><div class="cu-shop-head"><div><div class="cu-advent-kicker">SPEND YOUR SNOWFLAKES</div><h3>Christmas Shop</h3></div><span class="cu-shop-note">Seasonal items</span></div><div id="cuChristmasShop" class="cu-christmas-shop"><span class="muted tiny">Loading shop…</span></div></div></section><section class="panel cu-halloween-panel" id="halloweenTreatPanel" style="display:none"><div class="cu-advent-heading"><div><div class="cu-advent-kicker">CIRCLEUP HALLOWEEN</div><h2>Trick or Treat!</h2><p>Visit one new house each day in October. Collect <strong>25 pieces of candy</strong> at every stop. Future days stay locked until their date.</p></div><div class="cu-snowflake-balance cu-halloween-balance"><span>YOUR CANDY</span><strong id="cuHalloweenCandyBalance">0 🍬</strong></div></div><div id="cuHalloweenTreatStatus" class="cu-advent-status">Loading the neighborhood…</div><div id="cuHalloweenTreatDoors" class="cu-advent-doors"></div><div id="cuHalloweenShopFeature" class="cu-halloween-shop" style="display:none;margin-top:18px;padding-top:15px"><div class="cu-shop-head"><div><div class="cu-advent-kicker">SPEND YOUR CANDY</div><h3>Halloween Shop</h3><p class="muted tiny">Permanent collectibles · saved to your Vault · candy carries over between years</p></div><span class="cu-shop-note">Open year-round</span></div><div id="cuHalloweenShopStatus" class="cu-advent-status" aria-live="polite">Loading Halloween collectibles…</div><div id="cuHalloweenShopItems" class="cu-halloween-shop-grid"></div></div></section><section class="panel cu-easter-panel" id="easterSeasonalPanel" style="display:none"><div class="cu-advent-heading cu-easter-heading"><div><div class="cu-advent-kicker">CIRCLEUP EASTER</div><h2>Hidden Easter Egg Hunt</h2><p>Look around CircleUp for little pieces of eggs peeking out from behind the interface. Click the visible piece to collect it.</p></div><div class="cu-easter-balance"><span class="tiny">YOUR EASTER EGGS</span><strong id="cuEasterBalance">0 🥚</strong></div></div><div id="cuEasterStatus" class="cu-advent-status" aria-live="polite">Checking the Easter event…</div><div id="cuEasterShopFeature" style="display:none"><div class="cu-shop-head"><div><div class="cu-advent-kicker">SPEND YOUR EASTER EGGS</div><h3>Easter Shop</h3></div><span class="cu-shop-note">Permanent cosmetics · added to Inventory</span></div><div id="cuEasterShop" class="cu-easter-shop"><span class="muted tiny">Loading Easter Shop…</span></div></div></section><section class="panel"><div class="compose-foot"><div><strong>Stories</strong><div class="muted tiny">Photos and short clips disappear after 24 hours.</div></div><button class="secondary small" onclick="createStory()">＋ Add story</button></div><div id="storyRail" class="story-rail"><span class="muted tiny">Loading stories…</span></div></section><section class="panel compose"><div class="compose-head">${avatarHTML(myProfile)}<div><strong>What's happening, ${escapeHTML(myProfile.display_name)}?</strong><div class="muted tiny">Share an update with your circle</div><div class="muted tiny">A blocked-word filter checks post text before publishing. Flagged text is not published and may be retained for staff review. Photos and video frames are not scanned.</div></div></div><form id="postForm"><textarea id="postBody" maxlength="10000" placeholder="What's on your mind? Keep it kind…"></textarea><div class="media-choice"><div><label for="postMedia">Photo or video</label><input id="postMedia" type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"></div><div><label for="postFormat">Post format</label><select id="postFormat"><option value="auto">Choose automatically</option><option value="post">Regular post</option><option value="reel">Reel (vertical video)</option></select></div></div><div id="postMediaPreview"></div><label class="muted tiny" style="display:flex;align-items:center;gap:8px;margin:8px 0"><input id="postAlsoStory" type="checkbox" style="width:auto"> Also share the uploaded photo/video to my Story</label><div class="compose-foot"><span class="muted tiny">Photos up to 5 MB · videos up to 100 MB</span><button id="postSubmit" type="submit">Share post ↗</button></div></form><div id="postNotice"></div></section><section class="panel" style="padding:10px 12px"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><span class="muted tiny" style="margin-right:auto">YOUR FEED</span><button class="small" id="feedTabForYou" onclick="setFeedMode('forYou')">For you</button><button class="secondary small" id="feedTabFollowing" onclick="setFeedMode('following')">Following</button><button class="secondary small" id="feedTabPopular" onclick="setFeedMode('popular')">Popular</button></div></section><div class="feed-search"><input id="feedSearch" placeholder="Search posts, people, or captions…" aria-label="Search feed"><button class="secondary" onclick="clearFeedSearch()">Clear</button></div><div id="feed"><div class="empty"><div class="symbol">◌</div>Loading your feed…</div></div>`;
if(circleUpChristmasControls.countdownEnabled!==false)startChristmasCountdown();else{const clock=document.getElementById('cuChristmasCountdown');if(clock)clock.style.display='none'}loadWhileAwaySummary();const circleDraftKey='circleup_post_draft_'+currentUser.id;try{const savedDraft=localStorage.getItem(circleDraftKey);if(savedDraft&&$('postBody'))$('postBody').value=savedDraft}catch(e){}$('postBody').addEventListener('input',()=>{try{localStorage.setItem(circleDraftKey,$('postBody').value)}catch(e){}});
$('postMedia').onchange=()=>{const file=$('postMedia').files[0],preview=$('postMediaPreview');preview.innerHTML='';if(!file)return;const isVideo=file.type.startsWith('video/');if(isVideo&&!['video/mp4','video/webm','video/quicktime'].includes(file.type)){ $('postMedia').value='';setNotice('postNotice','Choose MP4, WebM, or MOV video.',true);return}if(!isVideo&&!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)){ $('postMedia').value='';setNotice('postNotice','Choose JPG, PNG, WebP, GIF, or a supported video.',true);return}if(file.size>(isVideo?100:5)*1024*1024){$('postMedia').value='';setNotice('postNotice',isVideo?'Videos must be 100 MB or smaller.':'Images must be 5 MB or smaller.',true);return}const url=URL.createObjectURL(file);preview.innerHTML=isVideo?`<video controls muted playsinline src="${url}" style="max-width:100%;max-height:300px;border-radius:14px;margin-top:10px"></video>`:`<img class="image-preview" src="${url}" alt="Selected image preview">`;if(isVideo&&$('postFormat').value==='auto')$('postFormat').value='reel';setNotice('postNotice','')};$('postForm').onsubmit=async e=>{
 e.preventDefault();
 const body=$('postBody').value.trim(),file=$('postMedia').files[0],format=$('postFormat').value;
 if(!body&&!file){setNotice('postNotice','Add some text or choose a photo/video first.',true);return}
 if(warnForLinks(body)&&!confirm('This post contains a link that may be shortened or unusual. Only open links you trust. Publish anyway?'))return;
 const btn=$('postSubmit');if(btn.disabled)return;btn.disabled=true;btn.textContent='Uploading…';
 let image_url=null,reelPath=null,media_type='image';
 try{
  if(format==='reel'&&(!file||!file.type.startsWith('video/')))throw new Error('Choose a video file to publish a Reel.');
  if(file){
   if(file.type.startsWith('video/')){
    if(format==='reel'){
     if(!['video/mp4','video/webm','video/quicktime'].includes(file.type)||file.size>100*1024*1024)throw new Error('Choose an MP4, WebM, or MOV video up to 100 MB.');
     const ext=({'video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov'})[file.type];
     reelPath=`${currentUser.id}/${crypto.randomUUID()}.${ext}`;
     const {error:uploadError}=await db.storage.from('circleup-reels').upload(reelPath,file,{cacheControl:'3600',upsert:false,contentType:file.type});
     if(uploadError)throw uploadError;
    }else{image_url=await uploadCircleVideo(file,'videos');media_type='video'}
   }else{image_url=await uploadCircleImage(file,'posts');media_type='image'}
  }
  if(format==='reel'){
   const result=await submitModeratedContent({action:'create-reel',body,media_path:reelPath,visibility:'public'});
   $('postBody').value='';try{localStorage.removeItem(circleDraftKey)}catch(_){}
   $('postMedia').value='';$('postMediaPreview').innerHTML='';$('postFormat').value='auto';
   setNotice('postNotice',result.warning||'Reel published successfully. Opening Reels…');
   showView('reels');return;
  }
  const publishResult=await submitModeratedContent({action:'create-post',body,image_url,media_type});let storyWarning='';if($('postAlsoStory')?.checked&&image_url){const storyResult=await db.from('stories').insert({user_id:currentUser.id,media_url:image_url,media_type,caption:body.slice(0,300),expires_at:new Date(Date.now()+24*60*60*1000).toISOString()});if(storyResult.error)storyWarning=' Your post is live, but the Story copy could not be created: '+storyResult.error.message;}else if($('postAlsoStory')?.checked&&!image_url){storyWarning=' Add a photo or video to share a Story too.'}
  $('postBody').value='';try{localStorage.removeItem(circleDraftKey)}catch(_){}
  $('postMedia').value='';$('postMediaPreview').innerHTML='';$('postFormat').value='auto';if($('postAlsoStory'))$('postAlsoStory').checked=false;
  setNotice('postNotice',(publishResult.warning?'Published successfully. '+publishResult.warning:'Published successfully.')+storyWarning);await loadFeed();
 }catch(err){
  if(reelPath){try{await db.storage.from('circleup-reels').remove([reelPath])}catch(cleanupError){console.warn('Could not clean up rejected Reel upload:',cleanupError)}}
  if(image_url&&/blocked|community rules|moderation/i.test(err.message||'')){try{const marker='/storage/v1/object/public/circleup-media/';const pathPart=decodeURIComponent(new URL(image_url).pathname.split(marker)[1]||'');if(pathPart)await db.storage.from('circleup-media').remove([pathPart])}catch(cleanupError){console.warn('Could not clean up rejected media upload:',cleanupError)}}
  setNotice('postNotice',err.message||'Could not publish your post.',true);
 }finally{btn.disabled=false;btn.textContent='Share post ↗'}
};$('feedSearch').oninput=()=>filterFeedCards();await loadStoryRail();await loadFeed();await loadChristmasAdvent();await loadHalloweenTrickTreat();await loadHalloweenShop()}
async function setFeedMode(mode){feedMode=mode;['ForYou','Following','Popular'].forEach(k=>{const b=$('feedTab'+k);if(b)b.className=(k.toLowerCase()===(mode==='forYou'?'foryou':mode))?'small':'secondary small'});await loadFeed()}
async function loadFeed(){
 await refreshMutedUsers();
 const followedIds=[];
 if(feedMode==='following'){
  const {data:follows,error:followError}=await db.from('follows').select('following_id').eq('follower_id',currentUser.id);
  if(followError)throw followError;
  followedIds.push(currentUser.id,...(follows||[]).map(f=>f.following_id));
 }
 let q=db.from('posts').select('id,author_id,body,image_url,media_type,created_at,profiles!posts_author_id_fkey(id,username,display_name,avatar_url),likes(user_id),comments(id)').order('created_at',{ascending:false}).limit(100);
 if(feedMode==='following')q=q.in('author_id',followedIds);
 const {data,error}=await q;if(error)throw error;
 const basePosts=data||[];
 let repostQuery=db.from('circleup_reposts').select('id,user_id,post_id,commentary,created_at').order('created_at',{ascending:false}).limit(100);
 if(feedMode==='following')repostQuery=repostQuery.in('user_id',followedIds);
 const {data:reposts,error:repostError}=await repostQuery;if(repostError)throw repostError;
 const repostRows=reposts||[];
 const missingIds=[...new Set(repostRows.map(r=>r.post_id).filter(id=>!basePosts.some(p=>p.id===id)))];
 let extraPosts=[];
 if(missingIds.length){const {data:extra,error:extraError}=await db.from('posts').select('id,author_id,body,image_url,media_type,created_at,profiles!posts_author_id_fkey(id,username,display_name,avatar_url),likes(user_id),comments(id)').in('id',missingIds);if(extraError)throw extraError;extraPosts=extra||[];}
 const allPosts=[...basePosts,...extraPosts];
 const repostUserIds=[...new Set(repostRows.map(r=>r.user_id))];
 let repostProfiles=[];
 if(repostUserIds.length){const {data:rp,error:rpe}=await db.from('profiles').select('id,username,display_name,avatar_url').in('id',repostUserIds);if(rpe)throw rpe;repostProfiles=rp||[];}
 const repostProfileMap=new Map(repostProfiles.map(p=>[p.id,p]));
 const newestRepostByPost=new Map();
 for(const rr of repostRows){const post=allPosts.find(p=>p.id===rr.post_id);if(!post)continue;const actor=repostProfileMap.get(rr.user_id);if(!actor||circleUpMutedIds.has(rr.user_id)||circleUpBlockedIds.has(rr.user_id))continue;if(!newestRepostByPost.has(rr.post_id))newestRepostByPost.set(rr.post_id,{...rr,profile:actor});}
 feedPosts=allPosts.map(p=>{const rr=newestRepostByPost.get(p.id);return rr?{...p,_repostBy:rr.profile,_repostCommentary:rr.commentary,_repostAt:rr.created_at}:p;});
 if(feedMode==='popular')feedPosts.sort((a,b)=>((b.likes||[]).length*2+(b.comments||[]).length)-((a.likes||[]).length*2+(a.comments||[]).length)||new Date(b.created_at)-new Date(a.created_at));
 else feedPosts.sort((a,b)=>new Date(b._repostAt||b.created_at)-new Date(a._repostAt||a.created_at));
 feedPosts=feedPosts.slice(0,50);
 const {data:saved,error:savedError}=await db.from('saved_posts').select('post_id').eq('user_id',currentUser.id);if(savedError)throw savedError;savedPostIds=new Set((saved||[]).map(x=>x.post_id));
 const root=$('feed');
 if(!feedPosts.length){root.innerHTML=`<section class="panel empty"><div class="symbol">✦</div><strong>${feedMode==='following'?'Your Following feed is quiet.':'Your feed starts here.'}</strong><p>${feedMode==='following'?'Follow people in Discover to see their posts and reposts here.':'Share your first update or discover people to follow.'}</p><button onclick="showView('discover')">Find people</button></section>`;return}
 root.innerHTML=renderPostCards(feedPosts);if(location.hash.startsWith('#post-'))setTimeout(()=>document.getElementById(location.hash.slice(1))?.scrollIntoView({behavior:'smooth',block:'center'}),120);if($('feedSearch')?.value)filterFeedCards();
}

function validateReelLink(raw){
 let u;try{u=new URL(String(raw||'').trim())}catch{throw new Error('Enter a valid HTTPS video link.')}
 if(u.protocol!=='https:')throw new Error('Video links must use HTTPS.');
 const host=u.hostname.toLowerCase().replace(/^www\./,'');
 const allowed=['youtube.com','m.youtube.com','youtu.be','vimeo.com','player.vimeo.com','tiktok.com','vm.tiktok.com'];
 if(!allowed.some(d=>host===d||host.endsWith('.'+d)))throw new Error('Use a YouTube, Vimeo, or TikTok link.');
 return u.href;
}
function reelLinkEmbed(sourceUrl){
 try{
  const u=new URL(sourceUrl),host=u.hostname.toLowerCase().replace(/^www\./,'');let src='';
  if(['youtube.com','m.youtube.com','youtu.be'].includes(host)){
   let id='';if(host==='youtu.be')id=u.pathname.split('/').filter(Boolean)[0]||'';else if(u.pathname==='/watch')id=u.searchParams.get('v')||'';else{const parts=u.pathname.split('/').filter(Boolean);if(['embed','shorts','live'].includes(parts[0]))id=parts[1]||''}
   if(/^[A-Za-z0-9_-]{6,20}$/.test(id))src='https://www.youtube.com/embed/'+id;
  }else if(['vimeo.com','player.vimeo.com'].includes(host)){
   const parts=u.pathname.split('/').filter(Boolean),id=parts.find(x=>/^\d{5,15}$/.test(x));if(id)src='https://player.vimeo.com/video/'+id;
  }
  if(!src)return '';
  return `<iframe class="reel-embed" src="${escapeHTML(src)}" title="Community video" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="origin" allowfullscreen></iframe>`;
 }catch{return ''}
}
async function loadChristmasAdvent(){
 const panel=$('christmasAdventPanel');if(!panel||!currentUser)return;
 panel.style.display='block';
 const status=$('cuAdventStatus'),doors=$('cuAdventDoors'),shop=$('cuChristmasShop'),adventFeature=$('cuAdventFeature'),shopFeature=$('cuShopFeature');
 if(!status||!doors||!shop)return;
 const christmasWindow=getCircleUpChristmasWindow();const adventEnabled=circleUpChristmasControls.adventEnabled!==false&&christmasWindow.adventActive,shopEnabled=circleUpChristmasControls.shopEnabled!==false&&christmasWindow.shopActive;
 if(adventFeature)adventFeature.style.display=adventEnabled?'block':'none';
 if(shopFeature)shopFeature.style.display=shopEnabled?'block':'none';
 if(!adventEnabled&&!shopEnabled){status.textContent=(!christmasWindow.adventActive&&!christmasWindow.shopActive)?'Christmas features automatically open December 1 each year. The Advent Calendar runs through December 25, and the Christmas Shop stays open through January 1. Your balances and purchases remain saved.':'The Advent Calendar and Christmas Shop are currently turned off by an administrator. Your snowflake balance and purchased rewards are saved and remain on your account.';doors.innerHTML='';shop.innerHTML='';return}
 const easternToday=getCircleUpEasterDate(),year=Number(easternToday.slice(0,4)),todayDay=Number(easternToday.slice(8,10));
 try{
  const [walletRes,claimsRes,itemsRes,ownedRes,themeUnlockRes,themePrefRes]=await Promise.all([
   db.from('circleup_christmas_wallets').select('snowflakes').eq('user_id',currentUser.id),
   db.from('circleup_christmas_advent_claims').select('advent_day,surprise').eq('user_id',currentUser.id).eq('season_year',year),
   db.from('circleup_christmas_shop_items').select('item_code,item_name,description,icon,price,item_type').eq('is_active',true).order('display_order'),
   db.from('circleup_christmas_inventory').select('item_code,season_year').eq('user_id',currentUser.id),
   db.from('circleup_personal_theme_unlocks').select('theme_key').eq('user_id',currentUser.id).in('theme_key',['christmas','easter','halloween']),
   db.from('circleup_personal_theme_preferences').select('christmas_active,easter_active,halloween_active').eq('user_id',currentUser.id).maybeSingle()
  ]);
  for(const r of [walletRes,claimsRes,itemsRes,ownedRes,themeUnlockRes,themePrefRes])if(r.error)throw r.error;
  const balance=(walletRes.data||[]).reduce((sum,row)=>sum+(Number(row.snowflakes)||0),0),opened=new Map((claimsRes.data||[]).map(x=>[x.advent_day,x.surprise])),owned=new Set((ownedRes.data||[]).map(x=>x.item_code)),themeUnlocks=new Set((themeUnlockRes.data||[]).map(x=>x.theme_key)),hasPersonalTheme=themeUnlocks.has('christmas'),personalThemeActive=themePrefRes.data?.christmas_active===true;
  circleUpPersonalChristmasActive=personalThemeActive;circleUpPersonalEasterActive=themePrefRes.data?.easter_active===true;circleUpPersonalHalloweenActive=themePrefRes.data?.halloween_active===true;
  $('cuSnowflakeBalance').textContent=balance+' ❄';
  if(adventEnabled){status.textContent='Open today’s door or any earlier unopened door. Future doors unlock one day at a time. Each door gives you 25 snowflakes.';doors.innerHTML=Array.from({length:25},(_,i)=>{const day=i+1,isOpen=opened.has(day),isFuture=day>todayDay,icon=isOpen?'✓':(isFuture?'🔒':'❄'),label=isOpen?'Opened':(isFuture?`Opens Dec ${day}`:'Open door');return `<button type="button" class="cu-advent-door${isOpen?' is-open':''}${isFuture?' is-locked':''}" ${(isOpen||isFuture)?'disabled':''} ${isFuture?'':'onclick="openChristmasAdventDoor('+day+')"'} aria-label="Day ${day}: ${label}"><span class="cu-door-number">DAY ${day}</span><span class="cu-door-icon">${icon}</span><span class="tiny">${label}</span></button>`}).join('')}
  if(shopEnabled){shop.innerHTML=(itemsRes.data||[]).map(item=>{const themeKey=item.item_code==='personal_christmas_theme'?'christmas':(item.item_code==='personal_easter_theme'?'easter':null);if(themeKey){const isEaster=themeKey==='easter',hasTheme=themeUnlocks.has(themeKey),themeActive=isEaster?themePrefRes.data?.easter_active===true:personalThemeActive,themeName=isEaster?'Easter':'Christmas',themeIcon=isEaster?'🐣':'🎄',code=isEaster?'personal_easter_theme':'personal_christmas_theme';const themeButton=hasTheme?`<button type="button" onclick="${isEaster?'setPersonalEasterTheme':'setPersonalChristmasTheme'}(${!themeActive})">${themeActive?'Turn off my theme':'Activate my theme'}</button>`:`<button type="button" ${balance<item.price?'disabled':''} onclick="buyChristmasShopItem('${code}')">${balance>=item.price?'Buy permanently':'Need more snowflakes'}</button>`;return `<article class="cu-shop-item cu-personal-theme-shop-item"><div class="cu-shop-item-icon">${themeIcon}</div><strong>Personal ${themeName} Theme</strong><p>Keep the ${themeName} look on your own CircleUp all year. Only you see this theme, and you keep it permanently after buying.</p><div class="cu-item-price">${hasTheme?'Permanently unlocked':item.price+' ❄'}</div>${themeButton}<div class="muted tiny">${hasTheme?(themeActive?'Active on your account':'Owned · currently off'):'Personal theme · one-time purchase'}</div></article>`}const has=owned.has(item.item_code),canAfford=balance>=item.price;return `<article class="cu-shop-item"><div class="cu-shop-item-icon">${escapeHTML(item.icon||'❄')}</div><strong>${escapeHTML(item.item_name)}</strong><p>${escapeHTML(item.description||'A festive CircleUp seasonal item.')}</p><div class="cu-item-price">${item.price} ❄</div><button type="button" ${has?'disabled':(!canAfford?'disabled':'')} onclick="buyChristmasShopItem('${escapeHTML(item.item_code)}')">${has?'Owned · see Vault':(canAfford?'Buy item':'Need more snowflakes')}</button></article>`}).join('')||'<div class="muted tiny">No shop items are available right now.</div>'}
 }catch(e){status.textContent='Could not load Christmas features: '+(e.message||'Please try again.');doors.innerHTML='';shop.innerHTML=''}
}

async function loadHalloweenTrickTreat(){const panel=$('halloweenTreatPanel');if(!panel||!currentUser)return;const status=$('cuHalloweenTreatStatus'),doors=$('cuHalloweenTreatDoors'),balanceEl=$('cuHalloweenCandyBalance');const d=getCircleUpEasterDate(),year=Number(d.slice(0,4)),month=Number(d.slice(5,7)),day=Number(d.slice(8,10));const inSeason=month===10,enabled=circleUpHalloweenControls.trickTreatEnabled!==false&&inSeason,shopEnabled=circleUpHalloweenControls.shopEnabled!==false;panel.style.display=((inSeason&&enabled)||shopEnabled)?'block':'none';if(!status||!doors||!balanceEl)return;if(!enabled){status.textContent=!inSeason?(shopEnabled?'Trick-or-Treat opens October 1. The Halloween Shop below is open all year.':'The neighborhood opens October 1 each year. Come back then for daily Trick-or-Treat stops.'):'Halloween Trick-or-Treat is turned off by an administrator. Your candy and past treats are saved.';doors.innerHTML='';}else{try{const [w,c]=await Promise.all([db.from('circleup_halloween_wallets').select('candy').eq('user_id',currentUser.id).eq('season_year',year).maybeSingle(),db.from('circleup_halloween_treat_claims').select('treat_day,surprise').eq('user_id',currentUser.id).eq('season_year',year)]);if(w.error)throw w.error;if(c.error)throw c.error;const balance=Number(w.data?.candy)||0,opened=new Map((c.data||[]).map(x=>[Number(x.treat_day),x.surprise]));balanceEl.textContent=balance+' 🍬';status.textContent='Visit today’s house or an earlier unopened house. Each visit gives 25 candy. Future dates unlock one day at a time.';doors.innerHTML=Array.from({length:31},(_,i)=>{const n=i+1,done=opened.has(n),future=n>day,icon=done?'✓':future?'🔒':['🍬','🍭','🎃','🍫'][i%4],label=done?'Visited':future?'Opens Oct '+n:'Trick or treat!';return `<button type="button" class="cu-advent-door cu-halloween-door${done?' is-open':''}${future?' is-locked':''}" ${(done||future)?'disabled':''} ${future?'':'onclick="visitHalloweenHouse('+n+')"'} aria-label="October ${n}: ${label}"><span class="cu-door-number">OCT ${n}</span><span class="cu-door-icon">${icon}</span><span class="tiny">${label}</span></button>`}).join('')}catch(e){status.textContent='Could not load Trick-or-Treat: '+(e.message||'Please try again.');doors.innerHTML=''}}}
async function visitHalloweenHouse(day){const status=$('cuHalloweenTreatStatus');if(status)status.textContent='Walking up to house '+day+'…';try{const {data,error}=await db.rpc('circleup_halloween_visit_house',{p_day:day});if(error)throw error;await loadHalloweenTrickTreat();if(status)status.textContent=data?.already_visited?`You already visited this house. ${data.surprise||''}`:`Trick or treat! You earned 25 candy. ${data.surprise||''}`}catch(e){if(status)status.textContent=e.message||'Could not visit that house.'}}
async function loadHalloweenShop(){const feature=$('cuHalloweenShopFeature'),root=$('cuHalloweenShopItems'),balanceEl=$('cuHalloweenCandyBalance'),status=$('cuHalloweenShopStatus');if(!feature||!root||!currentUser)return;const enabled=circleUpHalloweenControls.shopEnabled!==false;feature.style.display=enabled?'block':'none';if(!enabled){root.innerHTML='';return}try{const [wallet,items,owned,themeUnlock,themePref]=await Promise.all([db.from('circleup_halloween_wallets').select('candy').eq('user_id',currentUser.id),db.from('circleup_halloween_shop_items').select('item_code,item_name,description,icon,price,item_type').eq('is_active',true).order('display_order'),db.from('circleup_halloween_inventory').select('item_code').eq('user_id',currentUser.id),db.from('circleup_personal_theme_unlocks').select('theme_key').eq('user_id',currentUser.id).eq('theme_key','halloween').maybeSingle(),db.from('circleup_personal_theme_preferences').select('halloween_active').eq('user_id',currentUser.id).maybeSingle()]);for(const r of [wallet,items,owned,themeUnlock,themePref])if(r.error)throw r.error;const balance=(wallet.data||[]).reduce((sum,row)=>sum+(Number(row.candy)||0),0),ownedSet=new Set((owned.data||[]).map(x=>x.item_code)),ownsHalloweenTheme=!!themeUnlock.data,halloweenThemeActive=themePref.data?.halloween_active===true;if(balanceEl)balanceEl.textContent=balance+' 🍬';if(status)status.textContent='The Halloween Shop is open year-round while enabled. Candy carries over, and every purchase stays permanently in your Vault.';root.innerHTML=(items.data||[]).map(item=>{const has=item.item_type==='personal_theme'?false:ownedSet.has(item.item_code),can=balance>=Number(item.price);if(item.item_type==='personal_theme'){const themeAction=ownsHalloweenTheme?`<button type="button" onclick="setPersonalHalloweenTheme(${!halloweenThemeActive})">${halloweenThemeActive?'Turn off for me':'Activate my theme'}</button>`:`<button type="button" onclick="buyHalloweenShopItem('personal_halloween_theme')" ${can?'':'disabled'}>${can?'Buy permanently':'Need more candy'}</button>`;return `<article class="cu-halloween-shop-item cu-personal-theme-shop-item"><div class="item-icon">🎃</div><strong>Personal Halloween Theme</strong><p>Keep the Halloween look on your own CircleUp all year. Only you see it, and you keep it permanently after buying.</p><div class="item-price">${ownsHalloweenTheme?'Permanently unlocked':Number(item.price)+' 🍬'}</div>${themeAction}<div class="muted tiny">${ownsHalloweenTheme?(halloweenThemeActive?'Active on your account':'Owned · currently off'):'Personal theme · one-time purchase'}</div></article>`}return `<article class="cu-halloween-shop-item"><div class="item-icon">${escapeHTML(item.icon||'🎃')}</div><strong>${escapeHTML(item.item_name)}</strong><p>${escapeHTML(item.description||'A permanent Halloween collectible.')}</p><div class="item-price">${Number(item.price)} 🍬</div><button type="button" ${has||!can?'disabled':''} onclick="buyHalloweenShopItem('${escapeHTML(item.item_code)}')">${has?'Owned · see Vault':can?'Buy permanently':'Need more candy'}</button></article>`}).join('')||'<div class="muted tiny">No Halloween items are available this season.</div>';}catch(e){if(status)status.textContent='Could not load the Halloween Shop: '+(e.message||'Please try again.');root.innerHTML=''}}
async function setPersonalHalloweenTheme(enabled){
 const status=$('cuHalloweenShopStatus');if(status)status.textContent=enabled?'Activating your personal Halloween Theme…':'Turning off your Halloween Theme…';
 try{const {error}=await db.rpc('circleup_set_personal_halloween_theme',{p_enabled:!!enabled});if(error)throw error;await loadCircleUpHoliday();await loadHalloweenShop();if(currentView==='vault')await loadChristmasInventory(null,null);if(status)status.textContent=enabled?'Your personal Halloween Theme is now active just for your account.':'Your personal Halloween Theme is off. The shared CircleUp theme will be used.'}
 catch(e){if(status)status.textContent=e.message||'Could not update your Halloween theme.'}
}
async function buyHalloweenShopItem(code){const status=$('cuHalloweenShopStatus');if(status)status.textContent='Purchasing your collectible…';const buttons=document.querySelectorAll('#cuHalloweenShopItems button');buttons.forEach(b=>b.disabled=true);try{const {data,error}=await db.rpc('circleup_halloween_buy_item',{p_item_code:code});if(error)throw error;if(!data?.success)throw new Error('Purchase was not completed.');await Promise.all([loadHalloweenShop(),loadHalloweenTrickTreat(),loadChristmasInventory(null,null),loadCircleUpHoliday()]);if(status)status.textContent=code==='personal_halloween_theme'?'Purchased! Your Personal Halloween Theme is permanently unlocked. Equip it in your Vault.':'Purchased! Your Halloween collectible is permanently saved in your Vault.';}catch(e){if(status)status.textContent=e.message||'Could not complete that purchase.';await loadHalloweenShop();}}
async function loadChristmasInventory(shopItems,ownedRows){
 const root=$('cuOwnedItems');if(!root||!currentUser)return;
 try{
  const [allOwned,easterOwned,halloweenOwned,equippedRes,themeUnlockRes,themePrefRes]=await Promise.all([
   ownedRows?Promise.resolve({data:ownedRows,error:null}):db.from('circleup_christmas_inventory').select('item_code,season_year').eq('user_id',currentUser.id),
   db.from('circleup_easter_inventory').select('item_code,purchased_year').eq('user_id',currentUser.id),
   db.from('circleup_halloween_inventory').select('item_code').eq('user_id',currentUser.id),
   db.from('circleup_christmas_equipped').select('item_slot,item_code').eq('user_id',currentUser.id),
   db.from('circleup_personal_theme_unlocks').select('theme_key').eq('user_id',currentUser.id).in('theme_key',['christmas','easter','halloween']),
   db.from('circleup_personal_theme_preferences').select('christmas_active,easter_active').eq('user_id',currentUser.id).maybeSingle()
  ]);
  for(const r of [allOwned,easterOwned,halloweenOwned,equippedRes,themeUnlockRes,themePrefRes])if(r.error)throw r.error;
  const codes=[...new Set([...(allOwned.data||[]),...(easterOwned.data||[]),...(halloweenOwned.data||[])].map(x=>x.item_code).filter(x=>x!=='personal_christmas_theme'))];
  const [christmasCatalog,easterCatalog,halloweenCatalog]=codes.length?await Promise.all([
   db.from('circleup_christmas_shop_items').select('item_code,item_name,description,icon,item_type').in('item_code',codes),
   db.from('circleup_easter_shop_items').select('item_code,item_name,description,icon,item_type').in('item_code',codes),
   db.from('circleup_halloween_shop_items').select('item_code,item_name,description,icon,item_type').in('item_code',codes)
  ]):[{data:[],error:null},{data:[],error:null},{data:[],error:null}];
  if(christmasCatalog.error)throw christmasCatalog.error;if(easterCatalog.error)throw easterCatalog.error;if(halloweenCatalog.error)throw halloweenCatalog.error;
  const catalog=[...(christmasCatalog.data||[]),...(easterCatalog.data||[]),...(halloweenCatalog.data||[])];
  const equipMap=Object.fromEntries((equippedRes.data||[]).map(x=>[x.item_slot,x.item_code]));
  window.circleUpChristmasEquipment={avatar_frame:equipMap.avatar_frame||'',profile_badge:'',chat_theme:equipMap.chat_theme||'',name_style:equipMap.name_style||''};
  document.body.dataset.cuChatTheme=({winter_chat_theme:'winter',aurora_chat_theme:'aurora',midnight_chat_theme:'midnight',easter_meadow_chat:'easter-meadow',easter_lavender_chat:'easter-lavender'})[equipMap.chat_theme]||'';
  document.body.dataset.cuNameStyle=({holly_name_style:'holly',evergreen_name_style:'evergreen',ice_name_style:'ice',easter_carrot_name:'easter-carrot',easter_bloom_name:'easter-bloom',easter_egg_name:'easter-gold'})[equipMap.name_style]||'';
  document.querySelectorAll('[data-cu-own-avatar]').forEach(el=>{el.classList.toggle('cu-frost-equipped',equipMap.avatar_frame==='frost_avatar_frame');el.classList.toggle('cu-aurora-equipped',equipMap.avatar_frame==='aurora_avatar_frame');el.classList.toggle('cu-ruby-equipped',equipMap.avatar_frame==='ruby_avatar_frame');el.classList.toggle('cu-easter-bunny-equipped',equipMap.avatar_frame==='easter_bunny_frame');el.classList.toggle('cu-easter-blossom-equipped',equipMap.avatar_frame==='easter_blossom_frame');el.classList.toggle('cu-easter-golden-equipped',equipMap.avatar_frame==='easter_golden_frame')});
  const ownedBadges=catalog.filter(x=>x.item_type==='profile_badge');
  const uniqueItems=codes.map(code=>catalog.find(x=>x.item_code===code)).filter(x=>x&&x.item_type!=='profile_badge');
  const themeUnlocks=new Set((themeUnlockRes.data||[]).map(x=>x.theme_key));
  const themePrefs=themePrefRes.data||{};
  const themeCards=[];
  if(themeUnlocks.has('easter'))themeCards.push(`<article class="cu-inventory-item cu-personal-easter-theme-card"><strong>🐣 Personal Easter Theme</strong><div class="muted">Permanently unlocked · ${themePrefs.easter_active?'Currently equipped':'Not equipped'}</div><button type="button" class="cu-personal-theme-action" onclick="setPersonalEasterTheme(${!themePrefs.easter_active})">${themePrefs.easter_active?'Unequip theme':'Equip theme'}</button></article>`);
  if(themeUnlocks.has('christmas'))themeCards.push(`<article class="cu-inventory-item cu-personal-theme-card"><strong>🎄 Personal Christmas Theme</strong><div class="muted">Permanently unlocked · ${themePrefs.christmas_active?'Currently equipped':'Not equipped'}</div><button type="button" class="cu-personal-theme-action" onclick="setPersonalChristmasTheme(${!themePrefs.christmas_active})">${themePrefs.christmas_active?'Unequip theme':'Equip theme'}</button></article>`);
  if(themeUnlocks.has('halloween'))themeCards.push(`<article class="cu-inventory-item cu-personal-theme-card"><strong>🎃 Personal Halloween Theme</strong><div class="muted">Permanently unlocked · ${themePrefs.halloween_active?'Currently equipped':'Not equipped'}</div><button type="button" class="cu-personal-theme-action" onclick="setPersonalHalloweenTheme(${!themePrefs.halloween_active})">${themePrefs.halloween_active?'Unequip theme':'Equip theme'}</button></article>`);
  if(!uniqueItems.length&&!themeCards.length){root.innerHTML=`<div class="muted tiny">${ownedBadges.length?'Your purchased profile badges are in your Badge Collection.':'No other shop items owned yet.'} Your CircleUp purchases stay permanently on your account.</div>`;return;}
  root.innerHTML='<div class="muted tiny" style="margin-bottom:10px">Permanent cosmetics and personal themes owned by your CircleUp account. Equip or unequip them here.</div><div class="cu-inventory-grid">'+themeCards.join('')+uniqueItems.map(item=>{
   const slot=item.item_type,active=equipMap[slot]===item.item_code,canEquip=['avatar_frame','chat_theme','name_style'].includes(slot);
   return `<article class="cu-inventory-item"><strong>${escapeHTML(item.icon||'✦')} ${escapeHTML(item.item_name)}</strong><div class="muted">${escapeHTML(item.description||'Owned CircleUp item')}${active?' · Currently equipped':''} · Permanent</div>${canEquip?`<button type="button" class="${active?'secondary':''}" onclick="setChristmasEquipped('${escapeHTML(item.item_code)}',${!active})">${active?'Unequip':'Equip'}</button>`:'<span class="muted tiny">Owned</span>'}</article>`;
  }).join('')+'</div>';
 }catch(e){root.innerHTML='<span class="muted tiny">Could not load your items: '+escapeHTML(e.message||'Unknown error')+'</span>';}
}
async function setChristmasEquipped(itemCode,equipped){
 const root=$('cuOwnedItems');if(root)root.style.opacity='.6';
 try{const {error}=await db.rpc('circleup_set_christmas_equipped',{p_item_code:itemCode,p_equipped:!!equipped});if(error)throw error;await loadChristmasInventory(null,null);if(currentView==='messages'&&currentConversation)await loadMessages().catch(()=>{});}
 catch(e){alert(e.message||'Could not update equipped item.');}
 finally{if(root)root.style.opacity='1';}
}

async function openChristmasAdventDoor(day){
 const status=$('cuAdventStatus');if(status)status.textContent='Opening day '+day+'…';
 try{
  const {data,error}=await db.rpc('circleup_christmas_open_advent',{p_day:day});if(error)throw error;
  await loadChristmasAdvent();
  if(status)status.textContent=data?.already_opened?`Day ${day} was already opened. Here is your surprise: ${data.surprise}`:`Day ${day} opened! You earned 25 snowflakes. ${data.surprise}`;
 }catch(e){if(status)status.textContent=e.message||'Could not open that Advent door.'}
}
async function loadPersonalChristmasThemeShop(){
 const action=$('cuPersonalThemeAction'),status=$('cuPersonalThemeStatus');if(!action||!currentUser)return;
 try{
  const [unlock,pref,wallet]=await Promise.all([
   db.from('circleup_personal_theme_unlocks').select('theme_key').eq('user_id',currentUser.id).eq('theme_key','christmas').maybeSingle(),
   db.from('circleup_personal_theme_preferences').select('christmas_active').eq('user_id',currentUser.id).maybeSingle(),
   db.from('circleup_christmas_wallets').select('snowflakes').eq('user_id',currentUser.id)
  ]);
  for(const r of [unlock,pref,wallet])if(r.error)throw r.error;
  const owned=!!unlock.data,active=pref.data?.christmas_active===true,balance=(wallet.data||[]).reduce((sum,row)=>sum+(Number(row.snowflakes)||0),0);
  circleUpPersonalChristmasActive=active;
  if(owned){action.innerHTML=`<button class="cu-personal-theme-action" type="button" onclick="setPersonalChristmasTheme(${!active})">${active?'Turn off for me':'Activate my theme'}</button>`;if(status)status.textContent=active?'Your personal Christmas Theme is active. It stays on for you all year.':`Unlocked permanently. You have ${balance} snowflakes available.`}
  else{action.innerHTML=`<button class="cu-personal-theme-action" type="button" ${balance<500?'disabled':''} onclick="buyPersonalChristmasTheme()">Buy for 500 ❄</button>`;if(status)status.textContent=`${balance} snowflakes available · Your personal theme unlock stays yours permanently.`}
 }catch(e){action.innerHTML='<span class="muted tiny">Shop unavailable</span>';if(status)status.textContent=e.message||'Could not load your personal theme.'}
}
async function buyPersonalChristmasTheme(){
 const status=$('cuPersonalThemeStatus');if(status)status.textContent='Unlocking your personal Christmas Theme…';
 try{const {data,error}=await db.rpc('circleup_christmas_buy_item',{p_item_code:'personal_christmas_theme'});if(error)throw error;await loadPersonalChristmasThemeShop();await loadCircleUpHoliday();if(status)status.textContent='Purchased! Your Christmas Theme is permanently unlocked. Turn it on whenever you want.'}
 catch(e){if(status)status.textContent=e.message||'Could not purchase the theme.'}
}
async function setPersonalChristmasTheme(enabled){
 const status=$('cuPersonalThemeStatus');if(status)status.textContent=enabled?'Activating your personal theme…':'Turning off your personal theme…';
 try{const {error}=await db.rpc('circleup_set_personal_christmas_theme',{p_enabled:!!enabled});if(error)throw error;circleUpPersonalChristmasActive=!!enabled;applyEffectiveCircleUpHoliday();await Promise.all([loadPersonalChristmasThemeShop(),loadPersonalEasterThemeShop()]);await loadChristmasAdvent();await loadCircleUpHoliday();if(currentView==='vault')await loadChristmasInventory(null,null);if(status)status.textContent=enabled?'Your Christmas Theme is now active just for your account.':'Your personal Christmas Theme is off. The shared CircleUp theme will be used.'}
 catch(e){if(status)status.textContent=e.message||'Could not update your theme.'}
}

async function loadPersonalEasterThemeShop(){
 const action=$('cuPersonalEasterThemeAction'),status=$('cuPersonalEasterThemeStatus');if(!action||!currentUser)return;
 try{
  const [unlock,pref,wallet]=await Promise.all([
   db.from('circleup_personal_theme_unlocks').select('theme_key').eq('user_id',currentUser.id).eq('theme_key','easter').maybeSingle(),
   db.from('circleup_personal_theme_preferences').select('easter_active').eq('user_id',currentUser.id).maybeSingle(),
   db.from('circleup_easter_wallets').select('eggs').eq('user_id',currentUser.id)
  ]);
  for(const r of [unlock,pref,wallet])if(r.error)throw r.error;
  const owned=!!unlock.data,active=pref.data?.easter_active===true,balance=(wallet.data||[]).reduce((sum,row)=>sum+(Number(row.eggs)||0),0);
  circleUpPersonalEasterActive=active;
  if(owned){action.innerHTML=`<button class="cu-personal-theme-action" type="button" onclick="setPersonalEasterTheme(${!active})">${active?'Turn off for me':'Activate my theme'}</button>`;if(status)status.textContent=active?'Your personal Easter Theme is active. It stays on for you all year.':`Unlocked permanently. You have ${balance} Easter eggs available.`}
  else{action.innerHTML='<button class="cu-personal-theme-action" type="button" onclick="openEasterShopFromThemeCard()">Find it in the Easter Shop</button>';if(status)status.textContent=`${balance} Easter eggs available · The Personal Easter Theme costs 500 eggs in the Easter Shop.`}
 }catch(e){action.innerHTML='<span class="muted tiny">Shop unavailable</span>';if(status)status.textContent=e.message||'Could not load your Easter theme.'}
}
function openEasterShopFromThemeCard(){const panel=document.getElementById('easterSeasonalPanel'),status=document.getElementById('cuEasterStatus');if(circleUpEasterControls.shopEnabled!==true){if(status)status.textContent='The Easter Shop is currently closed by an administrator.';return}if(panel)panel.scrollIntoView({behavior:'smooth',block:'start'});}
async function buyPersonalEasterTheme(){return buyEasterShopItem('personal_easter_theme')}
async function setPersonalEasterTheme(enabled){
 const status=$('cuPersonalEasterThemeStatus');if(status)status.textContent=enabled?'Activating your personal Easter Theme…':'Turning off your Easter Theme…';
 try{const {error}=await db.rpc('circleup_set_personal_easter_theme',{p_enabled:!!enabled});if(error)throw error;circleUpPersonalEasterActive=!!enabled;if(enabled)circleUpPersonalChristmasActive=false;applyEffectiveCircleUpHoliday();await Promise.all([loadPersonalEasterThemeShop(),loadPersonalChristmasThemeShop(),loadCircleUpHoliday()]);if(currentView==='vault')await loadChristmasInventory(null,null);if(status)status.textContent=enabled?'Your Easter Theme is now active just for your account.':'Your personal Easter Theme is off. The shared CircleUp theme will be used.'}
 catch(e){if(status)status.textContent=e.message||'Could not update your Easter theme.'}
}

async function buyChristmasShopItem(code){
 const status=$('cuAdventStatus');if(status)status.textContent='Purchasing your shop item…';
 try{
  const {data,error}=await db.rpc('circleup_christmas_buy_item',{p_item_code:code});if(error)throw error;
  await loadChristmasAdvent();await loadPersonalChristmasThemeShop();await loadPersonalEasterThemeShop();await loadCircleUpHoliday();await loadChristmasInventory(null,null);
  if(status)status.textContent=code==='personal_christmas_theme'?'Christmas Theme purchased permanently! Use Activate my theme in the shop whenever you want.':(code==='personal_easter_theme'?'Easter Theme purchased permanently! Use Activate my theme whenever you want.':'Purchase complete! Your item is now saved in your CircleUp Inventory.');
 }catch(e){if(status)status.textContent=e.message||'Could not complete that purchase.'}
}

const CIRCLEUP_EASTER_EGGS=[
 {code:'easter_egg_01',reward:5,left:'1%',top:'18%',angle:-28,color:'linear-gradient(135deg,#f4a7c7,#c65b91)'},
 {code:'easter_egg_02',reward:5,left:'22%',top:'2%',angle:32,color:'linear-gradient(135deg,#b4e5f5,#5b9fc5)'},
 {code:'easter_egg_03',reward:10,left:'47%',top:'1%',angle:-12,color:'linear-gradient(135deg,#ffe7a2,#d8a33c)'},
 {code:'easter_egg_04',reward:10,left:'77%',top:'14%',angle:48,color:'linear-gradient(135deg,#c7edb1,#72ae64)'},
 {code:'easter_egg_05',reward:10,left:'94%',top:'43%',angle:-38,color:'linear-gradient(135deg,#c8b4f5,#8566c9)'},
 {code:'easter_egg_06',reward:15,left:'0%',top:'71%',angle:18,color:'linear-gradient(135deg,#ffd0a6,#d9824b)'},
 {code:'easter_egg_07',reward:25,left:'60%',top:'96%',angle:-52,color:'linear-gradient(135deg,#f8b3a9,#ce514e)'},
 {code:'easter_egg_08',reward:50,left:'96%',top:'83%',angle:62,color:'linear-gradient(135deg,#fff0a5,#d6ad38)'}
];
function getCircleUpEasterDate(){const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const part=k=>parts.find(x=>x.type===k)?.value;return `${part('year')}-${part('month')}-${part('day')}`}
function getCircleUpEasterWindow(){const today=getCircleUpEasterDate();const iso=d=>d.toISOString().slice(0,10);const easterSundayForYear=year=>{const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),month=Math.floor((h+l-7*m+114)/31),day=((h+l-7*m+114)%31)+1;return new Date(Date.UTC(year,month-1,day))};const year=Number(today.slice(0,4)),easterDate=easterSundayForYear(year),startDate=new Date(easterDate);startDate.setUTCDate(startDate.getUTCDate()-7);const starts=iso(startDate),ends=iso(easterDate);return {active:today>=starts&&today<=ends,start:starts,end:ends,easter:ends,seasonYear:year}}
function getCircleUpChristmasWindow(){const today=getCircleUpEasterDate(),year=Number(today.slice(0,4)),adventStart=`${year}-12-01`,adventEnd=`${year}-12-25`,shopEnd=`${year+1}-01-01`,shopActive=(today>=adventStart&&today<=shopEnd)||today===`${year}-01-01`;return {adventActive:today>=adventStart&&today<=adventEnd,shopActive,adventStart,adventEnd,shopEnd}}
function getCircleUpHalloweenWindow(){const today=getCircleUpEasterDate(),year=Number(today.slice(0,4)),start=`${year}-10-01`,end=`${year}-10-31`;return {active:today>=start&&today<=end,start,end,year}}
function removeCircleUpEasterEggOverlay(){const old=document.getElementById('circleupEasterEggs');if(old)old.remove()}
async function loadEasterHunt(){
 if(!currentUser)return;const panel=document.getElementById('easterSeasonalPanel'),status=document.getElementById('cuEasterStatus'),shopFeature=document.getElementById('cuEasterShopFeature'),shopRoot=document.getElementById('cuEasterShop'),balanceNode=document.getElementById('cuEasterBalance');
 const easterWindow=getCircleUpEasterWindow();const huntAdminEnabled=circleUpEasterControls.huntEnabled===true,shopAdminEnabled=circleUpEasterControls.shopEnabled===true;const huntEnabled=huntAdminEnabled&&easterWindow.active,shopEnabled=shopAdminEnabled&&easterWindow.active;
 // Admin switches are master overrides; seasonal dates are calculated automatically each year.
 if(panel)panel.style.display=(shopEnabled||huntEnabled)?'':'none';
 if(!huntEnabled)removeCircleUpEasterEggOverlay();
 if(!huntEnabled&&!shopEnabled){if(panel)panel.style.display='none';return}
 try{
  const [walletRes,claimsRes,itemsRes,ownedRes,themeUnlockRes,themePrefRes]=await Promise.all([
   db.from('circleup_easter_wallets').select('eggs').eq('user_id',currentUser.id),
   db.from('circleup_easter_collections').select('egg_code').eq('user_id',currentUser.id).eq('season_year',Number(getCircleUpEasterDate().slice(0,4))).eq('collection_date',getCircleUpEasterDate()),
   shopAdminEnabled?db.from('circleup_easter_shop_items').select('item_code,item_name,description,icon,price,item_type').eq('is_active',true).order('display_order'):Promise.resolve({data:[],error:null}),
   db.from('circleup_easter_inventory').select('item_code').eq('user_id',currentUser.id),
   db.from('circleup_personal_theme_unlocks').select('theme_key').eq('user_id',currentUser.id).eq('theme_key','easter').maybeSingle(),
   db.from('circleup_personal_theme_preferences').select('easter_active').eq('user_id',currentUser.id).maybeSingle()
  ]);
  for(const r of [walletRes,claimsRes,itemsRes,ownedRes,themeUnlockRes,themePrefRes])if(r.error)throw r.error;
  const balance=(walletRes.data||[]).reduce((n,x)=>n+(Number(x.eggs)||0),0);circleUpEasterCollected=new Set((claimsRes.data||[]).map(x=>x.egg_code));
  if(balanceNode)balanceNode.textContent=balance.toLocaleString()+' 🥚';
  if(status){if(!easterWindow.active){status.textContent=`Easter features automatically open on Palm Sunday (${easterWindow.start}) and close after Easter Sunday (${easterWindow.end}) each year. Your eggs, balances, and purchases remain saved.`}else if(huntEnabled){status.textContent=`The Easter Egg Hunt is open for the Easter season. ${circleUpEasterCollected.size}/8 eggs found today. New eggs appear every day at midnight Eastern Time.`}else if(shopEnabled){status.textContent='The Easter Shop is open for the Easter season. The Egg Hunt is currently turned off by an administrator.'}else{status.textContent='The Easter Egg Hunt and Easter Shop are turned off by an administrator. Your eggs, balances, and purchases remain saved.'}}
  if(shopFeature)shopFeature.style.display=shopEnabled?'block':'none';
  if(shopRoot&&shopEnabled){const owned=new Set((ownedRes.data||[]).map(x=>x.item_code)),hasEasterTheme=!!themeUnlockRes.data,easterThemeActive=themePrefRes.data?.easter_active===true;shopRoot.innerHTML=(itemsRes.data||[]).map(item=>{const isTheme=item.item_code==='personal_easter_theme',has=isTheme?hasEasterTheme:owned.has(item.item_code),can=balance>=item.price;const button=isTheme?(has?`<button type="button" onclick="setPersonalEasterTheme(${!easterThemeActive})">${easterThemeActive?'Turn off my theme':'Activate my theme'}</button>`:`<button type="button" ${!can?'disabled':''} onclick="buyEasterShopItem('personal_easter_theme')">${can?'Buy permanently':'Need more eggs'}</button>`):`<button type="button" ${has||!can?'disabled':''} onclick="buyEasterShopItem('${escapeHTML(item.item_code)}')">${has?'Owned · in Inventory':(can?'Buy item':'Need more eggs')}</button>`;return `<article class="cu-shop-item"><div class="cu-shop-item-icon">${escapeHTML(item.icon||'🐣')}</div><strong>${escapeHTML(item.item_name)}</strong><p>${escapeHTML(item.description||'A springtime CircleUp cosmetic.')}</p><div class="cu-item-price">${has&&isTheme?'Permanently unlocked':item.price+' 🥚'}</div>${button}${isTheme?`<div class="muted tiny">${has?(easterThemeActive?'Active on your account':'Owned · currently off'):'Personal theme · one-time purchase · available year-round'}</div>`:''}</article>`}).join('')||'<div class="muted tiny">No Easter items are available right now.</div>'}
  removeCircleUpEasterEggOverlay();if(!huntEnabled)return;
  const appScreen=document.getElementById('appScreen');if(appScreen&&appScreen.classList.contains('hidden'))return;
  const overlay=document.createElement('div');overlay.id='circleupEasterEggs';overlay.setAttribute('aria-label','Hidden Easter eggs');
  CIRCLEUP_EASTER_EGGS.forEach((egg,index)=>{if(circleUpEasterCollected.has(egg.code))return;const b=document.createElement('button');b.type='button';b.className='cu-easter-peek';b.style.left=egg.left;b.style.top=egg.top;b.style.transform=`rotate(${egg.angle}deg)`;b.style.setProperty('--egg-color',egg.color);b.setAttribute('aria-label',`Collect a hidden Easter egg worth ${egg.reward} eggs`);b.title='A little egg is peeking out — click to collect';const shell=document.createElement('span');shell.setAttribute('aria-hidden','true');b.appendChild(shell);b.addEventListener('click',()=>collectEasterEgg(egg.code,b));overlay.appendChild(b)});
  document.body.appendChild(overlay);
 }catch(e){if(status)status.textContent='Could not load the Easter event: '+(e.message||'Please try again.');removeCircleUpEasterEggOverlay()}
}
async function collectEasterEgg(code,button){if(!currentUser||!circleUpEasterControls.huntEnabled)return;if(button)button.disabled=true;const status=document.getElementById('cuEasterStatus');if(status)status.textContent='Collecting your egg…';try{const {data,error}=await db.rpc('circleup_easter_collect_egg',{p_egg_code:code});if(error)throw error;let resultMessage;if(data?.collected){circleUpEasterCollected.add(code);if(button)button.remove();resultMessage=`You found an Easter egg and earned ${data.eggs_awarded} eggs! Your Easter Shop balance is updated.`;}else{resultMessage='You already found this egg today. Come back tomorrow for a fresh hunt!';}await Promise.all([loadEasterHunt(),loadPersonalEasterThemeShop()]);if(status)status.textContent=resultMessage;}catch(e){if(status)status.textContent=e.message||'Could not collect that egg.';if(button)button.disabled=false}}
async function buyEasterShopItem(code){const status=document.getElementById('cuEasterStatus');if(status)status.textContent='Purchasing your Easter item…';try{const {data,error}=await db.rpc('circleup_easter_buy_item',{p_item_code:code});if(error)throw error;if(!data?.success)throw new Error('Purchase was not completed.');await Promise.all([loadEasterHunt(),loadChristmasInventory(null,null),loadPersonalEasterThemeShop(),loadCircleUpHoliday()]);if(status)status.textContent=code==='personal_easter_theme'?'Purchased! Your Personal Easter Theme is permanently unlocked.':'Purchased! Your Easter cosmetic is now in your existing Inventory and is permanently yours.'}catch(e){if(status)status.textContent=e.message||'Could not complete the Easter purchase.'}}

async function renderReels(){
 const root=$('viewContent');
 root.innerHTML=`<section class="panel reels-head"><div><div class="muted tiny">CIRCLEUP VIDEO</div><h2 style="margin:2px 0 0">Reels</h2><p class="muted" style="margin:4px 0 0">Upload a short video or share a link from YouTube, Vimeo, or TikTok.</p></div><button class="secondary small" id="reelsRefreshBtn">Refresh</button></section>
 <section class="panel"><div class="compose-foot"><div><h3 style="margin:0">Share a Reel</h3><div class="muted tiny">Upload an MP4, WebM, or MOV up to 100 MB, or paste a supported video link.</div></div></div>
 <div class="music-form-grid" style="margin-top:14px"><div class="music-field"><label for="reelSourceType">Video source</label><select id="reelSourceType"><option value="upload">Upload video</option><option value="link">Video link</option></select></div><div class="music-field"><label for="reelVisibility">Who can see it?</label><select id="reelVisibility"><option value="public">Everyone in CircleUp</option><option value="private">Only me</option></select></div>
 <div class="music-field full"><label for="reelCaption">Caption (optional)</label><textarea id="reelCaption" maxlength="500" rows="3" placeholder="Add a caption…"></textarea></div>
 <div class="music-field full" id="reelLinkField"><label for="reelUrl">YouTube / Vimeo / TikTok link</label><input id="reelUrl" type="url" inputmode="url" placeholder="https://…"></div>
 <div class="music-field full hidden" id="reelFileField"><label for="reelFile">Video file (MP4, WebM, MOV · up to 100 MB)</label><input id="reelFile" type="file" accept="video/mp4,video/webm,video/quicktime"><div id="reelEditor" class="admin-card hidden" style="margin-top:10px"><strong>Quick video trim</strong><video id="reelEditorPreview" controls playsinline style="width:100%;max-height:260px;margin-top:8px;border-radius:10px"></video><div class="split" style="margin-top:8px"><div class="field"><label for="reelTrimStart">Start (seconds)</label><input id="reelTrimStart" type="number" min="0" step="0.1" value="0"></div><div class="field"><label for="reelTrimEnd">End (seconds)</label><input id="reelTrimEnd" type="number" min="0" step="0.1"></div></div><button type="button" class="secondary small" id="reelTrimBtn" onclick="trimSelectedReelVideo()">Trim and use this clip</button><span id="reelTrimNotice" class="muted tiny"></span><div class="muted tiny">Trimming happens in this browser. The exported clip is WebM; keep the tab open until it finishes.</div></div></div></div>
 <div class="compose-foot" style="margin-top:14px"><span class="muted tiny">Only upload videos you own or are allowed to share.</span><button id="reelSaveDraftBtn" class="secondary" type="button">Save draft</button><button id="reelShareBtn" type="button">Share Reel</button></div><div id="reelNotice"></div></section>
 <section class="panel"><div class="compose-foot"><div><h3 style="margin:0">Your Reel drafts</h3><span class="muted tiny">Private until you publish them.</span></div><button class="secondary small" onclick="renderReelDrafts()">Refresh drafts</button></div><div id="reelDrafts" class="muted tiny">Loading drafts…</div></section>
 <div class="compose-foot" style="padding:4px 2px"><div><h2 style="margin:0">Community Reels</h2><span class="muted tiny">Latest videos shared by CircleUp members</span></div></div><div id="reelsStack" class="reels-stack"><div class="panel empty">Loading videos…</div></div>`;
 $('reelSourceType').onchange=()=>{const link=$('reelSourceType').value==='link';$('reelLinkField').classList.toggle('hidden',!link);$('reelFileField').classList.toggle('hidden',link)};$('reelFile').onchange=()=>{const f=$('reelFile').files?.[0],ed=$('reelEditor'),v=$('reelEditorPreview');if(!f){ed.classList.add('hidden');return}if(!f.type.startsWith('video/')){ed.classList.add('hidden');return}if(window._circleupReelPreviewUrl)URL.revokeObjectURL(window._circleupReelPreviewUrl);window._circleupReelPreviewUrl=URL.createObjectURL(f);v.src=window._circleupReelPreviewUrl;v.onloadedmetadata=()=>{$('reelTrimStart').value='0';$('reelTrimEnd').value=String(Math.floor(v.duration*10)/10);$('reelTrimEnd').max=String(v.duration);ed.classList.remove('hidden');$('reelTrimNotice').textContent='Original clip loaded.'}};
 $('reelShareBtn').onclick=shareCircleReel;$('reelSaveDraftBtn').onclick=saveCircleReelDraft;$('reelsRefreshBtn').onclick=renderReels;
 const {data:rows,error}=await db.from('reels').select('id,user_id,caption,source_type,source_url,storage_path,visibility,created_at').order('created_at',{ascending:false}).limit(100);
 if(error)throw error;
 if(!rows?.length){$('reelsStack').innerHTML='<section class="panel empty"><div class="symbol">▶</div><strong>No Reels yet</strong><p>Be the first to share a video with your community.</p></section>';await renderReelDrafts();return}
 const ids=[...new Set(rows.map(r=>r.user_id))];const {data:profiles,error:profileError}=await db.from('profiles').select('id,username,display_name,avatar_url').in('id',ids);if(profileError)throw profileError;const byId=new Map((profiles||[]).map(p=>[p.id,p]));
 const reels=await Promise.all(rows.map(async r=>{let videoUrl='';if(r.source_type==='upload'&&r.storage_path){const {data,error}=await db.storage.from('circleup-reels').createSignedUrl(r.storage_path,3600);if(!error)videoUrl=data?.signedUrl||''}return {...r,videoUrl,profile:byId.get(r.user_id)||{display_name:'CircleUp member',username:'member'}}}));
 $('reelsStack').innerHTML=reels.map(r=>{const own=r.user_id===currentUser.id;let player='';if(r.source_type==='upload')player=r.videoUrl?`<video data-reel-id="${r.id}" data-reel-owner="${r.user_id}" controls playsinline loop preload="metadata" src="${escapeHTML(r.videoUrl)}" aria-label="Reel by ${escapeHTML(r.profile.display_name||'CircleUp member')}"></video>`:'<div class="reel-unavailable">Video could not be loaded. Refresh to try again.</div>';else player=reelLinkEmbed(r.source_url)||`<div class="reel-link-fallback"><div class="symbol">▶</div><strong>Watch this video</strong><p class="muted tiny">This provider opens outside the feed.</p><a class="secondary small" href="${escapeHTML(r.source_url)}" target="_blank" rel="noopener noreferrer">Open video ↗</a></div>`;return `<article class="reel-card" id="reel-${r.id}">${player}<div class="reel-overlay"><div class="reel-author">${avatarHTML(r.profile)}<div><strong>${escapeHTML(r.profile.display_name||'Member')}</strong><div class="tiny">@${escapeHTML(r.profile.username||'member')} · ${timeAgo(r.created_at)} · ${r.visibility==='private'?'Only you':'Community'}</div></div></div>${r.caption?`<div class="reel-caption">${escapeHTML(r.caption)}</div>`:''}<div class="reel-actions">${r.source_type==='link'?`<a class="secondary small" href="${escapeHTML(r.source_url)}" target="_blank" rel="noopener noreferrer">Open source ↗</a>`:''}<button onclick="shareCircleReelItem('${r.id}')">Share ↗</button>${own?`<button onclick="deleteCircleReel('${r.id}')">Delete</button>`:''}</div></div></article>`}).join('');
 const cards=[...$('reelsStack').querySelectorAll('video')];cards.forEach(v=>v.addEventListener('play',()=>recordCircleReelView(v.dataset.reelId,v.dataset.reelOwner),{once:true}));if('IntersectionObserver' in window){const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{const v=entry.target;if(entry.isIntersecting&&entry.intersectionRatio>.65){v.play().catch(()=>{})}else v.pause()}),{threshold:[.25,.65,.9]});cards.forEach(v=>observer.observe(v))}
 await renderReelDrafts();
}
async function recordCircleReelView(reelId,ownerId){
 if(!currentUser||!reelId||ownerId===currentUser.id)return;
 window.circleUpRecordedReelViews=window.circleUpRecordedReelViews||new Set();
 if(window.circleUpRecordedReelViews.has(reelId))return;
 window.circleUpRecordedReelViews.add(reelId);
 const {error}=await db.from('circleup_reel_views').insert({reel_id:reelId,viewer_id:currentUser.id});
 if(error){window.circleUpRecordedReelViews.delete(reelId);console.warn('Could not record Reel view:',error.message)}
}

async function renderReelDrafts(){const box=$('reelDrafts');if(!box||!currentUser)return;box.textContent='Loading drafts…';try{const {data,error}=await db.from('circleup_reel_drafts').select('id,caption,source_url,storage_path,visibility,created_at').eq('user_id',currentUser.id).order('updated_at',{ascending:false}).limit(50);if(error)throw error;const rows=data||[];box.innerHTML=rows.length?rows.map(d=>`<article class="admin-card" style="margin-top:9px"><strong>${escapeHTML(d.caption||'Untitled Reel')}</strong><div class="admin-meta">${d.storage_path?'Uploaded video':'Video link'} · ${d.visibility==='private'?'Only you':'Public when published'} · Saved ${timeAgo(d.created_at)}</div>${d.source_url?`<a href="${escapeHTML(d.source_url)}" target="_blank" rel="noopener noreferrer">Open saved link ↗</a>`:''}<div class="admin-actions"><button onclick="publishCircleReelDraft('${d.id}')">Publish now</button><button class="secondary" onclick="editCircleReelDraftCaption('${d.id}')">Edit caption</button><button class="danger" onclick="deleteCircleReelDraft('${d.id}')">Delete draft</button></div></article>`).join(''):'<div class="muted tiny">You have no saved Reel drafts.</div>'}catch(e){box.innerHTML=`<div class="notice error">Could not load drafts: ${escapeHTML(e.message||e)}</div>`}}
async function saveCircleReelDraft(){const btn=$('reelSaveDraftBtn');if(!btn||btn.disabled)return;btn.disabled=true;btn.textContent='Saving…';setNotice('reelNotice','');let uploadedPath=null;try{const sourceType=$('reelSourceType').value,caption=$('reelCaption').value.trim(),visibility=$('reelVisibility').value;if(caption.length>500)throw new Error('Captions must be 500 characters or fewer.');let source_url=null,storage_path=null;if(sourceType==='link'){source_url=validateReelLink($('reelUrl').value)}else{const file=$('reelFile').files?.[0];if(!file)throw new Error('Choose a video file first.');const allowed=['video/mp4','video/webm','video/quicktime'];if(!allowed.includes(file.type))throw new Error('Choose an MP4, WebM, or MOV video.');if(file.size>100*1024*1024)throw new Error('Videos must be 100 MB or smaller.');const ext=({'video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov'})[file.type];storage_path=`${currentUser.id}/${crypto.randomUUID()}.${ext}`;const {error:uploadError}=await db.storage.from('circleup-reels').upload(storage_path,file,{cacheControl:'3600',upsert:false,contentType:file.type});if(uploadError)throw uploadError;uploadedPath=storage_path;}const {error}=await db.from('circleup_reel_drafts').insert({user_id:currentUser.id,caption,source_url,storage_path,visibility});if(error)throw error;$('reelCaption').value='';$('reelUrl').value='';$('reelFile').value='';setNotice('reelNotice','Reel saved as a private draft.');await renderReelDrafts()}catch(e){if(uploadedPath){try{await db.storage.from('circleup-reels').remove([uploadedPath])}catch(_){}}setNotice('reelNotice',e.message||'Could not save draft.',true)}finally{btn.disabled=false;btn.textContent='Save draft'}}
async function publishCircleReelDraft(id){if(!confirm('Publish this saved Reel now?'))return;try{const {data:d,error}=await db.from('circleup_reel_drafts').select('id,user_id,caption,source_url,storage_path,visibility').eq('id',id).eq('user_id',currentUser.id).maybeSingle();if(error||!d)throw new Error(error?.message||'Draft not found or you do not own it.');await submitModeratedContent({action:'create-reel',body:d.caption||'',media_path:d.storage_path||null,media_url:d.source_url||null,visibility:d.visibility||'public'});const {error:deleteError}=await db.from('circleup_reel_drafts').delete().eq('id',id).eq('user_id',currentUser.id);if(deleteError){alert('Your Reel was published, but the draft copy could not be removed: '+deleteError.message)}else alert('Reel published.');await renderReels()}catch(e){alert('Could not publish draft: '+(e.message||e))}}
async function editCircleReelDraftCaption(id){const {data:d,error}=await db.from('circleup_reel_drafts').select('caption').eq('id',id).eq('user_id',currentUser.id).maybeSingle();if(error||!d){alert(error?.message||'Draft not found.');return}const next=prompt('Edit your Reel caption (500 characters max):',d.caption||'');if(next===null)return;if(next.length>500){alert('Captions must be 500 characters or fewer.');return}const {error:updateError}=await db.from('circleup_reel_drafts').update({caption:next.trim(),updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',currentUser.id);if(updateError){alert('Could not update caption: '+updateError.message);return}await renderReelDrafts()}
async function deleteCircleReelDraft(id){if(!confirm('Delete this Reel draft?'))return;const {data:d,error}=await db.from('circleup_reel_drafts').select('id,storage_path').eq('id',id).eq('user_id',currentUser.id).maybeSingle();if(error||!d){alert(error?.message||'Draft not found.');return}const {error:deleteError}=await db.from('circleup_reel_drafts').delete().eq('id',id).eq('user_id',currentUser.id);if(deleteError){alert('Could not delete draft: '+deleteError.message);return}if(d.storage_path){const {error:removeError}=await db.storage.from('circleup-reels').remove([d.storage_path]);if(removeError)alert('Draft removed, but its stored video could not be cleaned up: '+removeError.message)}await renderReelDrafts()}
async function trimSelectedReelVideo(){
 const input=$('reelFile'),file=input?.files?.[0],video=$('reelEditorPreview'),btn=$('reelTrimBtn'),notice=$('reelTrimNotice');
 if(!file||!video)return;
 const start=Number($('reelTrimStart').value),end=Number($('reelTrimEnd').value);
 if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>video.duration){notice.textContent='Choose a valid start and end time.';return}
 if(!video.captureStream||!window.MediaRecorder){notice.textContent='This browser does not support in-browser trimming. You can still upload the original clip.';return}
 btn.disabled=true;notice.textContent='Preparing clip…';
 let stream=null,recorder=null;
 try{
  video.pause();video.currentTime=start;await new Promise((resolve,reject)=>{const done=()=>{video.removeEventListener('seeked',done);resolve()};video.addEventListener('seeked',done,{once:true});setTimeout(()=>reject(new Error('Could not seek to the selected start time.')),5000)});
  stream=video.captureStream();const mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))||'';
  recorder=new MediaRecorder(stream,mime?{mimeType:mime}:undefined);const chunks=[];
  const finished=new Promise((resolve,reject)=>{recorder.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};recorder.onerror=()=>reject(new Error('The browser could not encode this clip.'));recorder.onstop=()=>resolve(new Blob(chunks,{type:recorder.mimeType||'video/webm'}));});
  recorder.start(200);const stop=()=>{if(recorder&&recorder.state!=='inactive')recorder.stop()};
  const tick=()=>{if(video.currentTime>=end)stop()};video.addEventListener('timeupdate',tick);video.addEventListener('ended',stop,{once:true});
  await video.play();await finished;video.removeEventListener('timeupdate',tick);video.pause();
  const blob=await finished.catch(()=>null);if(!blob||!blob.size)throw new Error('No trimmed video was created.');
  const trimmed=new File([blob],`circleup-trim-${Date.now()}.webm`,{type:'video/webm'});if(trimmed.size>100*1024*1024)throw new Error('The trimmed clip is over 100 MB. Choose a shorter clip.');
  const dt=new DataTransfer();dt.items.add(trimmed);input.files=dt.files;
  if(window._circleupReelPreviewUrl)URL.revokeObjectURL(window._circleupReelPreviewUrl);window._circleupReelPreviewUrl=URL.createObjectURL(trimmed);video.src=window._circleupReelPreviewUrl;notice.textContent=`Trimmed clip ready (${(trimmed.size/1024/1024).toFixed(1)} MB).`;
 }catch(e){notice.textContent=e.message||'Could not trim this clip.'}
 finally{if(stream)stream.getTracks().forEach(t=>t.stop());btn.disabled=false}
}

async function shareCircleReel(){const btn=$('reelShareBtn');if(btn.disabled)return;btn.disabled=true;btn.textContent='Sharing…';setNotice('reelNotice','');let uploadedPath=null;try{
 const sourceType=$('reelSourceType').value,caption=$('reelCaption').value.trim(),visibility=$('reelVisibility').value;if(caption.length>500)throw new Error('Captions must be 500 characters or fewer.');let source_url=null,storage_path=null;
 if(sourceType==='link')source_url=validateReelLink($('reelUrl').value);else{const file=$('reelFile').files?.[0];if(!file)throw new Error('Choose a video file first.');const allowed=['video/mp4','video/webm','video/quicktime'];if(!allowed.includes(file.type))throw new Error('Choose an MP4, WebM, or MOV video.');if(file.size>100*1024*1024)throw new Error('Videos must be 100 MB or smaller.');const ext=({'video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov'})[file.type];storage_path=`${currentUser.id}/${crypto.randomUUID()}.${ext}`;const {error:uploadError}=await db.storage.from('circleup-reels').upload(storage_path,file,{cacheControl:'3600',upsert:false,contentType:file.type});if(uploadError)throw uploadError;uploadedPath=storage_path;}
 await submitModeratedContent({action:'create-reel',body:caption,media_url:source_url,media_path:storage_path,visibility});$('reelCaption').value='';$('reelUrl').value='';$('reelFile').value='';setNotice('reelNotice','Reel shared successfully.');await renderReels();
 }catch(e){if(uploadedPath){try{await db.storage.from('circleup-reels').remove([uploadedPath])}catch(_){}}setNotice('reelNotice',e.message||'Could not share Reel.',true)}finally{const b=$('reelShareBtn');if(b){b.disabled=false;b.textContent='Share Reel'}}
}
async function shareCircleReelItem(id){const {data:r,error}=await db.from('reels').select('caption,source_type,source_url').eq('id',id).maybeSingle();if(error||!r){alert(error?.message||'Reel not found.');return}const url=r.source_type==='link'?r.source_url:location.href.split('#')[0]+'#reels';const text=(r.caption||'A video on CircleUp Reels');try{if(navigator.share)await navigator.share({title:'CircleUp Reel',text,url});else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(`${text}\n${url}`);alert('Reel share copied.')}else prompt('Copy Reel share:',`${text}\n${url}`)}catch(e){if(e?.name!=='AbortError')alert('Could not share this Reel.')}}
async function deleteCircleReel(id){if(!confirm('Delete this Reel?'))return;const {data:r,error}=await db.from('reels').select('id,user_id,storage_path').eq('id',id).maybeSingle();if(error||!r){alert(error?.message||'Reel not found.');return}if(r.user_id!==currentUser.id){alert('You can only delete your own Reels.');return}if(r.storage_path){const {error:removeError}=await db.storage.from('circleup-reels').remove([r.storage_path]);if(removeError){alert('Could not delete the video file: '+removeError.message);return}}const {error:deleteError}=await db.from('reels').delete().eq('id',id).eq('user_id',currentUser.id);if(deleteError){alert(deleteError.message);return}await renderReels()}

async function sharePost(id){const url=location.href.split('#')[0]+'#post-'+id;try{if(navigator.share){await navigator.share({title:'CircleUp post',text:'Check out this CircleUp post',url})}else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);alert('Post link copied. Share it with someone who can access CircleUp.')}else{prompt('Copy this post link:',url)}}catch(e){if(e?.name!=='AbortError')alert('Could not share this post on this device.')}}
async function renderSavedPosts(){const root=$('viewContent');root.innerHTML='<section class="panel"><div class="compose-foot"><h2 class="section-title">Saved posts</h2><button onclick="createSavedCollection()">＋ New collection</button></div><p class="muted">Keep posts you want to come back to. Only you can see your saved list.</p><div id="savedCollections" class="muted tiny">Loading collections…</div></section><div id="savedFeed"><div class="empty">Loading your saved posts…</div></div>';const {data:collections,error:collectionError}=await db.from('circleup_saved_collections').select('id,name,created_at').eq('user_id',currentUser.id).order('created_at',{ascending:false});if(collectionError)throw collectionError;$('savedCollections').innerHTML=collections?.length?collections.map(c=>`<div class="person-row"><div class="person-info"><strong>${escapeHTML(c.name)}</strong><span>Saved collection</span></div><button class="secondary small" onclick="openSavedCollection('${c.id}')">Open</button></div>`).join(''):'No collections yet. Create one to organize saved posts.';const {data:rows,error}=await db.from('saved_posts').select('post_id,created_at').eq('user_id',currentUser.id).order('created_at',{ascending:false});if(error)throw error;const ids=(rows||[]).map(r=>r.post_id);savedPostIds=new Set(ids);if(!ids.length){$('savedFeed').innerHTML='<section class="panel empty"><div class="symbol">▣</div><strong>No saved posts yet</strong><p>Tap Save on any post to keep it here for later.</p><button onclick="showView(\'home\')">Explore the feed</button></section>';return}const {data:posts,error:postError}=await db.from('posts').select('id,author_id,body,image_url,media_type,created_at,profiles!posts_author_id_fkey(id,username,display_name,avatar_url),likes(user_id),comments(id)').in('id',ids);if(postError)throw postError;const byId=new Map((posts||[]).map(p=>[p.id,p]));const ordered=ids.map(id=>byId.get(id)).filter(Boolean);$('savedFeed').innerHTML=ordered.length?renderPostCards(ordered):'<section class="panel empty">Those posts are no longer available.</section>'}
async function openSavedCollection(id){const {data:items,error}=await db.from('circleup_saved_collection_posts').select('post_id').eq('collection_id',id);if(error){alert(error.message);return}const ids=(items||[]).map(x=>x.post_id);const box=$('savedFeed');if(!ids.length){box.innerHTML='<section class="panel empty">This collection is empty.</section>';return}const {data:posts,error:e}=await db.from('posts').select('id,author_id,body,image_url,media_type,created_at,profiles!posts_author_id_fkey(id,username,display_name,avatar_url),likes(user_id),comments(id)').in('id',ids);if(e){alert(e.message);return}const byId=new Map((posts||[]).map(p=>[p.id,p]));box.innerHTML=renderPostCards(ids.map(x=>byId.get(x)).filter(Boolean))}
async function toggleSavePost(postId,isSaved){const result=isSaved?await db.from('saved_posts').delete().eq('user_id',currentUser.id).eq('post_id',postId):await db.from('saved_posts').insert({user_id:currentUser.id,post_id:postId});if(result.error){alert('Could not update saved posts: '+result.error.message);return}if(isSaved)savedPostIds.delete(postId);else savedPostIds.add(postId);if(currentView==='saved')await renderSavedPosts();else if(currentView==='home')await loadFeed();else if(currentView==='reels')await renderReels();else if(currentView==='publicProfile')await renderPublicProfile();else if(currentView==='profile')await renderProfile()}
async function editOwnPost(id){const {data:post,error:loadError}=await db.from('posts').select('body,image_url').eq('id',id).eq('author_id',currentUser.id).maybeSingle();if(loadError||!post){alert(loadError?.message||'You can only edit your own posts.');return}const body=prompt('Edit your post text (leave blank if the post is only a photo/video):',post.body||'');if(body===null)return;if(body.length>10000){alert('Posts must be 10,000 characters or fewer.');return}if(!body.trim()&&!post.image_url){alert('A text-only post cannot be empty.');return}try{await submitModeratedContent({action:'edit-post',id,body:body.trim()})}catch(err){alert('Could not edit your post: '+err.message);return}await renderView()}
async function deletePost(id){if(!confirm('Delete this post?'))return;const {error}=await db.from('posts').delete().eq('id',id);if(error){alert(error.message);return}await loadFeed()}
async function refreshPostSurface(postId){if(currentView==='home'){await loadFeed();return}if(currentView==='saved'){await renderSavedPosts();return}if(currentView==='reels'){await renderReels();return}if(currentView==='publicProfile'){await renderPublicProfile();return}if(currentView==='profile'){await renderProfile();return}if(currentView==='studio'){await renderCreatorStudio();return}await renderView()}
async function toggleLike(postId,liked){if(!currentUser?.id){alert('Please sign in to like posts.');return}const button=document.activeElement; if(button&&button.tagName==='BUTTON')button.disabled=true;try{const {data:existing,error:checkError}=await db.from('likes').select('post_id').eq('post_id',postId).eq('user_id',currentUser.id).maybeSingle();if(checkError)throw checkError;let res;if(existing){res=await db.from('likes').delete().eq('post_id',postId).eq('user_id',currentUser.id)}else{res=await db.from('likes').upsert({post_id:postId,user_id:currentUser.id},{onConflict:'post_id,user_id',ignoreDuplicates:true})}if(res.error)throw res.error;await refreshPostSurface(postId)}catch(err){alert('Could not update like: '+(err?.message||err))}finally{if(button)button.disabled=false}}
async function toggleComments(postId){const box=$('comments-'+postId);if(!box.classList.contains('hidden')){box.classList.add('hidden');return}box.classList.remove('hidden');box.innerHTML='<div class="muted tiny">Loading comments…</div>';const {data,error}=await db.from('comments').select('id,body,created_at,author_id,profiles!comments_author_id_fkey(id,username,display_name,avatar_url)').eq('post_id',postId).order('created_at');if(error){box.innerHTML=`<p class="muted">${escapeHTML(error.message)}</p>`;return}const ids=[...new Set((data||[]).map(c=>c.author_id))];let loadouts=[],badges=[],catalog=[];if(ids.length){const results=await Promise.all([db.from('circleup_member_loadout').select('user_id,equipped_title_code').in('user_id',ids),db.from('circleup_member_equipped_badges').select('user_id,achievement_code').in('user_id',ids),db.from('circleup_achievement_catalog').select('code,name,icon,symbol_image_url,is_title')]);if(!results[0].error)loadouts=results[0].data||[];if(!results[1].error)badges=results[1].data||[];if(!results[2].error)catalog=results[2].data||[]}const cat=new Map(catalog.map(a=>[a.code,a])),titleByUser=new Map(loadouts.map(x=>[x.user_id,cat.get(x.equipped_title_code)])),badgeByUser=new Map();for(const b of badges){const a=cat.get(b.achievement_code);if(a){if(!badgeByUser.has(b.user_id))badgeByUser.set(b.user_id,[]);if(badgeByUser.get(b.user_id).length<3)badgeByUser.get(b.user_id).push(a)}}box.innerHTML=`<div class="comment-list">${(data||[]).map(c=>{const title=titleByUser.get(c.author_id),items=badgeByUser.get(c.author_id)||[];return `<div class="comment">${avatarHTML(c.profiles)}<div><strong>${escapeHTML(c.profiles?.display_name||'Member')}</strong>${(title||items.length)?`<div class="cu-comment-identity">${title?`<span class="cu-comment-title">TITLE · ${escapeHTML(title.name)}</span>`:''}${items.map(a=>`<span class="cu-comment-badge">${escapeHTML(a.icon||'✦')} ${escapeHTML(a.name)}</span>`).join('')}</div>`:''}<div>${escapeHTML(c.body)}</div><span class="muted tiny">${timeAgo(c.created_at)}</span><div><button class="secondary small" onclick="reportComment('${c.id}')">Report</button></div></div></div>`}).join('')||'<span class="muted tiny">No comments yet. Start the conversation.</span>'}</div><form class="comment-form" id="comment-form-${postId}"><input id="comment-input-${postId}" maxlength="1000" required placeholder="Write a comment…"><button>Send</button></form>`;$('comment-form-'+postId).onsubmit=async e=>{e.preventDefault();if(!currentUser?.id){alert('Please sign in to comment.');return}const form=$('comment-form-'+postId),input=$('comment-input-'+postId),body=input.value.trim(),send=form?.querySelector('button');if(!body){input?.focus();return}if(body.length>1000){alert('Comments must be 1,000 characters or fewer.');return}if(send){send.disabled=true;send.textContent='Sending…'}try{await submitModeratedContent({action:'create-comment',post_id:postId,body});await refreshPostSurface(postId);const refreshedBox=$('comments-'+postId);if(refreshedBox){refreshedBox.classList.add('hidden');await toggleComments(postId)}}catch(err){alert('Could not post comment: '+(err?.message||err))}finally{if(send){send.disabled=false;send.textContent='Send'}}}}
async function openBlockPicker(){const chosen=await openPeoplePicker({title:'Choose someone to block',multiple:false,confirmLabel:'Block selected'});if(!chosen?.length)return;await blockMember(chosen[0].id)}
async function blockMember(id){if(!id||id===currentUser.id)return;if(!confirm('Block this member? They will no longer be able to start a direct chat with you.'))return;const {error}=await db.from('blocked_users').insert({blocker_id:currentUser.id,blocked_id:id});if(error){alert('Could not block this member: '+error.message);return}await renderSafetySettings()}
async function unblockUser(id){
 const result=await db.from('blocked_users').delete().eq('blocker_id',currentUser.id).eq('blocked_id',id);
 if(result.error){alert('Could not unblock member: '+result.error.message);return}
 await renderSafetySettings();
}
async function isBlockedEitherWay(userId){
 if(!userId||userId===currentUser.id)return false;
 const result=await db.from('blocked_users').select('blocker_id,blocked_id').or('and(blocker_id.eq.'+currentUser.id+',blocked_id.eq.'+userId+'),and(blocker_id.eq.'+userId+',blocked_id.eq.'+currentUser.id+')').limit(1);
 if(result.error)throw result.error;return !!result.data?.length;
}

let friendRequestTab='incoming';
let explorePosts=[],explorePeople=[],exploreTab='posts',exploreTerm='',exploreTag='';
async function openReportForm(kind,id){
 const config={post:{table:'posts',owner:'author_id',body:'body',label:'Post'},comment:{table:'comments',owner:'author_id',body:'body',label:'Comment'},message:{table:'messages',owner:'sender_id',body:'body',label:'Message'}};
 let targetUserId=id,excerpt='',label='Account';
 if(config[kind]){
  const c=config[kind];const {data,error}=await db.from(c.table).select(`id,${c.owner},${c.body}`).eq('id',id).maybeSingle();
  if(error||!data){alert(error?.message||'That item is no longer available.');return}
  targetUserId=data[c.owner];excerpt=String(data[c.body]||'').slice(0,2500);label=c.label;
 }
 const old=document.getElementById('circleReportOverlay');if(old)old.remove();
 const overlay=document.createElement('div');overlay.id='circleReportOverlay';overlay.style.cssText='position:fixed;inset:0;z-index:99999;background:rgba(4,12,20,.78);display:flex;align-items:center;justify-content:center;padding:18px;overflow:auto';
 overlay.innerHTML=`<section class="panel" role="dialog" aria-modal="true" aria-labelledby="circleReportTitle" style="width:min(560px,100%);max-height:90vh;overflow:auto;padding:22px"><div class="compose-foot"><div><div class="eyebrow">CIRCLEUP SAFETY</div><h2 id="circleReportTitle" style="margin:5px 0">Submit a report</h2></div><button type="button" class="secondary small" id="closeCircleReport">Close</button></div><p class="muted">Tell the moderation team what happened. Reports are only visible to authorized staff.</p><form id="circleReportForm"><label for="circleReportCategory"><strong>What's the problem?</strong></label><select id="circleReportCategory" required style="width:100%;margin:7px 0 14px"><option value="">Choose a reason</option><option>Bullying or harassment</option><option>Hate or discrimination</option><option>Threats or encouragement of harm</option><option>Inappropriate content</option><option>Spam or scam</option><option>Impersonation</option><option>Sharing private information</option><option>Other</option></select><label for="circleReportDetails"><strong>Explain what is wrong</strong></label><textarea id="circleReportDetails" required minlength="8" maxlength="2000" rows="5" placeholder="Describe what happened and why it should be reviewed…" style="width:100%;margin:7px 0 12px;resize:vertical"></textarea><div class="admin-meta" style="margin-bottom:14px">Reporting: ${escapeHTML(label)}${excerpt?` · “${escapeHTML(excerpt.slice(0,180))}${excerpt.length>180?'…':''}”`:''}</div><div id="circleReportNotice" class="muted tiny" aria-live="polite"></div><div class="admin-actions"><button type="submit" id="circleReportSubmit">Send report</button><button type="button" class="secondary" id="cancelCircleReport">Cancel</button></div></form></section>`;
 document.body.appendChild(overlay);
 const close=()=>overlay.remove();overlay.querySelector('#closeCircleReport').onclick=close;overlay.querySelector('#cancelCircleReport').onclick=close;
 overlay.addEventListener('click',e=>{if(e.target===overlay)close()});
 overlay.querySelector('#circleReportForm').addEventListener('submit',async e=>{
  e.preventDefault();const btn=overlay.querySelector('#circleReportSubmit'),notice=overlay.querySelector('#circleReportNotice');btn.disabled=true;btn.textContent='Submitting…';
  const category=overlay.querySelector('#circleReportCategory').value,details=overlay.querySelector('#circleReportDetails').value.trim();
  const payload={reporter_id:currentUser.id,reason:category+': '+details,reason_category:category,details,target_excerpt:excerpt||null,target_label:label,reported_user_id:targetUserId};
  if(kind==='post')payload.post_id=id;else if(kind==='comment')payload.comment_id=id;else if(kind==='message')payload.message_id=id;
  if(!confirm('Submit this report to the CircleUp safety team? Reports should be used for genuine safety or rule concerns.')){btn.disabled=false;btn.textContent='Send report';return}
  const {error}=await db.from('reports').insert(payload);
  if(error){notice.textContent='Could not submit report: '+error.message;btn.disabled=false;btn.textContent='Send report';return}
  notice.textContent='Report submitted. Thank you for helping keep CircleUp safe.';btn.textContent='Submitted';setTimeout(close,1100);
 });
}
async function reportMessage(id){return openReportForm('message',id)}
async function reportPost(id){return openReportForm('post',id)}
async function reportComment(id){return openReportForm('comment',id)}
async function reportUser(id){return openReportForm('user',id)}


async function renderExplore(){
 const root=$('viewContent');
 root.innerHTML=`<section class="panel explore-hero"><div class="eyebrow">CIRCLEUP · EXPLORE</div><h2>Find your next favorite thing.</h2><p class="muted">Search community posts, discover people, and jump into conversations that interest you.</p><div class="explore-stat-grid"><div class="explore-stat"><strong id="explorePostCount">—</strong><span>Recent posts</span></div><div class="explore-stat"><strong id="explorePeopleCount">—</strong><span>Members</span></div><div class="explore-stat"><strong id="exploreTagCount">—</strong><span>Topics found</span></div></div><div class="explore-search"><input id="exploreSearch" maxlength="100" placeholder="Search posts, people, captions, or #topics…" autocomplete="off" aria-label="Search community"><button onclick="runExploreSearch()">Search</button><button class="secondary" onclick="clearExploreSearch()">Clear</button></div><div class="explore-tags" id="exploreTrending"><span class="muted tiny">Finding trending topics…</span></div></section><section class="panel"><div class="compose-foot"><div><h3 style="margin:0">Suggested accounts</h3><span class="muted tiny">Based on people you follow and shared connections</span></div><span class="muted tiny">Updated on refresh</span></div><div id="exploreRecommended" class="people-grid"><span class="muted tiny">Finding people you may know…</span></div></section><div class="explore-tabs"><button class="active" id="exploreTabPosts" onclick="setExploreTab('posts')">All posts</button><button class="secondary" id="exploreTabPhotos" onclick="setExploreTab('photos')">Photos</button><button class="secondary" id="exploreTabVideos" onclick="setExploreTab('videos')">Videos</button><button class="secondary" id="exploreTabPeople" onclick="setExploreTab('people')">People</button></div><div class="explore-results-meta"><span id="exploreResultLabel">Loading community…</span><button class="secondary small" onclick="refreshExplore()">↻ Refresh</button></div><div id="exploreResults"><section class="panel empty">Loading Explore…</section></div>`;
 await refreshExplore();
 const input=$('exploreSearch');input.oninput=()=>{exploreTerm=input.value.trim().toLowerCase();exploreTag='';renderExploreResults()};input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();runExploreSearch()}};
}

function renderPostCards(posts) {
  return (posts || []).filter(p=>!circleUpMutedIds.has(p.author_id)&&!circleUpBlockedIds.has(p.author_id)).map(p => {
    const author = p.profiles || {
      display_name: "CircleUp member",
      username: "member"
    };

    const liked = (p.likes || []).some(
      l => l.user_id === currentUser.id
    );

    const saved = savedPostIds.has(p.id);

    const adminNav = document.getElementById("adminNav");
    const isAdmin = adminNav && !adminNav.classList.contains("hidden");
    const canDelete = p.author_id === currentUser.id || isAdmin;

    const media = p.image_url
      ? (p.media_type === "video"
        ? `<video class="post-video"
             src="${escapeHTML(p.image_url)}"
             controls playsinline preload="metadata"></video>`
        : `<img class="post-image"
             src="${escapeHTML(p.image_url)}"
             alt="Post image" loading="lazy">`)
      : "";

    return `
      <article class="panel" id="post-${p.id}">
        ${p._repostBy ? `<div class="muted tiny" style="margin-bottom:9px">⤴ Reposted by ${escapeHTML(p._repostBy.display_name||p._repostBy.username||'CircleUp member')} ${p._repostCommentary?`· “${escapeHTML(p._repostCommentary)}”`:''}</div>` : ''}
        <div class="post-head">
          ${avatarHTML(author)}
          <div class="details">
            <strong>${escapeHTML(author.display_name || "CircleUp member")} ${author.username === "circleupo" ? '<span class="verified-mark" title="Official CircleUp account">✓</span>' : ''}</strong>
            <span class="muted tiny">
              @${escapeHTML(author.username || "member")}
              · ${timeAgo(p.created_at)}
            </span>
          </div>

          ${canDelete
            ? `<button class="secondary small"
                 onclick="deletePost('${p.id}')">Delete</button>`
            : ""}
        </div>

        <div class="post-body">${renderPostTextWithTags(p.body || "")}</div>

        ${media}

        <div class="post-actions">
          <button class="${liked ? "liked" : ""}"
            onclick="toggleLike('${p.id}',${liked})">
            ${liked ? "♥" : "♡"} ${(p.likes || []).length} likes
          </button>

          <button onclick="toggleComments('${p.id}')">
            ▤ ${(p.comments || []).length} comments
          </button>

          <button class="${saved ? "liked" : ""}"
            onclick="toggleSavePost('${p.id}',${saved})">
            ${saved ? "▣ Saved" : "▢ Save"}
          </button>

          <button onclick="sharePost('${p.id}')">↗ Share</button>
          <button onclick="repostPost('${p.id}')">⤴ Repost</button>
          <button onclick="addPostToCollection('${p.id}')">＋ Collection</button>
          ${p.author_id===currentUser.id?`<button onclick="togglePinPost('${p.id}')">⌖ Pin</button>`:""}
          <button onclick="reportPost('${p.id}')">⚑ Report</button>
          ${p.author_id!==currentUser.id?`<button onclick="muteMember('${p.author_id}')">Mute member</button>`:""}
        </div>

        <div id="comments-${p.id}" class="hidden"></div>
      </article>
    `;
  }).join("");
}

async function refreshExplore(){
 const root=$('exploreResults');if(root)root.innerHTML='<section class="panel empty">Loading fresh posts and members…</section>';
 const [postsRes,peopleRes,followsRes,savedRes]=await Promise.all([
  db.from('posts').select('id,author_id,body,image_url,media_type,created_at,profiles!posts_author_id_fkey(id,username,display_name,avatar_url),likes(user_id),comments(id)').order('created_at',{ascending:false}).limit(120),
  db.from('profiles').select('id,username,display_name,bio,avatar_url,created_at').neq('id',currentUser.id).order('created_at',{ascending:false}).limit(120),
  db.from('follows').select('following_id').eq('follower_id',currentUser.id),
  db.from('saved_posts').select('post_id').eq('user_id',currentUser.id)
 ]);
 for(const r of [postsRes,peopleRes,followsRes,savedRes])if(r.error)throw r.error;
 explorePosts=(postsRes.data||[]).filter(p=>!circleUpMutedIds.has(p.author_id)&&!circleUpBlockedIds.has(p.author_id));explorePeople=(peopleRes.data||[]).filter(p=>!circleUpBlockedIds.has(p.id));window.circleUpExploreFollowed=new Set((followsRes.data||[]).map(x=>x.following_id));savedPostIds=new Set((savedRes.data||[]).map(x=>x.post_id));
 const followedIds=[...(window.circleUpExploreFollowed||[])];let mutualRows=[];if(followedIds.length){const {data:mr,error:me}=await db.from('follows').select('follower_id,following_id').in('follower_id',followedIds);if(me)throw me;mutualRows=mr||[];}const mutualCounts=new Map();for(const row of mutualRows){if(row.following_id!==currentUser.id&&!window.circleUpExploreFollowed.has(row.following_id)&&!circleUpBlockedIds.has(row.following_id))mutualCounts.set(row.following_id,(mutualCounts.get(row.following_id)||0)+1);}const recommended=[...explorePeople].filter(p=>!window.circleUpExploreFollowed.has(p.id)).sort((a,b)=>(mutualCounts.get(b.id)||0)-(mutualCounts.get(a.id)||0)||new Date(b.created_at)-new Date(a.created_at)).slice(0,6);const recBox=$('exploreRecommended');if(recBox)recBox.innerHTML=recommended.length?recommended.map(p=>`<div class="person-row"><div class="person-info">${avatarHTML(p)}<strong>${escapeHTML(p.display_name||'CircleUp member')}</strong><span>@${escapeHTML(p.username||'member')} · ${mutualCounts.get(p.id)||0} shared connections</span></div><div class="admin-actions"><button class="secondary small" onclick="exploreToggleFollow('${p.id}')">Follow</button><button class="secondary small" onclick="openPublicProfile('${p.id}')">Profile</button></div></div>`).join(''):'<span class="muted tiny">Follow a few people to get account suggestions here.</span>';
 const tags=new Map();for(const post of explorePosts){for(const match of String(post.body||'').toLowerCase().matchAll(/(?:^|\s)#([a-z0-9_]{2,30})/g)){const tag=match[1];tags.set(tag,(tags.get(tag)||0)+1)}}
 const trending=[...tags.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,10);
 $('explorePostCount').textContent=explorePosts.length;$('explorePeopleCount').textContent=explorePeople.length;$('exploreTagCount').textContent=tags.size;
 $('exploreTrending').innerHTML=trending.length?'<span class="muted tiny" style="width:100%">TRENDING TOPICS</span>'+trending.map(([tag,count])=>`<button class="explore-tag" onclick="exploreHashtag('${tag}')">#${escapeHTML(tag)} <span style="opacity:.65">${count}</span></button>`).join(''):'<span class="muted tiny">No hashtags yet. Add a #topic to a post to help people discover it.</span>';
 renderExploreResults();
}
function setExploreTab(tab){exploreTab=tab;['posts','photos','videos','people'].forEach(t=>{const b=$('exploreTab'+t[0].toUpperCase()+t.slice(1));if(b)b.className=t===tab?'active':'secondary'});renderExploreResults()}
function runExploreSearch(){exploreTerm=($('exploreSearch')?.value||'').trim().toLowerCase();exploreTag='';renderExploreResults()}
function clearExploreSearch(){exploreTerm='';exploreTag='';if($('exploreSearch'))$('exploreSearch').value='';renderExploreResults()}
function exploreHashtag(tag){exploreTag=String(tag||'').toLowerCase();exploreTerm='';if($('exploreSearch'))$('exploreSearch').value='#'+exploreTag;setExploreTab('posts')}
function renderExploreResults(){
 const root=$('exploreResults');if(!root)return;const term=exploreTag||exploreTerm.replace(/^#/,'');
 if(exploreTab==='people'){
  const rows=explorePeople.filter(p=>!term||[p.username,p.display_name,p.bio].some(v=>String(v||'').toLowerCase().includes(term)));
  $('exploreResultLabel').textContent=`${rows.length} member${rows.length===1?'':'s'} ${term?'matching “'+term+'”':'to discover'}`;
  root.innerHTML=rows.length?rows.map(p=>{const following=window.circleUpExploreFollowed?.has(p.id);return `<section class="panel explore-person">${avatarHTML(p)}<div class="person-info"><strong>${escapeHTML(p.display_name||'CircleUp member')}</strong><span class="muted tiny">@${escapeHTML(p.username||'member')}</span><p>${escapeHTML(p.bio||'A CircleUp member. Say hello!')}</p></div><div class="explore-person-actions"><button class="${following?'secondary':''}" onclick="exploreToggleFollow('${p.id}',${!!following})">${following?'Following · Unfollow':'＋ Follow'}</button><button class="secondary" onclick="openPublicProfile('${p.id}')">View profile</button><button class="secondary" onclick="newConversationWith('${escapeHTML(p.username||'')}')">Message</button></div></section>`}).join(''):'<section class="panel empty"><div class="symbol">⌕</div><strong>No members matched</strong><p>Try a different name, username, or bio keyword.</p></section>';return;
 }
 let rows=explorePosts.filter(p=>{if(exploreTab==='photos'&&(!p.image_url||p.media_type==='video'))return false;if(exploreTab==='videos'&&p.media_type!=='video')return false;if(!term)return true;const body=String(p.body||'').toLowerCase(),author=p.profiles||{};if(exploreTag)return new RegExp('(?:^|\\s)#'+exploreTag+'(?:\\b|$)','i').test(body);return body.includes(term)||String(author.display_name||'').toLowerCase().includes(term)||String(author.username||'').toLowerCase().includes(term)});
 $('exploreResultLabel').textContent=`${rows.length} ${exploreTab==='videos'?'video':exploreTab==='photos'?'photo':'post'}${rows.length===1?'':'s'} ${term?'matching “'+term+'”':'from the community'}`;
 root.innerHTML=rows.length?renderPostCards(rows):`<section class="panel empty"><div class="symbol">✦</div><strong>No results found</strong><p>Try another keyword or switch tabs to explore more of CircleUp.</p><button class="secondary" onclick="clearExploreSearch()">Clear search</button></section>`;
}
async function exploreToggleFollow(id,isFollowing){await toggleFollow(id,isFollowing);if(currentUser&&currentView==='explore'){const followed=window.circleUpExploreFollowed||new Set();if(isFollowing)followed.delete(id);else followed.add(id);window.circleUpExploreFollowed=followed;renderExploreResults()}}
async function renderDiscover(){
 const root=$('viewContent');
 root.innerHTML=`<section class="panel"><h2 class="section-title">Find your people</h2><p class="muted">Find members, follow people, and manage your friendships.</p><input id="peopleSearch" placeholder="Search by name or username…" autocomplete="off"></section><section class="panel"><div class="compose-foot"><h3 style="margin:0">Friendships</h3><button class="secondary small" onclick="refreshFriendRequestPanel()">Refresh</button></div><div class="friend-tabs" style="display:flex;gap:8px;flex-wrap:wrap;margin:14px 0"><button class="small" id="friendTabIncoming" onclick="switchFriendTab('incoming')">Incoming <span id="incomingCount">—</span></button><button class="secondary small" id="friendTabSent" onclick="switchFriendTab('sent')">Sent <span id="sentCount">—</span></button><button class="secondary small" id="friendTabFriends" onclick="switchFriendTab('friends')">Friends <span id="friendsCount">—</span></button></div><div id="incomingRequests" class="muted tiny">Loading friendships…</div></section><div id="peopleResults"></div>`;
 await refreshFriendRequestPanel();
 const run=async()=>{const term=$('peopleSearch').value.trim().toLowerCase();let q=db.from('profiles').select('id,username,display_name,bio,avatar_url').neq('id',currentUser.id).limit(60);if(term)q=q.or(`username.ilike.%${term}%,display_name.ilike.%${term}%`);const [{data:profiles,error},{data:follows,error:followError},{data:requests,error:requestError}]=await Promise.all([q,db.from('follows').select('following_id').eq('follower_id',currentUser.id),db.from('friend_requests').select('sender_id,receiver_id,status').or(`sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`)]);if(error)throw error;if(followError)throw followError;if(requestError)throw requestError;const followed=new Set((follows||[]).map(x=>x.following_id));const requestByPerson=new Map();(requests||[]).forEach(r=>{const other=r.sender_id===currentUser.id?r.receiver_id:r.sender_id;requestByPerson.set(other,{...r,other})});$('peopleResults').innerHTML=(profiles||[]).length?(profiles||[]).map(p=>{const req=requestByPerson.get(p.id);let friendLabel='Add friend',friendAction=`sendFriendRequest('${p.id}')`,friendDisabled='';if(req?.status==='accepted'){friendLabel='Friends ✓';friendDisabled='disabled'}else if(req?.status==='pending'&&req.sender_id===currentUser.id){friendLabel='Request sent';friendDisabled='disabled'}else if(req?.status==='pending'&&req.receiver_id===currentUser.id){friendLabel='Respond to request';friendAction=`switchFriendTab('incoming')`}else if(req?.status==='declined'&&req.sender_id===currentUser.id){friendLabel='Request declined';friendDisabled='disabled'}return `<div class="panel person-row">${avatarHTML(p)}<div class="person-info"><strong>${escapeHTML(p.display_name)}</strong><span>@${escapeHTML(p.username)}</span><div class="muted tiny">${onlineUserIds.has(p.id)?'<span class="online-dot"></span> Online · ':''}${escapeHTML(p.bio||'New to CircleUp')}</div></div><div style="display:grid;gap:6px"><button class="${followed.has(p.id)?'secondary':''}" onclick="toggleFollow('${p.id}',${followed.has(p.id)})">${followed.has(p.id)?'Following':'Follow'}</button><button class="secondary" ${friendDisabled} onclick="${friendAction}">${friendLabel}</button><button class="secondary small" onclick="reportUser('${p.id}')">Report</button></div></div>`}).join(''):'<section class="panel empty">No profiles found. Try another search.</section>'};
 $('peopleSearch').oninput=()=>{clearTimeout(window.searchDelay);window.searchDelay=setTimeout(()=>run().catch(e=>showFriendError(e)),250)};await run();
}
function showFriendError(error){const box=$('incomingRequests');if(box)box.innerHTML=`<div class="notice error">${escapeHTML(error?.message||'Could not load friend requests.')}</div>`}
function switchFriendTab(tab){friendRequestTab=tab;['incoming','sent','friends'].forEach(t=>{const b=$('friendTab'+t[0].toUpperCase()+t.slice(1));if(b)b.className=t===tab?'small':'secondary small'});loadFriendRequestTab().catch(showFriendError)}
async function refreshFriendRequestPanel(){try{const {data,error}=await db.from('friend_requests').select('id,sender_id,receiver_id,status,created_at').or(`sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`).order('created_at',{ascending:false}).limit(200);if(error)throw error;const rows=data||[];const incoming=rows.filter(r=>r.receiver_id===currentUser.id&&r.status==='pending');const sent=rows.filter(r=>r.sender_id===currentUser.id&&r.status==='pending');const friends=rows.filter(r=>r.status==='accepted');$('incomingCount').textContent=incoming.length;$('sentCount').textContent=sent.length;$('friendsCount').textContent=friends.length;await loadFriendRequestTab(rows)}catch(e){showFriendError(e)}}
async function loadFriendRequestTab(prefetched=null){const box=$('incomingRequests');if(!box||!currentUser)return;box.innerHTML='<div class="empty">Loading…</div>';let rows=prefetched;if(!rows){const {data,error}=await db.from('friend_requests').select('id,sender_id,receiver_id,status,created_at').or(`sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`).order('created_at',{ascending:false}).limit(200);if(error)throw error;rows=data||[];const incoming=rows.filter(r=>r.receiver_id===currentUser.id&&r.status==='pending');const sent=rows.filter(r=>r.sender_id===currentUser.id&&r.status==='pending');const friends=rows.filter(r=>r.status==='accepted');if($('incomingCount'))$('incomingCount').textContent=incoming.length;if($('sentCount'))$('sentCount').textContent=sent.length;if($('friendsCount'))$('friendsCount').textContent=friends.length}
 let chosen=[];if(friendRequestTab==='incoming')chosen=rows.filter(r=>r.receiver_id===currentUser.id&&r.status==='pending');else if(friendRequestTab==='sent')chosen=rows.filter(r=>r.sender_id===currentUser.id&&r.status==='pending');else chosen=rows.filter(r=>r.status==='accepted');
 if(!chosen.length){box.innerHTML=`<div class="empty"><div class="symbol">${friendRequestTab==='friends'?'♧':'＋'}</div><strong>${friendRequestTab==='incoming'?'No pending friend requests':friendRequestTab==='sent'?'No sent requests':'No friends yet'}</strong><p>${friendRequestTab==='incoming'?'When someone adds you, their request will appear here.':friendRequestTab==='sent'?'Requests you send will be listed here.':'Accept a request to build your CircleUp friends list.'}</p></div>`;return}
 const ids=[...new Set(chosen.map(r=>r.sender_id===currentUser.id?r.receiver_id:r.sender_id))];const {data:profiles,error:profileError}=await db.from('profiles').select('id,username,display_name,avatar_url,bio').in('id',ids);if(profileError)throw profileError;const byId=new Map((profiles||[]).map(p=>[p.id,p]));box.innerHTML=chosen.map(r=>{const otherId=r.sender_id===currentUser.id?r.receiver_id:r.sender_id;const person=byId.get(otherId)||{id:otherId,display_name:'CircleUp member',username:'member'};const action=friendRequestTab==='incoming'?`<button onclick="respondFriendRequest('${r.id}','accepted')">Accept</button><button class="secondary small" onclick="respondFriendRequest('${r.id}','declined')">Decline</button>`:friendRequestTab==='sent'?`<button class="secondary small" onclick="cancelFriendRequest('${r.id}')">Cancel request</button>`:`<button class="secondary small" onclick="newConversationWith('${escapeHTML(person.username)}')">Message</button>`;return `<div class="person-row">${avatarHTML(person)}<div class="person-info"><strong>${escapeHTML(person.display_name||'CircleUp member')}</strong><span>@${escapeHTML(person.username||'member')} · ${friendRequestTab==='incoming'?'Sent '+timeAgo(r.created_at):friendRequestTab==='sent'?'Sent '+timeAgo(r.created_at):'Friend'}</span></div><div style="display:flex;gap:6px;flex-wrap:wrap">${action}</div></div>`}).join('')}
async function loadIncomingRequests(){friendRequestTab='incoming';return refreshFriendRequestPanel()}
async function respondFriendRequest(id,status){if(!['accepted','declined'].includes(status))return;const {error}=await db.from('friend_requests').update({status,updated_at:new Date().toISOString()}).eq('id',id).eq('receiver_id',currentUser.id).eq('status','pending');if(error){alert('Could not update friend request: '+error.message);return}await refreshFriendRequestPanel();await renderDiscover()}
async function cancelFriendRequest(id){if(!confirm('Cancel this pending friend request?'))return;const {error}=await db.from('friend_requests').delete().eq('id',id).eq('sender_id',currentUser.id).eq('status','pending');if(error){alert('Could not cancel request: '+error.message);return}await refreshFriendRequestPanel();await renderDiscover()}
async function toggleFollow(targetId,isFollowing){
 if(!currentUser?.id){alert('Please log in to follow people.');return}
 if(!targetId||targetId===currentUser.id){alert('You cannot follow your own account.');return}
 const searchTerm=$('peopleSearch')?.value||'';
 const buttons=[...document.querySelectorAll('button[onclick^="toggleFollow("]')];
 buttons.forEach(b=>{if(b.getAttribute('onclick')?.includes(targetId)) {b.disabled=true;b.textContent=isFollowing?'Unfollowing…':'Following…'}});
 try{
  let result;
  if(isFollowing){
   result=await db.from('follows').delete().eq('follower_id',currentUser.id).eq('following_id',targetId);
  }else{
   result=await db.from('follows').insert({follower_id:currentUser.id,following_id:targetId});
  }
  if(result.error)throw result.error;
  if(currentView==='publicProfile'&&publicProfileId===targetId){await renderPublicProfile();return}
  if(currentView==='explore'){await refreshExplore();return}
  await renderDiscover();
  const search=$('peopleSearch');
  if(search&&searchTerm){search.value=searchTerm;search.dispatchEvent(new Event('input'));}
 }catch(err){
  alert('Could not '+(isFollowing?'unfollow':'follow')+' this person: '+(err?.message||'Unknown database error')+'\n\nIf this mentions row-level security, the follows table needs an INSERT/DELETE policy for your account.');
  const search=$('peopleSearch');if(search){search.value=searchTerm;}
  try{if(currentView==='publicProfile'&&publicProfileId===targetId){await renderPublicProfile();return}await renderDiscover();if(searchTerm&&$('peopleSearch')){$('peopleSearch').value=searchTerm;$('peopleSearch').dispatchEvent(new Event('input'));}}catch(refreshError){console.error(refreshError)}
 }
}
async function sendFriendRequest(id){if(id===currentUser.id)return;const {data:existing,error:checkError}=await db.from('friend_requests').select('id,status,sender_id,receiver_id').or(`and(sender_id.eq.${currentUser.id},receiver_id.eq.${id}),and(sender_id.eq.${id},receiver_id.eq.${currentUser.id})`).maybeSingle();if(checkError){alert('Could not check existing request: '+checkError.message);return}if(existing?.status==='accepted'){alert('You are already friends with this person.');return}if(existing?.status==='pending'){alert(existing.sender_id===currentUser.id?'You already sent a request to this person.':'This person has already sent you a request. Open Incoming to respond.');return}if(existing?.status==='declined'&&existing.sender_id===currentUser.id){alert('Your previous request was declined.');return}const {error}=await db.from('friend_requests').insert({sender_id:currentUser.id,receiver_id:id,status:'pending'});if(error){alert(error.code==='23505'?'A request between these accounts already exists. Refresh the friend list.':error.message);return}alert('Friend request sent.');await renderDiscover()}
async function newConversationWith(username){const clean=String(username||'').trim().replace(/^@/,'');const {data:person,error}=await db.from('profiles').select('id,username,display_name').ilike('username',clean).maybeSingle();if(error||!person){alert(error?.message||'Could not find that username. Check the spelling and try again.');return}await startDirectConversation(person)}
async function refreshNotificationCount(){if(!currentUser)return;const {count,error}=await db.from('notifications').select('id',{count:'exact',head:true}).eq('user_id',currentUser.id).eq('is_read',false);if(error)return;const badge=$('notificationCount');if(!badge)return;badge.textContent=String(count||0);badge.classList.toggle('hidden',!count)}
function notificationKindMeta(kind){
 const map={message:['Message','✉'],comment:['Comment','▤'],like:['Like','♥'],friend_request:['Friend request','＋'],friend_accepted:['Friend accepted','✓'],follow:['New follower','◎'],story_reaction:['Story reaction','♡'],story_reply:['Story reply','↩']};
 return map[kind]||['Activity','•'];
}
async function renderNotifications(){
 const root=$('viewContent');
 root.innerHTML='<section class="panel empty">Loading notifications…</section>';
 const {data,error}=await db.from('notifications').select('id,kind,message,is_read,created_at,actor_id,post_id,story_id,profiles!notifications_actor_id_fkey(display_name,username,avatar_url)').eq('user_id',currentUser.id).order('created_at',{ascending:false}).limit(100);
 if(error)throw error;
 const rows=data||[],unreadCount=rows.filter(n=>!n.is_read).length,readCount=rows.length-unreadCount;
 const grouped=[],used=new Set();
 for(const n of rows){
  if(used.has(n.id))continue;
  if(n.kind==='story_reaction'&&n.story_id){
   const same=rows.filter(x=>x.kind==='story_reaction'&&x.story_id===n.story_id&&Math.abs(new Date(x.created_at)-new Date(n.created_at))<24*60*60*1000);
   same.forEach(x=>used.add(x.id));
   const first=n.profiles?.display_name||'A member';
   grouped.push({...n,groupText:same.length>1?`${first} and ${same.length-1} others reacted to your Story`:n.message,groupIds:same.map(x=>x.id),groupUnread:same.some(x=>!x.is_read)});
  }else{used.add(n.id);grouped.push(n)}
 }
 const toolbar=`<section class="panel"><div class="notification-toolbar"><div><h2 style="margin:0 0 4px">Your notifications</h2><div class="notification-summary">${unreadCount} unread · ${readCount} read · Showing the latest ${rows.length}</div></div><div class="notification-toolbar-actions">${unreadCount?'<button class="secondary small" onclick="markAllNotificationsRead()">Mark all read</button>':''}${readCount?'<button class="secondary small" onclick="clearReadNotifications()">Clear read</button>':''}</div></div></section>`;
 if(!grouped.length){root.innerHTML=toolbar+'<section class="panel empty"><div class="symbol">♧</div><strong>All caught up.</strong><p>You do not have any notifications right now.</p></section>';return}
 root.innerHTML=toolbar+grouped.map(n=>{
  const ids=n.groupIds?.join(',')||n.id;
  const isUnread=n.groupUnread??!n.is_read;
  const [kindLabel,kindIcon]=notificationKindMeta(n.kind);
  const actor=n.profiles?.display_name|| (n.profiles?.username?'@'+n.profiles.username:'CircleUp');
  const avatar=avatarHTML(n.profiles);
  const canOpen=!!(n.story_id||n.post_id);
  return `<article class="notification-row ${isUnread?'is-unread':''}"><div class="notification-avatar-wrap">${avatar}<span class="notification-type-icon" aria-hidden="true">${kindIcon}</span></div><div class="notification-main"><div class="notification-topline"><span class="notification-kind">${kindLabel}</span>${isUnread?'<span class="notification-unread-dot" title="Unread"></span><strong class="tiny">NEW</strong>':''}</div><div class="notification-message">${escapeHTML(n.groupText||n.message||`${actor} sent you an update.`)}</div><div class="notification-time">${escapeHTML(new Date(n.created_at).toLocaleString())}</div><div class="notification-actions">${canOpen?`<button class="small" onclick="openNotification('${n.story_id||''}','${n.post_id||''}','${ids}')">View</button>`:''}${isUnread?`<button class="secondary small" onclick="markRead('${ids}')">Mark read</button>`:''}<button class="secondary small" onclick="dismissNotification('${ids}')">Dismiss</button></div></div></article>`;
 }).join('');
}
async function openNotification(storyId,postId,notificationIds){const ids=String(notificationIds||'').split(',').filter(Boolean);if(ids.length){const {error}=await db.from('notifications').update({is_read:true}).eq('user_id',currentUser.id).in('id',ids);if(error){alert('Could not mark notification read: '+error.message);return}}await refreshNotificationCount();if(storyId){await viewStory(storyId);return}if(postId){await showView('home');setTimeout(()=>{const el=document.getElementById('post-'+postId);if(el){el.scrollIntoView({behavior:'smooth',block:'center'});el.style.outline='2px solid var(--accent,#19b6b0)';setTimeout(()=>el.style.outline='',1800)}},350);return}await renderNotifications()}
async function markRead(id){const ids=String(id||'').split(',').filter(Boolean);const {error}=await db.from('notifications').update({is_read:true}).eq('user_id',currentUser.id).in('id',ids);if(error)alert(error.message);else{await renderNotifications();await refreshNotificationCount()}}
async function markAllNotificationsRead(){const {error}=await db.from('notifications').update({is_read:true}).eq('user_id',currentUser.id).eq('is_read',false);if(error){alert('Could not mark notifications as read: '+error.message);return}await renderNotifications();await refreshNotificationCount()}
async function dismissNotification(id){const ids=String(id||'').split(',').filter(Boolean);if(!ids.length)return;const {error}=await db.from('notifications').delete().eq('user_id',currentUser.id).in('id',ids);if(error){alert('Could not dismiss notification: '+error.message);return}await renderNotifications();await refreshNotificationCount()}
async function clearReadNotifications(){if(!confirm('Clear all read notifications? Unread notifications will stay.'))return;const {error}=await db.from('notifications').delete().eq('user_id',currentUser.id).eq('is_read',true);if(error){alert('Could not clear read notifications: '+error.message);return}await renderNotifications();await refreshNotificationCount()}
async function renderMessages(){
 const root=$('viewContent');
 root.innerHTML=`<section class="panel"><div class="compose-foot"><div><h2 style="margin:0">Your messages</h2><span class="muted tiny">Private conversations</span></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="secondary" onclick="newGroupConversation()">＋ Group</button><button class="secondary" onclick="startOfficialConversation()">Message CircleUp</button><button onclick="newConversation()">＋ New chat</button></div></div><p class="muted tiny" style="margin:12px 0 0">A blocked-word filter checks message text before sending. Blocked messages are not delivered and may be retained in a staff-only review queue. Authorized administrators may also review stored chat messages for safety and accountability. Do not send passwords or highly sensitive information.</p></section><section class="panel" id="messageRequestsPanel"><div class="compose-foot"><h3 style="margin:0">Message requests</h3><span class="muted tiny">Review new chats before accepting</span></div><div id="messageRequestsList" class="muted tiny">Loading requests…</div></section><section class="panel message-layout"><div class="conversation-list" id="conversationList">Loading…</div><div class="chat-window"><div id="chatTitle" class="muted">Choose a conversation</div><div id="typingIndicator" class="typing-indicator" aria-live="polite"></div><div id="chatMessages" class="chat-messages"><div class="empty">Your conversations will appear here.</div></div><form id="chatForm" class="chat-send"><input id="chatInput" maxlength="4000" placeholder="Write a message…" disabled><label class="secondary small chat-attach-label" for="chatAttachment">＋ Media</label><input id="chatAttachment" type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime" hidden><button id="chatSend" disabled>Send</button></form><p id="chatSendStatus" class="muted tiny" role="status" aria-live="polite"></p></div></section>`;
 await loadCircleUpMessageRequests();
 const {data:members,error}=await db.from('conversation_members').select('conversation_id,user_id').eq('user_id',currentUser.id);
 if(error)throw error;
 const ids=[...new Set((members||[]).map(m=>m.conversation_id))];
 if(!ids.length){$('conversationList').innerHTML='<span class="muted tiny">No chats yet.</span>';return;}
 const {data:convs,error:convError}=await db.from('conversations').select('id,title,is_group,created_by,created_at').in('id',ids).order('created_at',{ascending:false});
 if(convError)throw convError;
 const {data:allMembers,error:memberError}=await db.from('conversation_members').select('conversation_id,user_id').in('conversation_id',ids);
 if(memberError)throw memberError;
 const byConversation=new Map();
 for(const m of (allMembers||[])){if(!byConversation.has(m.conversation_id))byConversation.set(m.conversation_id,[]);byConversation.get(m.conversation_id).push(m.user_id);}
 // Hide broken one-person direct-chat records instead of opening a private thread with yourself.
 const valid=(convs||[]).filter(c=>c.is_group||(byConversation.get(c.id)||[]).length===2);
 const directByPerson=new Map(),groups=[];
 for(const c of valid){
  if(c.is_group){groups.push(c);continue;}
  const otherId=(byConversation.get(c.id)||[]).find(id=>id!==currentUser.id);
  if(!otherId)continue;
  if(!directByPerson.has(otherId))directByPerson.set(otherId,c);
 }
 myConversations=[...groups,...directByPerson.values()].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
 const otherIds=[...new Set(myConversations.filter(c=>!c.is_group).map(c=>(byConversation.get(c.id)||[]).find(id=>id!==currentUser.id)).filter(Boolean))];
 let otherProfiles=[];
 if(otherIds.length){const {data:profiles,error:profilesError}=await db.from('profiles').select('id,username,display_name,avatar_url').in('id',otherIds);if(profilesError)throw profilesError;otherProfiles=profiles||[];}
 const profileById=new Map(otherProfiles.map(p=>[p.id,p]));
 conversationNames=new Map();
 for(const c of myConversations){if(c.is_group){conversationNames.set(c.id,c.title||'Group chat');}else{const otherId=(byConversation.get(c.id)||[]).find(id=>id!==currentUser.id),person=profileById.get(otherId);conversationNames.set(c.id,person?.display_name||(person?.username?'@'+person.username:'Direct message'));}}
 $('conversationList').innerHTML=myConversations.map(c=>{const otherId=!c.is_group?(byConversation.get(c.id)||[]).find(id=>id!==currentUser.id):null;const online=!!otherId&&onlineUserIds.has(otherId);return `<div class="conversation-item ${currentConversation===c.id?'active':''}" data-presence-user-id="${otherId||''}" style="display:flex;align-items:center;gap:5px" onclick="openConversation('${c.id}')"><div style="min-width:0;flex:1"><strong>${escapeHTML(conversationNames.get(c.id)||c.title||(c.is_group?'Group chat':'Direct message'))}</strong><div class="muted tiny">${c.is_group?'Group':'Private'} <span class="dm-presence">${online?'<span class="online-dot"></span> Online':''}</span></div></div><button class="danger small" style="padding:4px 7px;flex:0 0 auto" title="${c.is_group?'Leave group':'Delete chat from your list'}" onclick="event.stopPropagation();leaveConversation('${c.id}')">×</button></div>`;}).join('')||'<span class="muted tiny">No chats yet. Start a new chat to message someone.</span>';
 if(currentConversation&&!myConversations.some(c=>c.id===currentConversation))currentConversation=null;
 if(currentConversation)await openConversation(currentConversation);else if(myConversations.length)await openConversation(myConversations[0].id);
 const input=$('chatInput');if(input)input.oninput=()=>{if(typingChannel)typingChannel.send({type:'broadcast',event:'typing',payload:{user_id:currentUser.id,display_name:myProfile?.display_name||'Member',typing:!!input.value.trim()}})};
 $('chatForm').onsubmit=async e=>{
  e.preventDefault();const sendBtn=$('chatSend'),status=$('chatSendStatus');if(!sendBtn||sendBtn.disabled)return;
  const conversationId=currentConversation,body=$('chatInput').value.trim(),file=$('chatAttachment')?.files?.[0];
  if((!body&&!file)||!conversationId)return;
  if(warnForLinks(body)&&!confirm('This message contains a link that may be shortened or unusual. Only open links you trust. Send anyway?'))return;
  sendBtn.disabled=true;sendBtn.textContent='Sending…';if(status)status.textContent='';let mediaPath=null,messageSaved=false;
  try{
   let media_type=null;
   if(file){const allowed=['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime'];if(!allowed.includes(file.type))throw new Error('Choose a supported image or video.');if(file.size>50*1024*1024)throw new Error('Chat attachments must be 50 MB or smaller.');media_type=file.type.startsWith('video/')?'video':'image';const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov'})[file.type];mediaPath=`${conversationId}/${currentUser.id}/${crypto.randomUUID()}.${ext}`;const {error:uploadError}=await db.storage.from('circleup-chat-media').upload(mediaPath,file,{cacheControl:'3600',upsert:false,contentType:file.type});if(uploadError)throw uploadError;}
   const sent=await submitModeratedContent({action:'send-message',conversation_id:conversationId,body,media_path:mediaPath,media_type});messageSaved=true;
   if(currentConversation===conversationId){
    $('chatInput').value='';$('chatAttachment').value='';
    const confirmed={id:sent.id||('local-'+crypto.randomUUID()),conversation_id:conversationId,sender_id:currentUser.id,body,media_path:mediaPath,media_type,created_at:new Date().toISOString()};
    pendingChatMessages.set(confirmed.id,confirmed);
    const box=$('chatMessages');if(box){const empty=box.querySelector('.empty');if(empty)empty.remove();box.insertAdjacentHTML('beforeend',chatMessageBubbleHTML(confirmed,mediaPath?'<div class="muted tiny">Attachment is loading…</div>':''));box.scrollTop=box.scrollHeight;}
    if(status)status.textContent='Message sent.';
    try{await loadMessages();}catch(refreshError){if(status)status.textContent='Message sent. Your message is shown, but older chat history could not refresh.';console.warn('Message saved but chat refresh failed:',refreshError);}
   }
  }catch(err){if(mediaPath&&!messageSaved){try{await db.storage.from('circleup-chat-media').remove([mediaPath]);}catch(_){}}if(status)status.textContent=err.message||'Could not send message.';else alert(err.message||'Could not send message.');}
  finally{if(sendBtn.isConnected){sendBtn.disabled=!currentConversation;sendBtn.textContent='Send';}}
 };
}

async function startDirectConversation(person){
 if(person.id===currentUser.id){alert('You cannot start a chat with yourself.');return}
 if(person.username==='circleupo'){
  const initial=prompt('Write your first message to CircleUp Administration:');if(initial===null)return;
  const body=initial.trim();if(!body){alert('Write a message before starting the chat.');return}
  try{const result=await submitModeratedContent({action:'send-official-message',body});currentConversation=result.conversation_id;showView('messages')}
  catch(error){alert('Could not message CircleUp Administration: '+error.message)}
  return;
 }
 const {data:isBlocked,error:blockCheckError}=await db.rpc('circleup_is_blocked_with',{p_other_user:person.id});
 if(blockCheckError){alert('Could not check block settings: '+blockCheckError.message);return}
 if(isBlocked){alert('A chat cannot be started because one of these accounts has blocked the other.');return}
 const {data:existing,error:existingError}=await db.from('conversation_members').select('conversation_id').eq('user_id',currentUser.id);
 if(existingError){alert(existingError.message);return}
 const ids=[...new Set((existing||[]).map(x=>x.conversation_id))];
 if(ids.length){
  const {data:directs,error:directError}=await db.from('conversations').select('id,created_at').in('id',ids).eq('is_group',false).order('created_at',{ascending:false});
  if(directError){alert(directError.message);return}
  const directIds=(directs||[]).map(x=>x.id);
  if(directIds.length){
   const {data:allMembers,error:sharedError}=await db.from('conversation_members').select('conversation_id,user_id').in('conversation_id',directIds);
   if(sharedError){alert(sharedError.message);return}
   const membersByConversation=new Map();for(const row of (allMembers||[])){if(!membersByConversation.has(row.conversation_id))membersByConversation.set(row.conversation_id,new Set());membersByConversation.get(row.conversation_id).add(row.user_id);}
   const match=(directs||[]).find(c=>{const ids=membersByConversation.get(c.id);return ids?.size===2&&ids.has(currentUser.id)&&ids.has(person.id)});
   if(match){currentConversation=match.id;showView('messages');return;}
  }
 }
 const initial=prompt('Write a short message request. The person must accept before a private chat opens:');
 if(initial===null)return;const message=initial.trim();if(!message){alert('Write a message before sending the request.');return}if(message.length>1000){alert('Message requests must be 1,000 characters or fewer.');return}
 try{await submitModeratedContent({action:'send-message-request',receiver_id:person.id,body:message});}catch(e){alert('Could not send message request: '+(e.message||e));return}
 alert('Message request sent. They must accept before a conversation opens.');showView('messages');
}
async function loadCircleUpMessageRequests(){
 const host=$('messageRequestsList');if(!host)return;
 const {data:incoming,error}=await db.from('circleup_message_requests').select('id,sender_id,message,created_at').eq('receiver_id',currentUser.id).eq('status','pending').order('created_at',{ascending:false}).limit(30);
 if(error){host.textContent='Could not load requests: '+error.message;return}
 const {data:outgoing,error:outError}=await db.from('circleup_message_requests').select('id,receiver_id,status,created_at').eq('sender_id',currentUser.id).eq('status','pending').order('created_at',{ascending:false}).limit(30);
 if(outError){host.textContent='Could not load sent requests: '+outError.message;return}
 const ids=[...(incoming||[]).map(x=>x.sender_id),...(outgoing||[]).map(x=>x.receiver_id)];let peopleById=new Map();
 if(ids.length){const {data:ps,error:pe}=await db.from('profiles').select('id,display_name,username').in('id',[...new Set(ids)]);if(pe){host.textContent='Could not load request names.';return}peopleById=new Map((ps||[]).map(x=>[x.id,x]));}
 const inc=(incoming||[]).map(r=>{const who=peopleById.get(r.sender_id)||{};return `<div class="person-row"><div class="person-info"><strong>${escapeHTML(who.display_name||'CircleUp member')} <span class="muted tiny">@${escapeHTML(who.username||'member')}</span></strong><span>${escapeHTML(r.message)}</span><span class="muted tiny">${timeAgo(r.created_at)}</span></div><button class="small" onclick="acceptCircleUpMessageRequest('${r.id}')">Accept</button><button class="secondary small" onclick="declineCircleUpMessageRequest('${r.id}')">Decline</button></div>`}).join('');
 const out=(outgoing||[]).map(r=>{const who=peopleById.get(r.receiver_id)||{};return `<div class="muted tiny">Request sent to ${escapeHTML(who.display_name||'member')} · awaiting response</div>`}).join('');
 host.innerHTML=(inc||out)?`${inc}${out}`:'No pending message requests.';
}
async function acceptCircleUpMessageRequest(id){
 const {data:req,error}=await db.from('circleup_message_requests').select('id,sender_id,receiver_id,message,status').eq('id',id).eq('receiver_id',currentUser.id).eq('status','pending').maybeSingle();
 if(error||!req){alert(error?.message||'This request is no longer available.');return}
 const {data:conv,error:ce}=await db.from('conversations').insert({created_by:currentUser.id,is_group:false,title:'Message request'}).select('id').single();if(ce){alert('Could not create conversation: '+ce.message);return}
 const {error:me}=await db.from('conversation_members').insert([{conversation_id:conv.id,user_id:currentUser.id},{conversation_id:conv.id,user_id:req.sender_id}]);if(me){await db.from('conversations').delete().eq('id',conv.id);alert('Could not open conversation: '+me.message);return}
 const {error:up}=await db.from('circleup_message_requests').update({status:'accepted',conversation_id:conv.id,updated_at:new Date().toISOString()}).eq('id',id).eq('receiver_id',currentUser.id).eq('status','pending');if(up){alert('Conversation opened, but request status could not be updated: '+up.message);return}
 currentConversation=conv.id;try{await submitModeratedContent({action:'send-message',conversation_id:conv.id,body:req.message})}catch(e){alert('Request accepted, but the first message could not be copied into the chat: '+e.message)}showView('messages');
}
async function declineCircleUpMessageRequest(id){const {error}=await db.from('circleup_message_requests').update({status:'declined',updated_at:new Date().toISOString()}).eq('id',id).eq('receiver_id',currentUser.id).eq('status','pending');if(error){alert('Could not decline request: '+error.message);return}await loadCircleUpMessageRequests()}

async function openPeoplePicker({title='Choose people',multiple=false,excludeIds=[],blockedOnly=false,confirmLabel='Continue'}={}){
 return new Promise(async resolve=>{
  let profiles=[],blockedIds=new Set();
  try{
   let offset=0;while(true){const {data,error}=await db.from('profiles').select('id,username,display_name,avatar_url').neq('id',currentUser.id).order('display_name',{ascending:true}).range(offset,offset+499);if(error)throw error;const page=data||[];profiles.push(...page);if(page.length<500)break;offset+=500;}
   const {data:blocked,error:blockedError}=await db.from('blocked_users').select('blocked_id').eq('blocker_id',currentUser.id);
   if(blockedError)throw blockedError;blockedIds=new Set((blocked||[]).map(x=>x.blocked_id));
  }catch(err){alert('Could not load the member list: '+(err.message||err));resolve(null);return}
  const excluded=new Set(excludeIds);
  profiles=profiles.filter(p=>!excluded.has(p.id)&&!blockedIds.has(p.id));
  const backdrop=document.createElement('div');backdrop.className='people-picker-backdrop';
  const modal=document.createElement('section');modal.className='people-picker';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');
  modal.innerHTML=`<div class="compose-foot"><h2 style="margin:0">${escapeHTML(title)}</h2><button type="button" class="secondary small" data-close aria-label="Close">✕</button></div><p class="muted tiny">Choose from CircleUp members. Search by display name or username.</p><input id="peoplePickerSearch" type="search" placeholder="Search members…" autocomplete="off"><div class="muted tiny" id="peoplePickerCount"></div><div class="people-picker-list" id="peoplePickerList"></div><div class="people-picker-actions"><button type="button" class="secondary" data-cancel>Cancel</button><button type="button" id="peoplePickerConfirm">${escapeHTML(confirmLabel)}</button></div>`;
  backdrop.appendChild(modal);document.body.appendChild(backdrop);
  const selected=new Set();const list=modal.querySelector('#peoplePickerList'),search=modal.querySelector('#peoplePickerSearch'),count=modal.querySelector('#peoplePickerCount'),confirm=modal.querySelector('#peoplePickerConfirm');
  const finish=value=>{backdrop.remove();resolve(value)};
  const render=()=>{const term=search.value.trim().toLowerCase();const rows=profiles.filter(p=>!term||[p.display_name,p.username].some(v=>String(v||'').toLowerCase().includes(term)));count.textContent=`${rows.length} member${rows.length===1?'':'s'} available · ${selected.size} selected`;list.innerHTML=rows.length?rows.map(p=>`<label class="people-picker-person"><input type="${multiple?'checkbox':'radio'}" name="circleupPeoplePicker" value="${p.id}" ${selected.has(p.id)?'checked':''}><span>${p.avatar_url?`<img src="${escapeHTML(p.avatar_url)}" alt="">`:`<span class="avatar">${escapeHTML(initials(p.display_name||p.username||'Member'))}</span>`}</span><span class="picker-meta"><strong>${escapeHTML(p.display_name||'CircleUp member')}</strong><span class="muted tiny" style="display:block">@${escapeHTML(p.username||'member')}</span></span></label>`).join(''):'<div class="empty">No members found.</div>';list.querySelectorAll('input').forEach(input=>input.addEventListener('change',()=>{if(!multiple)selected.clear();if(input.checked)selected.add(input.value);else selected.delete(input.value);render()}));};
  search.addEventListener('input',render);modal.querySelector('[data-close]').onclick=()=>finish(null);modal.querySelector('[data-cancel]').onclick=()=>finish(null);backdrop.addEventListener('click',e=>{if(e.target===backdrop)finish(null)});confirm.onclick=()=>{const chosen=profiles.filter(p=>selected.has(p.id));if(!chosen.length){alert('Choose at least one person.');return}finish(chosen)};
  render();search.focus();
 });
}
async function startOfficialConversation(){
 const initial=prompt('Write your first message to CircleUp Administration:');if(initial===null)return;
 const body=initial.trim();if(!body){alert('Write a message before starting the chat.');return}
 try{const result=await submitModeratedContent({action:'send-official-message',body});currentConversation=result.conversation_id;showView('messages')}
 catch(error){alert('Could not message CircleUp Administration: '+error.message)}
}
async function newConversation(){const chosen=await openPeoplePicker({title:'Start a chat',multiple:false,confirmLabel:'Start chat'});if(!chosen?.length)return;await startDirectConversation(chosen[0]);}
async function newGroupConversation(){
 const invited=await openPeoplePicker({title:'Choose group members',multiple:true,confirmLabel:'Add to group'});
 if(!invited?.length)return;
 if(invited.length>15){alert('Groups can include up to 15 other people.');return}
 const title=prompt('Group name (optional):','CircleUp group');
 if(title===null)return;
 const {data:conv,error:convError}=await db.from('conversations').insert({created_by:currentUser.id,is_group:true,title:title.trim().slice(0,80)||'Group chat'}).select().single();
 if(convError){alert('Could not create group: '+convError.message);return}
 const rows=[{conversation_id:conv.id,user_id:currentUser.id},...invited.map(p=>({conversation_id:conv.id,user_id:p.id}))];
 const {error:memberError}=await db.from('conversation_members').insert(rows);
 if(memberError){alert('The group was created, but its members could not be added: '+memberError.message);return}
 currentConversation=conv.id;
 await renderMessages();
}
async function manageGroupAdmins(){const id=currentConversation,conv=myConversations.find(c=>c.id===id);if(!conv?.is_group||conv.created_by!==currentUser.id){alert('Only the group creator can manage group admins.');return}const {data:members,error}=await db.from('conversation_members').select('user_id').eq('conversation_id',id);if(error){alert(error.message);return}const ids=(members||[]).map(m=>m.user_id).filter(x=>x!==conv.created_by);if(!ids.length){alert('Add another member before appointing a group admin.');return}const {data:profiles,error:pe}=await db.from('profiles').select('id,username,display_name').in('id',ids);if(pe){alert(pe.message);return}const {data:admins,error:ae}=await db.from('circleup_group_admins').select('user_id').eq('conversation_id',id);if(ae){alert(ae.message);return}const adminIds=new Set((admins||[]).map(a=>a.user_id));const rows=profiles||[];const choices=rows.map((p,i)=>`${i+1}. ${p.display_name||'Member'} (@${p.username||'member'})${adminIds.has(p.id)?' [GROUP ADMIN]':''}`).join('\n');const answer=prompt('Enter a member number to toggle group-admin access:\n'+choices);if(answer===null)return;const p=rows[Number(answer)-1];if(!p){alert('Invalid member number.');return}if(adminIds.has(p.id)){const {error}=await db.from('circleup_group_admins').delete().eq('conversation_id',id).eq('user_id',p.id);if(error){alert(error.message);return}alert('Group-admin access removed.')}else{const {error}=await db.from('circleup_group_admins').insert({conversation_id:id,user_id:p.id,appointed_by:currentUser.id});if(error){alert(error.message);return}alert('Group admin appointed.')}await openConversation(id)}
async function addPeopleToGroup(){
 const id=currentConversation;
 const conv=myConversations.find(c=>c.id===id);
 if(!conv||!conv.is_group){alert('Open a group chat first.');return}
 const {data:adminAccess,error:adminAccessError}=await db.from('circleup_group_admins').select('user_id').eq('conversation_id',id).eq('user_id',currentUser.id).maybeSingle();if(adminAccessError){alert(adminAccessError.message);return}if(conv.created_by!==currentUser.id&&!adminAccess){alert('Only the group creator or a group admin can add people.');return}
 const {data:existing,error:existingError}=await db.from('conversation_members').select('user_id').eq('conversation_id',id);
 if(existingError){alert(existingError.message);return}
 const existingIds=new Set((existing||[]).map(m=>m.user_id));
 const profiles=await openPeoplePicker({title:'Add people to group',multiple:true,excludeIds:[...existingIds],confirmLabel:'Add selected'});
 if(!profiles?.length)return;
 if(profiles.length>15){alert('Add up to 15 people at a time.');return}
 const additions=(profiles||[]).map(p=>({conversation_id:id,user_id:p.id}));
 if(!additions.length){alert('Those people are already in this group.');return}
 const {error:addError}=await db.from('conversation_members').insert(additions);
 if(addError){alert('Could not add people: '+addError.message);return}
 alert(`Added ${additions.length} ${additions.length===1?'person':'people'} to the group.`);
 await renderMessages();
}
async function leaveConversation(id){
 const conv=myConversations.find(c=>c.id===id);
 if(!conv)return;
 const label=conversationNames.get(id)||conv.title||(conv.is_group?'this group':'this chat');
 const action=conv.is_group?'leave this group':'remove this chat from your list';
 if(!confirm(`Are you sure you want to ${action}? Your copy of the conversation will disappear. Other members will keep their chat.`))return;
 const {error}=await db.from('conversation_members').delete().eq('conversation_id',id).eq('user_id',currentUser.id);
 if(error){alert('Could not remove chat: '+error.message);return}
 if(currentConversation===id){
  currentConversation=null;
  if(typingChannel){await db.removeChannel(typingChannel);typingChannel=null}
 }
 await renderMessages();
}
async function deleteChatMessage(id){
 if(!confirm('Delete this message for everyone in the conversation? This cannot be undone.'))return;
 const {data:message,error:lookupError}=await db.from('messages').select('id,media_path').eq('id',id).eq('sender_id',currentUser.id).maybeSingle();
 if(lookupError){alert('Could not load message: '+lookupError.message);return}if(!message){alert('You can only delete messages you sent.');return}
 const {data,error}=await db.from('messages').delete().eq('id',id).eq('sender_id',currentUser.id).select('id').maybeSingle();
 if(error){alert('Could not delete message: '+error.message);return}
 if(!data){alert('The message was not deleted. You can only delete messages you sent.');return}
 if(message.media_path){const {error:removeError}=await db.storage.from('circleup-chat-media').remove([message.media_path]);if(removeError)console.warn('Message removed; private attachment cleanup needs retry:',removeError.message)}
 await loadMessages();
}

async function viewGroupMembers(){
 const id=currentConversation,conv=myConversations.find(c=>c.id===id);
 if(!conv?.is_group){alert('Open a group chat first.');return}
 const {data:memberRows,error:memberError}=await db.from('conversation_members').select('user_id').eq('conversation_id',id);
 if(memberError){alert('Could not load group members: '+memberError.message);return}
 const memberIds=[...new Set((memberRows||[]).map(m=>m.user_id))];
 if(!memberIds.length){alert('No group members were found.');return}
 const [{data:profiles,error:profileError},{data:admins,error:adminError}]=await Promise.all([
  db.from('profiles').select('id,username,display_name,avatar_url').in('id',memberIds),
  db.from('circleup_group_admins').select('user_id').eq('conversation_id',id)
 ]);
 if(profileError){alert('Could not load member profiles: '+profileError.message);return}
 if(adminError){alert('Could not load group roles: '+adminError.message);return}
 const adminIds=new Set((admins||[]).map(a=>a.user_id));
 const byId=new Map((profiles||[]).map(p=>[p.id,p]));
 const ordered=memberIds.map(uid=>byId.get(uid)||{id:uid,display_name:'CircleUp member',username:'member'}).sort((a,b)=>{
  const rank=p=>p.id===conv.created_by?0:adminIds.has(p.id)?1:2;
  return rank(a)-rank(b)||String(a.display_name||a.username).localeCompare(String(b.display_name||b.username));
 });
 const backdrop=document.createElement('div');backdrop.className='people-picker-backdrop';
 const modal=document.createElement('section');modal.className='people-picker';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label','Group members');
 modal.innerHTML=`<div class="compose-foot"><div><h3 style="margin:0">${escapeHTML(conv.title||'Group chat')} · Members</h3><div class="muted tiny">${ordered.length} ${ordered.length===1?'person':'people'} in this group</div></div><button class="secondary small" type="button" data-close>Close</button></div><input type="search" class="group-member-search" placeholder="Find a member…" aria-label="Find a member"><div class="people-picker-list group-member-list"></div>`;
 backdrop.appendChild(modal);document.body.appendChild(backdrop);
 const list=modal.querySelector('.group-member-list'),search=modal.querySelector('.group-member-search');
 const render=()=>{const term=search.value.trim().toLowerCase();const rows=ordered.filter(p=>[p.display_name,p.username].some(v=>String(v||'').toLowerCase().includes(term)));list.innerHTML=rows.length?rows.map(p=>{const role=p.id===conv.created_by?'Group creator':adminIds.has(p.id)?'Group admin':'Member';return `<div class="people-picker-person" style="cursor:default"><span>${avatarHTML(p)}</span><span class="picker-meta"><strong>${escapeHTML(p.display_name||'CircleUp member')}</strong><span class="muted tiny" style="display:block">@${escapeHTML(p.username||'member')}</span></span><span class="admin-badge">${role}</span></div>`}).join(''):'<div class="empty">No matching members.</div>'};
 const close=()=>backdrop.remove();modal.querySelector('[data-close]').onclick=close;backdrop.addEventListener('click',e=>{if(e.target===backdrop)close()});search.addEventListener('input',render);render();search.focus();
}

async function openConversation(id){if(typingChannel){db.removeChannel(typingChannel);typingChannel=null}currentConversation=id;typingChannel=db.channel('circleup-chat-'+id,{config:{private:true,broadcast:{self:false}}});typingChannel.on('broadcast',{event:'typing'},({payload})=>{if(payload?.user_id!==currentUser.id&&$('typingIndicator')){$('typingIndicator').textContent=payload?.typing?(payload.display_name+' is typing…'):'';clearTimeout(typingTimeout);if(payload?.typing)typingTimeout=setTimeout(()=>{if($('typingIndicator'))$('typingIndicator').textContent=''},2500)}});
 typingChannel.on('broadcast',{event:'call-offer'},({payload})=>{if(payload?.from_user_id===currentUser.id||callStatus!=='idle')return;incomingCallOffer=payload;$('callOverlay').hidden=false;$('callHeading').textContent='Incoming video call';$('callStatus').textContent=(payload.from_name||'A CircleUp member')+' is calling…';$('remoteCallLabel').textContent=payload.from_name||'Other person';$('incomingCallActions').hidden=false;$('activeCallActions').hidden=true;activeCallPeerId=payload.from_user_id;activeCallPeerName=payload.from_name||'CircleUp member';callStatus='incoming'});
 typingChannel.on('broadcast',{event:'call-answer'},async({payload})=>{if(payload?.from_user_id!==currentUser.id&&callPeerConnection&&payload.answer){try{await callPeerConnection.setRemoteDescription(new RTCSessionDescription(payload.answer));for(const candidate of pendingIceCandidates.splice(0)){try{await callPeerConnection.addIceCandidate(new RTCIceCandidate(candidate))}catch(e){console.warn('Queued ICE candidate could not be added',e)}}setCallStatus('Connecting…')}catch(e){console.error(e);setCallStatus('Could not connect: '+e.message)}}});
 typingChannel.on('broadcast',{event:'call-ice'},async({payload})=>{if(payload?.from_user_id!==currentUser.id&&payload.candidate){if(!callPeerConnection||!callPeerConnection.remoteDescription){pendingIceCandidates.push(payload.candidate);return}try{await callPeerConnection.addIceCandidate(new RTCIceCandidate(payload.candidate))}catch(e){console.warn('ICE candidate could not be added',e)}}});
 typingChannel.on('broadcast',{event:'call-decline'},({payload})=>{if(payload?.from_user_id!==currentUser.id&&callStatus!=='idle'){setCallStatus('Call declined.');setTimeout(()=>endVideoCall(false),900)}});
 typingChannel.on('broadcast',{event:'call-end'},({payload})=>{if(payload?.from_user_id!==currentUser.id&&callStatus!=='idle'){setCallStatus('The other person ended the call.');setTimeout(()=>endVideoCall(false),900)}});
 typingChannel.subscribe();const conv=myConversations.find(c=>c.id===id);const isGroup=!!conv?.is_group;const conversationName=conversationNames.get(id)||conv?.title||(isGroup?'Group chat':'Conversation');let groupMemberCount=0;if(isGroup){const {count,error:countError}=await db.from('conversation_members').select('user_id',{count:'exact',head:true}).eq('conversation_id',id);if(countError)console.warn('Could not count group members:',countError.message);groupMemberCount=count||0;}$('chatTitle').innerHTML=`<div class="compose-foot"><div><strong>${escapeHTML(conversationName)}</strong><div class="muted tiny">${isGroup?'Group conversation · '+groupMemberCount+' members':'Private conversation'}</div></div><div class="call-actions">${isGroup?'<button class="secondary small" onclick="viewGroupMembers()">Members ('+groupMemberCount+')</button>':''}${isGroup&&conv?.created_by===currentUser.id?'<button class="secondary small" onclick="addPeopleToGroup()">Add people</button><button class="secondary small" onclick="manageGroupAdmins()">Group admins</button>':''}${!isGroup?'<button class="secondary small" onclick="startVideoCall()">Video call</button>':''}</div></div>`;$('chatInput').disabled=false;$('chatSend').disabled=false;document.querySelectorAll('.conversation-item').forEach(el=>el.classList.remove('active'));await loadMessages();document.querySelectorAll('.conversation-item').forEach(el=>{if(el.getAttribute('onclick')?.includes(id))el.classList.add('active')})}

function setCallStatus(message){const el=$('callStatus');if(el)el.textContent=message}
function showCallOverlay(title,status,incoming=false){$('callOverlay').hidden=false;$('callHeading').textContent=title;setCallStatus(status);$('incomingCallActions').hidden=!incoming;$('activeCallActions').hidden=incoming}
async function startVideoCall(){
 if(!currentConversation||!typingChannel){alert('Open a conversation first.');return}const conv=myConversations.find(c=>c.id===currentConversation);if(conv?.is_group){alert('Video calls currently support direct one-to-one chats only.');return}if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection){alert('This browser does not support video calling. Use a current Chrome browser on HTTPS.');return}if(callStatus!=='idle'){alert('A call is already active.');return}
 try{callStatus='outgoing';pendingIceCandidates=[];activeCallPeerId=null;activeCallPeerName=conversationNames.get(currentConversation)||conv?.title||'CircleUp member';showCallOverlay('Calling…','Requesting camera and microphone…');callLocalStream=await navigator.mediaDevices.getUserMedia({video:true,audio:true});$('localCallVideo').srcObject=callLocalStream;callRemoteStream=new MediaStream();$('remoteCallVideo').srcObject=callRemoteStream;callPeerConnection=createCallPeerConnection();const offer=await callPeerConnection.createOffer();await callPeerConnection.setLocalDescription(offer);await typingChannel.send({type:'broadcast',event:'call-offer',payload:{from_user_id:currentUser.id,from_name:myProfile?.display_name||myProfile?.username||'CircleUp member',offer:callPeerConnection.localDescription}});setCallStatus('Calling… waiting for the other person to answer.');$('incomingCallActions').hidden=true;$('activeCallActions').hidden=false;
 }catch(e){console.error(e);alert('Could not start video call: '+(e?.message||e)+'. Check camera/microphone permission and use HTTPS.');await endVideoCall(false)}
}
function createCallPeerConnection(){const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'}]});if(callLocalStream)callLocalStream.getTracks().forEach(track=>pc.addTrack(track,callLocalStream));pc.ontrack=e=>{const stream=e.streams?.[0];if(stream)$('remoteCallVideo').srcObject=stream;else if(callRemoteStream){callRemoteStream.addTrack(e.track);$('remoteCallVideo').srcObject=callRemoteStream}try{$('remoteCallVideo').play().catch(()=>{})}catch(_){}};pc.onicecandidate=e=>{if(e.candidate&&typingChannel)typingChannel.send({type:'broadcast',event:'call-ice',payload:{from_user_id:currentUser.id,candidate:e.candidate}})};pc.onconnectionstatechange=()=>{if(pc.connectionState==='connected'){callStatus='active';setCallStatus('Connected')}else if(['failed','disconnected'].includes(pc.connectionState)){setCallStatus('Connection '+pc.connectionState+'. If this keeps happening, a TURN relay may be needed.')}};return pc}
async function acceptVideoCall(){if(!incomingCallOffer||!typingChannel)return;if(!navigator.mediaDevices?.getUserMedia){alert('Camera and microphone access is not available in this browser.');return}try{$('incomingCallActions').hidden=true;$('activeCallActions').hidden=false;setCallStatus('Connecting… requesting camera and microphone.');callLocalStream=await navigator.mediaDevices.getUserMedia({video:true,audio:true});$('localCallVideo').srcObject=callLocalStream;callRemoteStream=new MediaStream();$('remoteCallVideo').srcObject=callRemoteStream;callPeerConnection=createCallPeerConnection();await callPeerConnection.setRemoteDescription(new RTCSessionDescription(incomingCallOffer.offer));for(const candidate of pendingIceCandidates.splice(0)){try{await callPeerConnection.addIceCandidate(new RTCIceCandidate(candidate))}catch(e){console.warn('Queued ICE candidate could not be added',e)}}const answer=await callPeerConnection.createAnswer();await callPeerConnection.setLocalDescription(answer);await typingChannel.send({type:'broadcast',event:'call-answer',payload:{from_user_id:currentUser.id,answer:callPeerConnection.localDescription}});callStatus='active';incomingCallOffer=null;setCallStatus('Connecting…')}catch(e){console.error(e);alert('Could not accept call: '+(e?.message||e));await endVideoCall(false)}}
async function declineVideoCall(){if(typingChannel)await typingChannel.send({type:'broadcast',event:'call-decline',payload:{from_user_id:currentUser.id}});incomingCallOffer=null;await endVideoCall(false)}
async function endVideoCall(notifyPeer=true){if(notifyPeer&&typingChannel&&callStatus!=='idle'){try{await typingChannel.send({type:'broadcast',event:'call-end',payload:{from_user_id:currentUser.id}})}catch(_){}}if(callPeerConnection){callPeerConnection.ontrack=null;callPeerConnection.onicecandidate=null;callPeerConnection.close();callPeerConnection=null}if(callLocalStream){callLocalStream.getTracks().forEach(t=>t.stop());callLocalStream=null}callRemoteStream=null;const local=$('localCallVideo'),remote=$('remoteCallVideo');if(local)local.srcObject=null;if(remote)remote.srcObject=null;incomingCallOffer=null;activeCallPeerId=null;pendingIceCandidates=[];callStatus='idle';if($('callOverlay'))$('callOverlay').hidden=true;if($('incomingCallActions'))$('incomingCallActions').hidden=true;if($('activeCallActions'))$('activeCallActions').hidden=false}
function toggleCallMic(){if(!callLocalStream)return;const track=callLocalStream.getAudioTracks()[0];if(!track)return;track.enabled=!track.enabled;$('toggleMicBtn').textContent=track.enabled?'Mute microphone':'Unmute microphone'}
function toggleCallCamera(){if(!callLocalStream)return;const track=callLocalStream.getVideoTracks()[0];if(!track)return;track.enabled=!track.enabled;$('toggleCameraBtn').textContent=track.enabled?'Turn camera off':'Turn camera on'}

let messageLoadSequence=0;
// Keep confirmed sends visible while the read query catches up or briefly fails.
const pendingChatMessages=new Map();
function chatMessageBubbleHTML(m,attachment=''){
 const mine=m.sender_id===currentUser.id;
 return `<div class="bubble ${mine?'mine':''}" data-message-id="${escapeHTML(m.id||'')}">${m.body?`<div>${escapeHTML(m.body)}</div>`:''}${attachment}<div class="tiny" style="opacity:.7;margin-top:4px;display:flex;align-items:center;gap:8px;justify-content:space-between"><span>${timeAgo(m.created_at)}</span>${mine&&m.id&&!String(m.id).startsWith('local-')?`<button class="danger small" style="padding:3px 7px;font-size:10px" onclick="deleteChatMessage('${m.id}')">Delete</button>`:''}</div></div>`;
}
async function loadMessages(){
 if(!currentConversation)return;
 const conversationId=currentConversation,sequence=++messageLoadSequence;
 // Fetch the newest 100 first. An ascending query with limit(100) silently
 // hid every message after the first 100 in long conversations (including Woat).
 const {data,error}=await db.from('messages').select('id,sender_id,body,media_path,media_type,created_at').eq('conversation_id',conversationId).order('created_at',{ascending:false}).limit(100);
 if(error){
  if(sequence===messageLoadSequence&&currentConversation===conversationId){
   const pending=[...pendingChatMessages.values()].filter(m=>m.conversation_id===conversationId);
   if(pending.length){$('chatMessages').innerHTML=pending.map(m=>chatMessageBubbleHTML(m,m.media_path?'<div class="muted tiny">Attachment is loading…</div>':'')).join('');$('chatMessages').scrollTop=$('chatMessages').scrollHeight;}
   const status=$('chatSendStatus');if(status)status.textContent='Messages are saved, but the chat could not load its history. Try refreshing the conversation.';
  }
  throw error;
 }
 if(sequence!==messageLoadSequence||currentConversation!==conversationId)return;
 const rows=(data||[]).reverse(),loadedIds=new Set(rows.map(m=>m.id)); // Restore oldest-to-newest display order.
 for(const id of loadedIds)pendingChatMessages.delete(id);
 const pending=[...pendingChatMessages.values()].filter(m=>m.conversation_id===conversationId&&!loadedIds.has(m.id));
 const combined=[...rows,...pending].sort((a,b)=>new Date(a.created_at)-new Date(b.created_at)).slice(-100);
 const rendered=await Promise.all(combined.map(async m=>{
  let attachment='';
  if(m.media_path){const {data:signed,error:signedError}=await db.storage.from('circleup-chat-media').createSignedUrl(m.media_path,3600);if(!signedError&&signed?.signedUrl){attachment=m.media_type==='video'?`<video class="chat-media" controls playsinline preload="metadata" src="${escapeHTML(signed.signedUrl)}"></video>`:`<img class="chat-media" loading="lazy" alt="Shared image" src="${escapeHTML(signed.signedUrl)}">`;}else{attachment='<div class="muted tiny">Attachment unavailable or access expired.</div>';}}
  return chatMessageBubbleHTML(m,attachment);
 }));
 if(sequence!==messageLoadSequence||currentConversation!==conversationId)return;
 const box=$('chatMessages');if(!box)return;
 box.innerHTML=rendered.join('')||'<div class="empty">Say hello to start the conversation.</div>';
 box.scrollTop=box.scrollHeight;
}


function validateMusicLink(raw){
 let u;try{u=new URL(String(raw||'').trim())}catch{throw new Error('Enter a valid https:// music link.')}
 if(u.protocol!=='https:')throw new Error('Music links must use HTTPS.');
 const host=u.hostname.toLowerCase().replace(/^www\./,'');
 const allowed=['youtube.com','m.youtube.com','youtu.be','music.youtube.com','open.spotify.com','spotify.com','soundcloud.com','on.soundcloud.com','bandcamp.com'];
 if(!allowed.some(d=>host===d||host.endsWith('.'+d)))throw new Error('Use a YouTube, Spotify, SoundCloud, or Bandcamp link.');
 return u.href;
}
function musicEmbedHTML(track){
 try{
  const u=new URL(track.source_url);const host=u.hostname.toLowerCase().replace(/^www\./,'');let embed='';
  if(['youtube.com','m.youtube.com','music.youtube.com','youtu.be'].includes(host)){
   let id='';if(host==='youtu.be')id=u.pathname.split('/').filter(Boolean)[0]||'';else if(u.pathname==='/watch')id=u.searchParams.get('v')||'';else {const parts=u.pathname.split('/').filter(Boolean);if(['embed','shorts','live'].includes(parts[0]))id=parts[1]||''}
   if(/^[A-Za-z0-9_-]{6,20}$/.test(id))embed=`<iframe class="music-embed" src="https://www.youtube-nocookie.com/embed/${id}" title="YouTube music player" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="origin" allowfullscreen></iframe>`;
  } else if(host==='open.spotify.com'||host==='spotify.com'){
   const parts=u.pathname.split('/').filter(Boolean);if(parts[0]==='embed')parts.shift();if(['track','album','playlist','episode','show'].includes(parts[0])&&parts[1])embed=`<iframe class="music-embed" src="https://open.spotify.com/embed/${encodeURIComponent(parts[0])}/${encodeURIComponent(parts[1])}?utm_source=generator" title="Spotify music player" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  }
  return embed;
 }catch{return ''}
}
async function renderMusic(){
 const root=$('viewContent');
 root.innerHTML=`<section class="panel music-hero"><div class="music-kicker">CircleUp · Soundtrack</div><h2 style="margin:8px 0">Music for your circle</h2><p class="muted">Listen to uploaded audio, share links from supported music services, and discover what other members are playing.</p></section>
 <section class="panel"><div class="compose-foot"><div><h2 style="margin:0">Share music</h2><div class="muted tiny">Share a streaming link or upload an audio file you have the rights to share.</div></div></div>
 <div class="music-form-grid" style="margin-top:14px"><div class="music-field"><label for="musicSourceType">Music source</label><select id="musicSourceType"><option value="link">Streaming link</option><option value="upload">Upload audio file</option></select></div><div class="music-field"><label for="musicVisibility">Who can see it?</label><select id="musicVisibility"><option value="public">Everyone in CircleUp</option><option value="private">Only me</option></select></div>
 <div class="music-field"><label for="musicTitle">Track / playlist title</label><input id="musicTitle" maxlength="100" placeholder="Song or playlist name" required></div><div class="music-field"><label for="musicArtist">Artist (optional)</label><input id="musicArtist" maxlength="100" placeholder="Artist or creator"></div>
 <div class="music-field full" id="musicLinkField"><label for="musicUrl">YouTube / Spotify / SoundCloud / Bandcamp link</label><input id="musicUrl" type="url" inputmode="url" placeholder="https://…"></div>
 <div class="music-field full hidden" id="musicFileField"><label for="musicFile">Audio file (MP3, AAC, WAV, OGG, WebM, or FLAC · up to 20 MB)</label><input id="musicFile" type="file" accept="audio/mpeg,audio/mp4,audio/aac,audio/ogg,audio/wav,audio/webm,audio/x-wav,audio/flac"></div></div>
 <div class="compose-foot" style="margin-top:14px"><span class="muted tiny">Upload only audio you own or are allowed to share.</span><button id="musicShareBtn" type="button">Share music</button></div><div id="musicNotice"></div></section>
 <div class="compose-foot" style="padding:4px 2px"><div><h2 style="margin:0">Community music</h2><div class="muted tiny">Latest shares from CircleUp members</div></div><button class="secondary small" id="musicRefreshBtn">Refresh</button></div><div id="musicTracks" class="music-grid"><section class="panel empty">Loading music…</section></div>`;
 $('musicSourceType').onchange=()=>{const upload=$('musicSourceType').value==='upload';$('musicLinkField').classList.toggle('hidden',upload);$('musicFileField').classList.toggle('hidden',!upload)};
 $('musicRefreshBtn').onclick=()=>renderMusic();
 $('musicShareBtn').onclick=shareMusicTrack;
 const {data:tracks,error}=await db.from('music_tracks').select('id,user_id,title,artist,source_type,source_url,storage_path,visibility,created_at').order('created_at',{ascending:false}).limit(100);
 if(error)throw error;
 const rows=tracks||[];if(!rows.length){$('musicTracks').innerHTML='<section class="panel music-empty"><div class="symbol">♫</div><strong>No music shared yet</strong><p class="muted">Be the first to add a song or playlist to your circle.</p></section>';return}
 const ids=[...new Set(rows.map(t=>t.user_id))];const {data:profiles,error:profileError}=await db.from('profiles').select('id,username,display_name,avatar_url').in('id',ids);if(profileError)throw profileError;const byId=new Map((profiles||[]).map(p=>[p.id,p]));
 const playable=await Promise.all(rows.map(async t=>{let audioUrl='';if(t.source_type==='upload'&&t.storage_path){const {data,error}=await db.storage.from('circleup-music').createSignedUrl(t.storage_path,3600);if(!error)audioUrl=data?.signedUrl||''}return {...t,audioUrl,profile:byId.get(t.user_id)||{display_name:'CircleUp member',username:'member'}}}));
 $('musicTracks').innerHTML=playable.map(t=>{const own=t.user_id===currentUser.id;const embed=t.source_type==='link'?musicEmbedHTML(t):'';const player=t.source_type==='upload'?(t.audioUrl?`<audio controls preload="none" src="${escapeHTML(t.audioUrl)}">Your browser does not support audio playback.</audio>`:'<p class="muted tiny">Audio could not be loaded. Refresh to try again.</p>'):(embed||'');const external=t.source_type==='link'?`<a class="secondary small" href="${escapeHTML(t.source_url)}" target="_blank" rel="noopener noreferrer">Open source ↗</a>`:'';return `<article class="panel"><div class="music-track"><div class="music-art">♫</div><div style="min-width:0"><h3>${escapeHTML(t.title)}</h3><div class="muted">${escapeHTML(t.artist||'Unknown artist')} · shared by ${escapeHTML(t.profile.display_name||t.profile.username||'Member')}</div><div class="muted tiny" style="margin-top:4px">${timeAgo(t.created_at)} · ${t.visibility==='private'?'Only you':'Community'}</div>${player}<div class="music-actions">${external}<button class="secondary small" onclick="shareMusicItem('${t.id}')">Share ↗</button>${own?`<button class="secondary small" onclick="deleteMusicTrack('${t.id}')">Delete</button>`:''}</div></div></div></article>`}).join('');
}
async function shareMusicTrack(){
 const btn=$('musicShareBtn');if(btn.disabled)return;btn.disabled=true;btn.textContent='Sharing…';setNotice('musicNotice','');let uploadedPath=null;
 try{
  const sourceType=$('musicSourceType').value,title=$('musicTitle').value.trim(),artist=$('musicArtist').value.trim(),visibility=$('musicVisibility').value;
  if(!title)throw new Error('Add a track or playlist title.');if(title.length>100||artist.length>100)throw new Error('Title and artist must be 100 characters or fewer.');
  let source_url=null,storage_path=null;
  if(sourceType==='link'){source_url=validateMusicLink($('musicUrl').value)}else{
   const file=$('musicFile').files?.[0];if(!file)throw new Error('Choose an audio file first.');const allowed=['audio/mpeg','audio/mp4','audio/aac','audio/ogg','audio/wav','audio/webm','audio/x-wav','audio/flac'];if(!allowed.includes(file.type))throw new Error('Choose a supported audio file (MP3, AAC, WAV, OGG, WebM, or FLAC).');if(file.size>20*1024*1024)throw new Error('Audio files must be 20 MB or smaller.');
   const ext=({ 'audio/mpeg':'mp3','audio/mp4':'m4a','audio/aac':'aac','audio/ogg':'ogg','audio/wav':'wav','audio/x-wav':'wav','audio/webm':'webm','audio/flac':'flac'})[file.type]||'audio';storage_path=`${currentUser.id}/${crypto.randomUUID()}.${ext}`;const {error:uploadError}=await db.storage.from('circleup-music').upload(storage_path,file,{cacheControl:'3600',upsert:false,contentType:file.type});if(uploadError)throw uploadError;uploadedPath=storage_path;
  }
  const {error}=await db.from('music_tracks').insert({user_id:currentUser.id,title,artist,source_type:sourceType,source_url,storage_path,visibility});if(error)throw error;
  $('musicTitle').value='';$('musicArtist').value='';$('musicUrl').value='';$('musicFile').value='';setNotice('musicNotice','Music shared successfully.');await renderMusic();
 }catch(e){if(uploadedPath){try{await db.storage.from('circleup-music').remove([uploadedPath])}catch(_){}}setNotice('musicNotice',e.message||'Could not share music.',true)}finally{btn.disabled=false;btn.textContent='Share music'}
}
async function shareMusicItem(id){const {data:track,error}=await db.from('music_tracks').select('title,artist,source_type,source_url').eq('id',id).maybeSingle();if(error||!track){alert(error?.message||'Music share could not be found.');return}const shareUrl=track.source_type==='link'?track.source_url:location.href.split('#')[0]+'#music';const text=`${track.title}${track.artist?' — '+track.artist:''} on CircleUp Music`;try{if(navigator.share)await navigator.share({title:track.title,text,url:shareUrl});else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(`${text}\n${shareUrl}`);alert('Music share copied.')}else prompt('Copy music share:',`${text}\n${shareUrl}`)}catch(e){if(e?.name!=='AbortError')alert('Could not share this track.')}}
async function deleteMusicTrack(id){if(!confirm('Delete this music share?'))return;const {data:track,error}=await db.from('music_tracks').select('id,user_id,storage_path').eq('id',id).maybeSingle();if(error||!track){alert(error?.message||'Music share not found.');return}if(track.user_id!==currentUser.id){alert('You can only delete your own music shares.');return}if(track.storage_path){const {error:removeError}=await db.storage.from('circleup-music').remove([track.storage_path]);if(removeError){alert('Could not delete the audio file: '+removeError.message);return}}const {error:deleteError}=await db.from('music_tracks').delete().eq('id',id).eq('user_id',currentUser.id);if(deleteError){alert(deleteError.message);return}await renderMusic()}


// CircleUp Community Games. Uploaded HTML runs only in a sandboxed frame.
const CU_GAME_BUCKET='circleup-games';
function gameEscape(s){return escapeHTML(s)}
async function renderGames(){
 const root=$('viewContent');
 root.innerHTML='<section class="panel empty">Loading the Games Arcade…</section>';
 const {data:role}=await db.from('admin_roles').select('role').eq('user_id',currentUser.id).maybeSingle();
 const isAdmin=role?.role==='admin';
 const [{data:games,error},{data:controlRows,error:controlError}]=await Promise.all([
  db.from('circleup_games').select('id,title,description,storage_path,user_id,status,created_at,is_enabled').order('created_at',{ascending:false}).limit(100),
  db.from('circleup_game_controls').select('game_code,is_enabled')
 ]);
 if(error)throw new Error(error.message+' — run the CircleUp Games SQL setup shown below first.');
 if(controlError)throw new Error('Game controls database setup is missing: '+controlError.message);
 const gameEnabled=Object.fromEntries((controlRows||[]).map(x=>[x.game_code,x.is_enabled]));
 const enabled=(code)=>gameEnabled[code]!==false;
 const approved=(games||[]).filter(g=>g.status==='approved'&&g.is_enabled!==false);
 const mine=(games||[]).filter(g=>g.user_id===currentUser.id&&g.status!=='approved');
 const pending=isAdmin?(games||[]).filter(g=>g.status==='pending'):[];
 let adminProfiles=[];
 if(isAdmin){const {data,error:profileError}=await db.from('profiles').select('id,username,display_name').order('username').limit(250);if(profileError)throw profileError;adminProfiles=data||[]}
 const builtinControls=[['number_guess','Number Guess'],['quick_math','Quick Math'],['christmas_trivia_2026','Christmas Trivia'],['christmas_mystery_2026','Christmas Mystery'],['christmas_movie_guess_2026','Guess the Christmas Movie']];
 const resetTargets=`<option value="">Everyone (reset all attempts)</option>${adminProfiles.map(u=>`<option value="${u.id}">${gameEscape(u.display_name||u.username)} (@${gameEscape(u.username)})</option>`).join('')}`;
 root.innerHTML=`
 <section class="games-hero"><span class="game-pill">CIRCLEUP ARCADE</span><h2 style="margin:10px 0 6px">Play. Create. Share.</h2><p class="muted" style="margin:0">Play community-made games or submit your own self-contained HTML5 game. New submissions are reviewed before everyone can play them.</p></section>
 <section class="panel"><h3>Submit your own HTML5 game</h3><p class="muted tiny">Upload one self-contained <strong>.html</strong> file. Put the CSS, JavaScript, and any images/audio directly inside that file. Game uploads use the maximum file size allowed by your Supabase project and require admin approval.</p>
 <div class="game-form-grid"><div class="field"><label for="cuGameTitle">Game title</label><input id="cuGameTitle" maxlength="60" placeholder="My HTML5 game"></div><div class="field"><label for="cuGameFile">HTML file</label><input id="cuGameFile" type="file" accept=".html,text/html"></div></div>
 <div class="field"><label for="cuGameDescription">Description</label><textarea id="cuGameDescription" maxlength="240" rows="2" placeholder="What is your game about?"></textarea></div>
 <div style="display:flex;gap:8px;flex-wrap:wrap"><button id="cuGamePreviewBtn" class="secondary" type="button" onclick="previewCommunityGame()">Preview game</button><button id="cuGameSubmitBtn" type="button" onclick="submitCommunityGame()">Submit for approval</button></div><div id="cuGameNotice"></div><div id="cuGamePreview" class="game-frame-wrap hidden" style="margin-top:14px"></div>
 </section>
 ${mine.length?`<section class="panel"><h3>Your submissions</h3>${mine.map(g=>`<div class="game-review"><div><strong>${gameEscape(g.title)}</strong><div class="game-small">${gameEscape(g.description||'No description')} · ${g.status==='pending'?'Awaiting review':'Not approved'}</div></div><span class="game-pill">${gameEscape(g.status.toUpperCase())}</span></div>`).join('')}</section>`:''}
 ${isAdmin?`<section class="panel"><h3>Game review queue <span class="game-pill">${pending.length} pending</span></h3>${pending.length?pending.map(g=>`<div class="game-review"><div><strong>${gameEscape(g.title)}</strong><div class="game-small">${gameEscape(g.description||'No description')} · Submitted ${new Date(g.created_at).toLocaleDateString()}</div></div><div style="display:flex;gap:8px"><button onclick="reviewCommunityGame('${g.id}','approved')">Approve</button><button class="danger" onclick="reviewCommunityGame('${g.id}','rejected')">Reject</button></div></div>`).join(''):'<p class="muted">No games are waiting for review.</p>'}</section>
 <details class="panel cu-game-controls-dropdown"><summary><strong>Admin Game Controls</strong><span class="muted tiny">Manage game access and reset attempts</span></summary><div class="cu-game-controls-content"><p class="muted tiny">Turn games on or off for everyone. Reset saved one-attempt games for everyone or one selected member.</p>
 <div class="games-grid">${builtinControls.map(([code,label])=>`<article class="game-card"><strong>${gameEscape(label)}</strong><p class="game-small">${enabled(code)?'Visible to members':'Currently hidden from members'}</p><button class="${enabled(code)?'danger':'secondary'}" onclick="setCircleUpGameEnabled('${code}',${!enabled(code)})">Turn ${enabled(code)?'OFF':'ON'}</button>${['christmas_trivia_2026','christmas_mystery_2026','christmas_movie_guess_2026'].includes(code)?`<div class="field" style="margin-top:10px"><label>Reset attempts for</label><select id="resetTarget_${code}">${resetTargets}</select></div><button class="secondary" onclick="resetCircleUpGameAttempts('${code}')">Reset tries</button>`:''}</article>`).join('')}
 ${(games||[]).filter(g=>g.status==='approved').map(g=>`<article class="game-card"><strong>${gameEscape(g.title)}</strong><p class="game-small">Community game · ${g.is_enabled===false?'Off':'On'}</p><button class="${g.is_enabled===false?'secondary':'danger'}" onclick="setCircleUpGameEnabled('community:${g.id}',${g.is_enabled===false})">Turn ${g.is_enabled===false?'ON':'OFF'}</button></article>`).join('')}
 </div><div id="cuGameAdminNotice" class="game-small" aria-live="polite"></div></div></details>`:''}
 <section><h3>Community games</h3><div id="cuApprovedGames" class="games-grid">${approved.length?approved.map(g=>`<article class="game-card"><span class="game-pill">HTML5 GAME</span><h3>${gameEscape(g.title)}</h3><p>${gameEscape(g.description||'Community-made game')}</p><div class="game-actions"><button onclick="playCommunityGame('${g.id}')">Play game</button>${g.user_id===currentUser.id||isAdmin?`<button class="secondary" onclick="removeCommunityGame('${g.id}')">Remove</button>`:''}</div></article>`).join(''):'<div class="panel empty">No approved community games yet. Submit the first one!</div>'}</div></section>
 <section class="panel"><h3>Built-in games</h3><p class="muted tiny">These small games are built directly into CircleUp and need no uploads.</p><div class="games-grid">
 ${enabled('number_guess')?`<article class="game-card"><span class="game-pill">CLASSIC</span><h3>Number Guess</h3><p>Guess the secret number from 1 to 100.</p><div class="field"><input id="cuGuessInput" type="number" min="1" max="100" placeholder="Enter a number"></div><button onclick="guessCircleNumber()">Guess</button><div id="cuGuessResult" class="game-small"></div></article>`:''}
 ${enabled('quick_math')?`<article class="game-card"><span class="game-pill">PUZZLE</span><h3>Quick Math</h3><p>Solve a quick math question.</p><strong id="cuMathQuestion">Press New Question</strong><input id="cuMathAnswer" type="number" placeholder="Your answer"><button onclick="checkCircleMath()">Check answer</button><button class="secondary" onclick="newCircleMath()">New question</button><div id="cuMathResult" class="game-small"></div></article>`:''}
 ${enabled('christmas_trivia_2026')?`<article class="game-card"><span class="game-pill">SEASONAL · ONE ATTEMPT</span><h3>🎄 Christmas Trivia</h3><p>Test your Christmas knowledge with 10 questions. Your score is saved to your CircleUp account.</p><button onclick="openChristmasTrivia()">Play Christmas Trivia</button><div class="game-small">10 questions · one attempt per account</div></article>`:''}
 ${enabled('christmas_mystery_2026')?`<article class="game-card"><span class="game-pill">CHRISTMAS · DETECTIVE CASE</span><h3>🔎 Christmas Mystery</h3><p>Investigate the missing North Pole present list, crack five clues, and identify the culprit.</p><button onclick="openChristmasMystery()">Investigate the mystery</button><div class="game-small">One attempt · 150 Snowflakes when solved (admin verified)</div></article>`:''}
 ${enabled('christmas_movie_guess_2026')?`<article class="game-card"><span class="game-pill">CHRISTMAS · EMOJI GAME</span><h3>🎬 Guess the Christmas Movie</h3><p>Can you recognize 10 Christmas movies from simple emoji clues?</p><button onclick="openChristmasMovieGuess()">Play Guess the Movie</button><div class="game-small">10 easy rounds · up to 200 Snowflakes · one attempt</div></article>`:''}
 </div></section>`;
 window.cuGameSecret=Math.floor(Math.random()*100)+1;
 window.cuMathExpected=null;
 if(enabled('quick_math'))newCircleMath();
}
async function setCircleUpGameEnabled(code,enabled){
 const notice=$('cuGameAdminNotice');if(notice)notice.textContent='Saving game setting…';
 try{const {error}=await db.rpc('set_circleup_game_enabled',{p_game_code:code,p_enabled:enabled});if(error)throw error;if(notice)notice.textContent='Game setting saved.';await renderGames()}
 catch(e){if(notice)notice.textContent='Could not update game: '+(e.message||e);else alert(e.message||e)}
}
async function resetCircleUpGameAttempts(code){
 const target=$('resetTarget_'+code)?.value||null;
 const label=target?'this member’s':'everyone’s';
 const gameName=code==='christmas_trivia_2026'?'Christmas Trivia':code==='christmas_movie_guess_2026'?'Guess the Christmas Movie':'Christmas Mystery';
 if(!confirm(`Reset ${label} ${gameName} attempt? They will be able to play again.`))return;
 const notice=$('cuGameAdminNotice');if(notice)notice.textContent='Resetting attempts…';
 try{const {data,error}=await db.rpc('reset_circleup_game_attempts',{p_game_code:code,p_user_id:target});if(error)throw error;if(notice)notice.textContent=`Reset complete. ${Number(data)||0} attempt(s) cleared.`;await renderGames()}
 catch(e){if(notice)notice.textContent='Could not reset attempts: '+(e.message||e);else alert(e.message||e)}
}

function getCommunityGameFile(){const f=$('cuGameFile')?.files?.[0];if(!f)throw new Error('Choose an HTML file first.');if(!/\.html?$/i.test(f.name))throw new Error('Choose an HTML file (.html or .htm).');return f}
function sandboxGameHTML(source){
 // Restrictive CSP: inline game code is allowed, but remote scripts/network requests are blocked.
 const csp='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'">';
 const body=/<body[\s>]/i.test(source)?source.replace(/<head([^>]*)>/i,`<head$1>${csp}`):`<!doctype html><html><head>${csp}<meta charset="utf-8">
<style id="cu-winter-contact-layout-fix">
/* Keep the contacts column inside the same chat panel and scroll it independently. */
body[data-cu-chat-theme="winter"] .message-layout {
  display: grid !important;
  align-items: stretch !important;
  min-height: 0 !important;
  box-sizing: border-box !important;
  overflow: hidden !important;
}
body[data-cu-chat-theme="winter"] .conversation-list {
  box-sizing: border-box !important;
  align-self: stretch !important;
  height: 100% !important;
  min-height: 0 !important;
  max-height: 100% !important;
  overflow-x: hidden !important;
  overflow-y: auto !important;
  overscroll-behavior: contain;
  padding-bottom: 8px;
}
body[data-cu-chat-theme="winter"] .chat-window {
  box-sizing: border-box !important;
  align-self: stretch !important;
  height: 100% !important;
  min-height: 0 !important;
  max-height: 100% !important;
}
body[data-cu-chat-theme="winter"] .conversation-list::-webkit-scrollbar { width: 6px; }
body[data-cu-chat-theme="winter"] .conversation-list::-webkit-scrollbar-thumb {
  background: rgba(150,195,225,.35); border-radius: 8px;
}

/* CircleUp Owner Console — complete visual redesign */
.cu-owner-shell{--cu-ink:#eaf6f7;--cu-muted:#93aeb7;--cu-line:rgba(117,177,190,.17);--cu-panel:#10232c;--cu-panel2:#0c1c25;display:grid;grid-template-columns:264px minmax(0,1fr);gap:22px;align-items:start;margin:12px 0 34px;color:var(--cu-ink);min-width:0}
.cu-owner-shell *{box-sizing:border-box}
.cu-owner-sidebar{position:sticky;top:14px;min-width:0;min-height:calc(100vh - 32px);padding:18px 14px 14px;border:1px solid var(--cu-line);border-radius:22px;background:linear-gradient(165deg,#102a34 0%,#0a1922 70%);box-shadow:0 18px 50px rgba(0,0,0,.22);display:flex;flex-direction:column;gap:15px}
.cu-owner-brand{display:flex;align-items:center;gap:11px;padding:2px 7px 16px;border-bottom:1px solid var(--cu-line)}
.cu-owner-logo{width:39px;height:39px;border-radius:13px;display:grid;place-items:center;background:linear-gradient(135deg,#24c6bc,#2476a2);color:#06212a;font-size:15px;font-weight:1000;letter-spacing:-1px;box-shadow:0 7px 22px rgba(36,198,188,.22)}
.cu-owner-brand strong,.cu-owner-profile strong,.cu-owner-sidebar-foot strong{display:block;font-size:14px;letter-spacing:.2px}
.cu-owner-brand small,.cu-owner-profile small,.cu-owner-sidebar-foot small{display:block;margin-top:3px;color:var(--cu-muted);font-size:10px;letter-spacing:1.1px}
.cu-owner-profile{display:flex;align-items:center;gap:10px;padding:11px 9px;border:1px solid rgba(102,173,184,.14);border-radius:14px;background:rgba(255,255,255,.025)}
.cu-owner-avatar{width:31px;height:31px;flex:0 0 31px;display:grid;place-items:center;border-radius:10px;background:#194b55;color:#8ff4e7;font-weight:900}
.cu-owner-profile strong{font-size:12px}.cu-owner-profile small{font-size:10px;letter-spacing:0}
.cu-owner-status{margin-left:auto;width:8px;height:8px;border-radius:50%;background:#54d6a1;box-shadow:0 0 0 4px rgba(84,214,161,.12)}
.cu-owner-nav-label{padding:8px 9px 0;color:#6f929d;font-size:9px;font-weight:900;letter-spacing:1.8px}
.cu-owner-nav{display:grid;gap:6px}
.cu-owner-nav-button{width:100%;min-width:0;display:flex;align-items:center;gap:11px;padding:11px 10px;text-align:left;border:1px solid transparent;border-radius:13px;background:transparent;color:#a9c0c6;cursor:pointer;transition:background .16s ease,border-color .16s ease,color .16s ease,transform .16s ease}
.cu-owner-nav-button:hover{background:rgba(255,255,255,.045);color:#f2ffff;transform:translateX(2px)}
.cu-owner-nav-button.is-active{background:linear-gradient(100deg,rgba(35,180,174,.19),rgba(28,91,120,.15));border-color:rgba(63,210,198,.27);color:#eaffff;box-shadow:inset 3px 0 #36cfc1}
.cu-owner-nav-icon{width:31px;height:31px;flex:0 0 31px;display:grid;place-items:center;border-radius:10px;background:rgba(255,255,255,.045);font-size:16px;color:#7fded8}
.cu-owner-nav-button.is-active .cu-owner-nav-icon{background:rgba(47,196,185,.16);color:#9afff0}
.cu-owner-nav-copy{min-width:0;flex:1}.cu-owner-nav-copy strong{display:block;font-size:12px;font-weight:800}.cu-owner-nav-copy small{display:block;margin-top:3px;font-size:8px;letter-spacing:1px;color:#7899a2}
.cu-owner-nav-chevron{font-size:20px;color:#64858f}
.cu-owner-sidebar-foot{margin-top:auto;display:flex;align-items:center;gap:9px;padding:13px 9px 4px;border-top:1px solid var(--cu-line)}
.cu-owner-foot-mark{color:#55d4ad;font-size:10px}.cu-owner-sidebar-foot strong{font-size:10px}.cu-owner-sidebar-foot small{font-size:9px;letter-spacing:0}
.cu-owner-workspace{min-width:0}
.cu-owner-header{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:22px 24px;margin-bottom:17px;border:1px solid var(--cu-line);border-radius:21px;background:radial-gradient(ellipse at 0% 0%,rgba(31,151,157,.16),transparent 55%),linear-gradient(120deg,#102832,#0c1c26);box-shadow:0 16px 40px rgba(0,0,0,.15)}
.cu-owner-header-copy{min-width:0}.cu-owner-breadcrumb{color:#7ba4ad;font-size:9px;font-weight:900;letter-spacing:1.8px}.cu-owner-breadcrumb span{padding:0 6px;color:#42636d}
.cu-owner-header h1{margin:8px 0 4px;font-size:clamp(23px,3vw,31px);line-height:1.12;letter-spacing:-.8px;color:#efffff}
.cu-owner-header p{margin:0;color:#96b2ba;font-size:12px;line-height:1.5}
.cu-owner-header-actions{display:flex;align-items:center;gap:10px;flex:0 0 auto}
.cu-owner-secure-pill{display:inline-flex;align-items:center;gap:7px;padding:8px 10px;border:1px solid rgba(83,208,163,.2);border-radius:999px;background:rgba(50,166,127,.08);color:#9fe6c9;font-size:9px;font-weight:900;letter-spacing:.8px;white-space:nowrap}
.cu-owner-secure-pill i{width:6px;height:6px;border-radius:50%;background:#5de0a8;box-shadow:0 0 0 4px rgba(93,224,168,.1)}
.cu-owner-refresh{display:inline-flex;align-items:center;gap:7px;padding:10px 13px;border:1px solid rgba(75,190,194,.28);border-radius:11px;background:linear-gradient(135deg,#17646a,#174c68);color:#efffff;font-size:11px;font-weight:800;cursor:pointer;white-space:nowrap}
.cu-owner-refresh:hover{filter:brightness(1.13)}
.cu-owner-refresh span{font-size:16px;line-height:10px}
.cu-owner-content{min-width:0}.cu-owner-pane{min-width:0}.cu-owner-pane[hidden]{display:none!important}
.cu-owner-pane>.panel,.cu-owner-pane>details,.cu-owner-pane>.admin-stats,.cu-owner-pane>.admin-tools,.cu-owner-pane>.admin-section-head,.cu-owner-pane>div[id]{margin-top:13px!important;margin-bottom:13px!important}
.cu-owner-pane>.panel:first-child,.cu-owner-pane>.admin-stats:first-child,.cu-owner-pane>.admin-section-head:first-child{margin-top:0!important}
.cu-owner-pane>.panel{border:1px solid var(--cu-line);border-radius:17px;background:linear-gradient(145deg,rgba(17,39,49,.97),rgba(10,25,34,.98));box-shadow:0 12px 28px rgba(0,0,0,.13);padding:19px}
.cu-owner-pane .admin-section-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 2px 5px;border-bottom:1px solid var(--cu-line)}
.cu-owner-pane .admin-section-head h3{margin:0;color:#e9fbfc;font-size:15px;letter-spacing:-.2px}
.cu-owner-pane .admin-section-head span{color:#8baab3;font-size:10px}
.cu-owner-pane .admin-card{border:1px solid rgba(115,173,184,.15);border-radius:13px;background:rgba(7,20,28,.48);padding:13px;margin:9px 0}
.cu-owner-pane input:not([type=checkbox]):not([type=radio]),.cu-owner-pane select,.cu-owner-pane textarea{border-radius:10px!important;border:1px solid rgba(118,178,188,.25)!important;background:#091a23!important;color:#e9fbfc!important;max-width:100%}
.cu-owner-pane input:focus,.cu-owner-pane select:focus,.cu-owner-pane textarea:focus{outline:2px solid rgba(54,207,193,.28);border-color:#36cfc1!important}
.cu-owner-pane button{transition:filter .15s ease,transform .15s ease}.cu-owner-pane button:hover{filter:brightness(1.12)}.cu-owner-pane button:active{transform:translateY(1px)}
.cu-owner-pane button:focus-visible,.cu-owner-nav-button:focus-visible,.cu-owner-refresh:focus-visible{outline:2px solid #6ce6dc;outline-offset:2px}
.cu-owner-pane .admin-hero{padding:22px;border-color:rgba(60,197,189,.25);background:radial-gradient(ellipse at 90% 0%,rgba(30,142,153,.18),transparent 50%),linear-gradient(135deg,#12313b,#0d202a)}
.cu-owner-pane .admin-hero h2{font-size:25px;letter-spacing:-.5px}.cu-owner-pane .admin-hero p{max-width:720px;color:#a0bbc1}
.cu-owner-pane .admin-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px}
.cu-owner-pane .admin-stats>*{min-width:0;border:1px solid var(--cu-line);border-radius:14px;background:linear-gradient(145deg,#102b35,#0c202a);padding:15px}
.cu-owner-pane .admin-tools{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.cu-owner-pane .admin-tools input{flex:1;min-width:180px}
.cu-owner-pane details{border:1px solid var(--cu-line);border-radius:14px;background:rgba(13,31,41,.8);padding:12px 14px}
.cu-owner-pane details>summary{cursor:pointer;color:#dff7f7;font-weight:800}
@media(max-width:980px){.cu-owner-shell{grid-template-columns:1fr;gap:13px}.cu-owner-sidebar{position:relative;top:auto;min-height:0;padding:12px}.cu-owner-brand{padding-bottom:10px}.cu-owner-profile,.cu-owner-sidebar-foot,.cu-owner-nav-label{display:none}.cu-owner-nav{display:flex;overflow-x:auto;gap:7px;padding:2px 0 5px;scrollbar-width:thin}.cu-owner-nav-button{width:auto;min-width:150px;flex:0 0 auto;padding:9px}.cu-owner-nav-copy small,.cu-owner-nav-chevron{display:none}.cu-owner-nav-button.is-active{box-shadow:inset 0 -3px #36cfc1}.cu-owner-header{padding:18px}}
@media(max-width:600px){.cu-owner-header{align-items:flex-start;flex-direction:column;padding:16px}.cu-owner-header-actions{width:100%;justify-content:space-between}.cu-owner-secure-pill{font-size:8px}.cu-owner-pane>.panel{padding:14px}.cu-owner-pane .admin-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.cu-owner-nav-button{min-width:135px}.cu-owner-nav-icon{width:27px;height:27px;flex-basis:27px}}
@media(prefers-reduced-motion:reduce){.cu-owner-nav-button,.cu-owner-pane button{transition:none!important}}

.cu-admin-pager{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 2px 18px;color:#9bb7bf;font-size:12px}.cu-admin-pager .admin-actions{margin:0}.cu-admin-pager button:disabled{opacity:.4;cursor:not-allowed}
</style>
</head><body>${source}</body></html>`;
 return body;
}
async function previewCommunityGame(){
 const box=$('cuGamePreview');try{const file=getCommunityGameFile();const source=await file.text();box.classList.remove('hidden');box.innerHTML='<div style="padding:8px;color:#fff">Preview (sandboxed)</div><iframe sandbox="allow-scripts" referrerpolicy="no-referrer" title="HTML5 game preview"></iframe>';box.querySelector('iframe').srcdoc=sandboxGameHTML(source)}catch(e){setNotice('cuGameNotice',e.message,true)}
}
async function submitCommunityGame(){
 const btn=$('cuGameSubmitBtn');btn.disabled=true;setNotice('cuGameNotice','');
 let uploadedPath=null;
 try{
  const title=$('cuGameTitle').value.trim(),description=$('cuGameDescription').value.trim(),file=getCommunityGameFile();
  if(!title||title.length>60)throw new Error('Enter a title between 1 and 60 characters.');
  if(description.length>240)throw new Error('Description must be 240 characters or fewer.');
  const source=await file.text();
  if(!/<html[\s>]|<!doctype html/i.test(source))throw new Error('That file does not look like a complete HTML document.');
  const path=`${currentUser.id}/${crypto.randomUUID()}.html`;
  const {error:uploadError}=await db.storage.from(CU_GAME_BUCKET).upload(path,file,{cacheControl:'3600',upsert:false,contentType:'text/html'});
  if(uploadError)throw uploadError;uploadedPath=path;
  const {error}=await db.from('circleup_games').insert({user_id:currentUser.id,title,description,storage_path:path,status:'pending'});
  if(error)throw error;
  $('cuGameTitle').value='';$('cuGameDescription').value='';$('cuGameFile').value='';$('cuGamePreview').classList.add('hidden');
  setNotice('cuGameNotice','Game submitted! It will appear in the arcade after an admin approves it.');
  await renderGames();
 }catch(e){if(uploadedPath){try{await db.storage.from(CU_GAME_BUCKET).remove([uploadedPath])}catch(_){}}setNotice('cuGameNotice',e.message||'Could not submit game.',true)}
 finally{btn.disabled=false}
}
async function playCommunityGame(id){
 const {data:game,error}=await db.from('circleup_games').select('title,storage_path,status,is_enabled').eq('id',id).maybeSingle();
 if(error||!game||game.status!=='approved'||game.is_enabled===false){alert(error?.message||'This game is not available or has been turned off.');return}
 const {data:link,error:linkError}=await db.storage.from(CU_GAME_BUCKET).createSignedUrl(game.storage_path,300);
 if(linkError)throw linkError;
 const response=await fetch(link.signedUrl);if(!response.ok)throw new Error('Could not load game file.');
 const source=await response.text(),root=$('viewContent');
 root.innerHTML=`<section class="panel"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><h2>${gameEscape(game.title)}</h2><p class="muted tiny">Running in an isolated sandbox. The game cannot access CircleUp's page or account session.</p></div><button class="secondary" onclick="renderGames()">← Back to Games</button></div><div class="game-frame-wrap"><iframe id="cuActiveGameFrame" sandbox="allow-scripts" referrerpolicy="no-referrer" title="${gameEscape(game.title)}"></iframe></div></section>`;
 $('cuActiveGameFrame').srcdoc=sandboxGameHTML(source);
}
async function reviewCommunityGame(id,status){
 if(!['approved','rejected'].includes(status))return;
 const {data:role}=await db.from('admin_roles').select('role').eq('user_id',currentUser.id).maybeSingle();
 if(role?.role!=='admin'){alert('Admin access required.');return}
 const {error}=await db.from('circleup_games').update({status,reviewed_by:currentUser.id,reviewed_at:new Date().toISOString()}).eq('id',id).eq('status','pending');
 if(error){alert(error.message);return}await renderGames();
}
async function removeCommunityGame(id){
 if(!confirm('Remove this community game?'))return;
 const {data:role}=await db.from('admin_roles').select('role').eq('user_id',currentUser.id).maybeSingle();
 const {data:game,error}=await db.from('circleup_games').select('id,user_id,storage_path').eq('id',id).maybeSingle();
 if(error||!game){alert(error?.message||'Game not found.');return}
 if(game.user_id!==currentUser.id&&role?.role!=='admin'){alert('You can only remove your own games.');return}
 const {error:removeError}=await db.storage.from(CU_GAME_BUCKET).remove([game.storage_path]);
 if(removeError){alert(removeError.message);return}
 const {error:deleteError}=await db.from('circleup_games').delete().eq('id',id);
 if(deleteError){alert(deleteError.message);return}await renderGames();
}

const CU_CHRISTMAS_QUIZ_CODE='christmas_trivia_2026';
const CU_CHRISTMAS_QUESTIONS=[
 {q:'What country is credited with starting the tradition of decorating Christmas trees?',a:['Germany','England','Norway','France']},
 {q:'What is the name of the reindeer with the glowing red nose?',a:['Dasher','Rudolph','Comet','Blitzen']},
 {q:"In Home Alone, where is Kevin's family traveling?",a:['London','New York','Paris','Rome']},
 {q:'The song Jingle Bells was originally written for Thanksgiving rather than Christmas.',a:['True','False']},
 {q:"What is the name of the Grinch's dog?",a:['Max','Buddy','Charlie','Jack']},
 {q:'How many ghosts visit Scrooge in A Christmas Carol, counting Jacob Marley?',a:['Three','Four','Five','Two']},
 {q:"Candy canes traditionally have a curved shape resembling a shepherd's crook.",a:['True','False']},
 {q:'Which plant is traditionally associated with kissing during Christmas?',a:['Holly','Ivy','Mistletoe','Poinsettia']},
 {q:'In The Twelve Days of Christmas, what gift is given on the fifth day?',a:['Five golden rings','Five silver bells','Five calling birds','Five turtle doves']},
 {q:'Which Christmas ballet features the Sugar Plum Fairy?',a:['Swan Lake','The Nutcracker','Cinderella','Sleeping Beauty']}
];

async function openChristmasTrivia(){
 const root=$('viewContent');
 root.innerHTML='<section class="panel empty">Loading Christmas Trivia…</section>';
 try{
  const {data:attempt,error}=await db.from('circleup_game_quiz_attempts')
   .select('score,created_at').eq('user_id',currentUser.id)
   .eq('quiz_code',CU_CHRISTMAS_QUIZ_CODE).maybeSingle();
  if(error)throw error;
  renderChristmasTrivia(attempt);
 }catch(e){
  root.innerHTML=`<section class="panel"><button class="secondary" onclick="renderGames()">← Back to Games</button><h2>🎄 Christmas Trivia</h2><p class="muted">The Christmas Trivia database setup has not been completed yet, or the quiz could not load.</p><p class="game-small">${escapeHTML(e.message||'Unknown error')}</p><p class="muted tiny">Ask the CircleUp project admin to run the Christmas Trivia SQL setup in Supabase.</p></section>`;
 }
}

function renderChristmasTrivia(previousAttempt){
 const root=$('viewContent');
 if(previousAttempt){
  root.innerHTML=`<section class="panel"><button class="secondary" onclick="renderGames()">← Back to Games</button><div class="games-hero" style="margin-top:14px"><span class="game-pill">ATTEMPT COMPLETED</span><h2>🎄 Christmas Trivia</h2><div style="font-size:48px;font-weight:800;color:var(--accent,#e8c75f);margin:14px 0">${Number(previousAttempt.score)}/10</div><h3>Your score is saved!</h3><p class="muted">This CircleUp account has already used its one attempt. Retakes are not available.</p><p class="game-small">Completed ${new Date(previousAttempt.created_at).toLocaleString()}</p></div></section>`;
  return;
 }
 root.innerHTML=`<section class="panel"><div class="compose-foot"><div><span class="game-pill">ONE ATTEMPT PER ACCOUNT</span><h2 style="margin:10px 0 4px">🎄 Christmas Trivia</h2><p class="muted tiny">10 questions · 1 point each · your score is saved when you submit.</p></div><button class="secondary" onclick="renderGames()">← Back to Games</button></div><div id="cuChristmasQuestions"></div><button id="cuChristmasSubmit" onclick="submitChristmasTrivia()">Submit answers</button><div id="cuChristmasNotice" class="game-small" aria-live="polite"></div></section>`;
 const box=$('cuChristmasQuestions');
 box.innerHTML=CU_CHRISTMAS_QUESTIONS.map((q,i)=>`<div class="question" style="padding:16px 0;border-bottom:1px solid var(--line,rgba(150,180,170,.2))"><h3>${i+1}. ${escapeHTML(q.q)}</h3>${q.a.map((a,j)=>`<label class="option" style="display:block;padding:10px;margin:7px 0;border-radius:9px;background:var(--surface-2,rgba(120,150,140,.1));cursor:pointer"><input type="radio" name="cuChristmasQ${i}" value="${j}" style="margin-right:9px"> ${escapeHTML(a)}</label>`).join('')}</div>`).join('');
}

async function submitChristmasTrivia(){
 const btn=$('cuChristmasSubmit'),notice=$('cuChristmasNotice');
 if(!btn||btn.disabled)return;
 const answers=[];
 for(let i=0;i<CU_CHRISTMAS_QUESTIONS.length;i++){
  const selected=document.querySelector(`input[name="cuChristmasQ${i}"]:checked`);
  if(!selected){notice.textContent=`Please answer question ${i+1} before submitting.`;return}
  answers.push(Number(selected.value));
 }
 if(!confirm('Submit your Christmas Trivia answers? You only get one attempt on this CircleUp account.'))return;
 btn.disabled=true;btn.textContent='Submitting…';notice.textContent='';
 try{
  const {data,error}=await db.rpc('submit_circleup_christmas_trivia',{p_answers:answers});
  if(error)throw error;
  if(!data||typeof data.score!=='number')throw new Error('The quiz submission returned an unexpected response.');
  if(data.already_completed){
   renderChristmasTrivia({score:data.score,created_at:data.created_at||new Date().toISOString()});
   return;
  }
  renderChristmasTrivia({score:data.score,created_at:data.created_at||new Date().toISOString()});
 }catch(e){
  notice.textContent=e.message||'Could not submit your answers. Your attempt has not been confirmed.';
  btn.disabled=false;btn.textContent='Submit answers';
 }
}

const CU_CHRISTMAS_MOVIE_CODE='christmas_movie_guess_2026';
const CU_CHRISTMAS_MOVIE_QUESTIONS=[
 {emoji:'🏠 👦 🧳 😱',q:'Which Christmas movie is this?',a:['Home Alone','Elf','The Grinch','The Polar Express']},
 {emoji:'🧝‍♂️ 🎅 🎄 🍬',q:'Which Christmas movie is this?',a:['The Grinch','Elf','Rudolph the Red-Nosed Reindeer','The Santa Clause']},
 {emoji:'💚 😠 🎄 🎁',q:'Which Christmas movie is this?',a:['Frosty the Snowman','Home Alone','The Grinch','Klaus']},
 {emoji:'🚂 ❄️ 🎅 🔔',q:'Which Christmas movie is this?',a:['Elf','Rudolph','The Santa Clause','The Polar Express']},
 {emoji:'🎅 📜 ✍️ 🛷',q:'Which Christmas movie is this?',a:['The Santa Clause','Home Alone','A Christmas Story','The Grinch']},
 {emoji:'🦌 🔴 👃 🌟',q:'Which Christmas movie is this?',a:['The Polar Express','Rudolph the Red-Nosed Reindeer','Frosty the Snowman','Elf']},
 {emoji:'☃️ 🎩 ❄️ 🎶',q:'Which Christmas movie is this?',a:['The Grinch','Klaus','Frosty the Snowman','Home Alone']},
 {emoji:'👦 🐶 🎄 ⭐',q:'Which Christmas movie is this?',a:['The Santa Clause','The Grinch','Rudolph','A Charlie Brown Christmas']},
 {emoji:'🎃 🌙 🎄 👻',q:'Which Christmas movie is this?',a:['The Nightmare Before Christmas','A Charlie Brown Christmas','Elf','The Polar Express']},
 {emoji:'🐸 🎭 🎄 📖',q:'Which Christmas movie is this?',a:['Rudolph','The Muppet Christmas Carol','Frosty the Snowman','The Santa Clause']}
];

async function openChristmasMovieGuess(){
 const root=$('viewContent');root.innerHTML='<section class="panel empty">Loading the Christmas movie game…</section>';
 try{
  const {data:attempt,error}=await db.from('circleup_game_quiz_attempts').select('score,created_at').eq('user_id',currentUser.id).eq('quiz_code',CU_CHRISTMAS_MOVIE_CODE).maybeSingle();
  if(error)throw error;
  renderChristmasMovieGuess(attempt);
 }catch(e){
  root.innerHTML=`<section class="panel"><button class="secondary" onclick="renderGames()">← Back to Games</button><h2>🎬 Guess the Christmas Movie</h2><p class="muted">The game could not load. The database setup may be incomplete.</p><p class="game-small">${escapeHTML(e.message||'Unknown error')}</p></section>`;
 }
}

function renderChristmasMovieGuess(attempt){
 const root=$('viewContent');
 if(attempt){
  const score=Math.max(0,Math.min(10,Number(attempt.score)||0));
  const snowflakes=score*10+(score===10?100:0);
  root.innerHTML=`<section class="panel"><button class="secondary" onclick="renderGames()">← Back to Games</button><div class="games-hero" style="margin-top:14px"><span class="game-pill">ATTEMPT COMPLETED</span><h2>🎬 Guess the Christmas Movie</h2><div style="font-size:48px;font-weight:800;color:var(--accent,#e8c75f);margin:14px 0">${score}/10</div><h3>${score===10?'Perfect movie streak!':score>=7?'Great job!':score>=4?'Nice try!':'Thanks for playing!'}</h3><p class="muted">Your score is saved. Send a screenshot to the CircleUp admin to verify your Snowflake reward.</p><strong style="font-size:22px;color:var(--accent,#e8c75f)">${snowflakes} Snowflakes pending admin verification</strong><p class="game-small">10 Snowflakes per correct answer${score===10?' + 100 perfect-score bonus':''}. Completed ${new Date(attempt.created_at).toLocaleString()}</p><p class="muted tiny">This account has used its one attempt. An admin can reset it if needed.</p></div></section>`;
  return;
 }
 root.innerHTML=`<section class="panel"><div class="compose-foot"><div><span class="game-pill">ONE ATTEMPT PER ACCOUNT</span><h2 style="margin:10px 0 4px">🎬 Guess the Christmas Movie</h2><p class="muted tiny">10 easy emoji clues · 10 Snowflakes per correct answer · 100 bonus for 10/10</p></div><button class="secondary" onclick="renderGames()">← Back to Games</button></div><div class="games-hero"><h3>How to play</h3><p>Look at the emojis, choose the Christmas movie they represent, and answer all 10 rounds. No timer — take your time!</p></div><div id="cuChristmasMovieQuestions"></div><button id="cuChristmasMovieSubmit" onclick="submitChristmasMovieGuess()">Submit answers</button><div id="cuChristmasMovieNotice" class="game-small" aria-live="polite"></div></section>`;
 const box=$('cuChristmasMovieQuestions');
 box.innerHTML=CU_CHRISTMAS_MOVIE_QUESTIONS.map((q,i)=>`<div class="question" style="padding:16px 0;border-bottom:1px solid var(--line,rgba(150,180,170,.2))"><h3>${i+1}. ${escapeHTML(q.q)}</h3><div style="font-size:36px;letter-spacing:5px;text-align:center;padding:12px 8px;border-radius:12px;background:var(--surface-2,rgba(120,150,140,.1));margin:8px 0 12px">${q.emoji}</div>${q.a.map((a,j)=>`<label class="option" style="display:block;padding:10px;margin:7px 0;border-radius:9px;background:var(--surface-2,rgba(120,150,140,.1));cursor:pointer"><input type="radio" name="cuChristmasMovieQ${i}" value="${j}" style="margin-right:9px"> ${escapeHTML(a)}</label>`).join('')}</div>`).join('');
}

async function submitChristmasMovieGuess(){
 const btn=$('cuChristmasMovieSubmit'),notice=$('cuChristmasMovieNotice');if(!btn||btn.disabled)return;
 const answers=[];
 for(let i=0;i<CU_CHRISTMAS_MOVIE_QUESTIONS.length;i++){
  const selected=document.querySelector(`input[name="cuChristmasMovieQ${i}"]:checked`);
  if(!selected){notice.textContent=`Please choose an answer for round ${i+1}.`;return}
  answers.push(Number(selected.value));
 }
 if(!confirm('Submit your 10 movie guesses? You only get one attempt on this CircleUp account.'))return;
 btn.disabled=true;btn.textContent='Submitting…';notice.textContent='';
 try{
  const {data,error}=await db.rpc('submit_circleup_christmas_movie_guess',{p_answers:answers});
  if(error)throw error;
  if(!data||typeof data.score!=='number')throw new Error('The game submission returned an unexpected response.');
  renderChristmasMovieGuess({score:data.score,created_at:data.created_at||new Date().toISOString()});
 }catch(e){notice.textContent=e.message||'Could not submit your answers. Your attempt has not been confirmed.';btn.disabled=false;btn.textContent='Submit answers'}
}

const CU_MYSTERY_CODE='christmas_mystery_2026';
async function openChristmasMystery(){
 const root=$('viewContent');root.innerHTML='<section class="panel empty">Opening the North Pole case file…</section>';
 try{const {data:attempt,error}=await db.from('circleup_game_quiz_attempts').select('score,created_at').eq('user_id',currentUser.id).eq('quiz_code',CU_MYSTERY_CODE).maybeSingle();if(error)throw error;renderChristmasMystery(attempt)}
 catch(e){root.innerHTML=`<section class="panel"><button class="secondary" onclick="renderGames()">← Back to Games</button><h2>Christmas Mystery</h2><p class="muted">Could not load the case file: ${escapeHTML(e.message||e)}</p></section>`}
}
function renderChristmasMystery(attempt){
 const root=$('viewContent');
 if(attempt){const solved=Number(attempt.score)===1;root.innerHTML=`<section class="panel"><button class="secondary" onclick="renderGames()">← Back to Games</button><div class="games-hero" style="margin-top:14px"><span class="game-pill">CASE CLOSED</span><h2>🔎 The Missing Christmas List</h2><h3>${solved?'Mystery solved!':'Attempt recorded'}</h3><p class="muted">${solved?'You correctly identified the culprit and solved the case. Send a screenshot to the admin to claim 150 Snowflakes.':'That accusation was not correct. This account has used its one attempt. Ask the admin if a reset is needed.'}</p><strong>${solved?'150 Snowflakes pending admin verification':'0 Snowflakes'}</strong><p class="game-small">Completed ${new Date(attempt.created_at).toLocaleString()}</p></div></section>`;return}
 root.innerHTML=`<section class="panel"><div class="compose-foot"><div><span class="game-pill">NORTH POLE CASE FILE · ONE ATTEMPT</span><h2 style="margin:10px 0 4px">🔎 The Missing Christmas List</h2><p class="muted tiny">Christmas Eve · North Pole · 150 Snowflakes for a correct solution</p></div><button class="secondary" onclick="renderGames()">← Back to Games</button></div>
 <div class="games-hero"><h3>The case</h3><p>Santa's master present list has vanished from his office. Without it, the deliveries cannot be organized. Four people were near the office, but one person secretly moved the list. Examine the evidence before making your one final accusation.</p></div>
 <h3>Suspects</h3><div class="games-grid">
 <article class="game-card"><strong>Elf Bernard</strong><p>Works in the wrapping room. Says he was fixing a printing mistake.</p></article>
 <article class="game-card"><strong>Rudolph</strong><p>Was checking the sleigh route. Says he never entered the office.</p></article>
 <article class="game-card"><strong>Mrs. Claus</strong><p>Was preparing cocoa in the kitchen. Says she saw someone carrying paper.</p></article>
 <article class="game-card"><strong>Elf Tinsel</strong><p>Was sorting letters. Says the list was already missing when they arrived.</p></article></div>
 <h3 style="margin-top:18px">Evidence — open all five clues</h3><div class="games-grid">
 ${[['Clue 1 · The printer','The office printer log shows a reprint request from the wrapping room shortly after the list disappeared.'],['Clue 2 · Paper scraps','A torn scrap beside the printer reads: “Please correct the names before the big delivery.”'],['Clue 3 · The footprints','A trail of tiny green glitter footprints leads from the office toward the wrapping room.'],['Clue 4 · The witness','Mrs. Claus remembers seeing someone carrying a freshly printed sheet, not a stack of letters.'],['Clue 5 · The note','A note in the wrapping room says: “I moved the master copy so I could fix the printing mistake before Santa saw it.”']].map(([h,t],i)=>`<details class="game-card"><summary><strong>${h}</strong></summary><p>${t}</p></details>`).join('')}
 </div><div class="panel" style="margin-top:18px"><h3>Make your final accusation</h3><p class="muted tiny">Choose the suspect, hiding place, and reason supported by the clues.</p>
 <div class="field"><label for="cuMysterySuspect">Who took the list?</label><select id="cuMysterySuspect"><option value="">Choose a suspect</option><option>Elf Bernard</option><option>Rudolph</option><option>Mrs. Claus</option><option>Elf Tinsel</option></select></div>
 <div class="field"><label for="cuMysteryLocation">Where is the list?</label><select id="cuMysteryLocation"><option value="">Choose a location</option><option>The wrapping room</option><option>The kitchen</option><option>The sleigh garage</option><option>The mailroom</option></select></div>
 <div class="field"><label for="cuMysteryReason">Why was it moved?</label><select id="cuMysteryReason"><option value="">Choose a motive</option><option value="printing_error">To fix a printing mistake before Santa saw it</option><option value="steal">To steal the presents</option><option value="hide">To cancel Christmas</option><option value="prank">To play a prank on Santa</option></select></div>
 <button id="cuMysterySubmit" onclick="submitChristmasMystery()">Submit final accusation</button><div id="cuMysteryNotice" class="game-small" aria-live="polite"></div></div></section>`;
}
async function submitChristmasMystery(){
 const btn=$('cuMysterySubmit'),notice=$('cuMysteryNotice');if(!btn||btn.disabled)return;
 const suspect=$('cuMysterySuspect')?.value,location=$('cuMysteryLocation')?.value,reason=$('cuMysteryReason')?.value;
 if(!suspect||!location||!reason){notice.textContent='Choose all three parts of your accusation first.';return}
 if(!confirm('Submit your final accusation? You only get one attempt.'))return;
 btn.disabled=true;btn.textContent='Submitting…';notice.textContent='';
 try{const {data,error}=await db.rpc('submit_circleup_christmas_mystery',{p_suspect:suspect,p_location:location,p_reason:reason});if(error)throw error;renderChristmasMystery({score:data.score,created_at:data.created_at||new Date().toISOString()})}
 catch(e){notice.textContent=e.message||'Could not submit the accusation.';btn.disabled=false;btn.textContent='Submit final accusation'}
}

function guessCircleNumber(){const v=Number($('cuGuessInput').value);if(!Number.isInteger(v)||v<1||v>100){$('cuGuessResult').textContent='Enter a whole number from 1 to 100.';return}if(v===window.cuGameSecret){$('cuGuessResult').textContent='Correct! New number generated.';window.cuGameSecret=Math.floor(Math.random()*100)+1}else $('cuGuessResult').textContent=v<window.cuGameSecret?'Too low. Try again.':'Too high. Try again.'}
function newCircleMath(){const a=Math.floor(Math.random()*12)+1,b=Math.floor(Math.random()*12)+1,op=Math.random()<.5?'+':'×';window.cuMathExpected=op==='+'?a+b:a*b;$('cuMathQuestion').textContent=`${a} ${op} ${b} = ?`;$('cuMathAnswer').value='';$('cuMathResult').textContent=''}
function checkCircleMath(){const v=Number($('cuMathAnswer').value);$('cuMathResult').textContent=v===window.cuMathExpected?'Correct!':'Not quite — try again.'}


async function renderCreatorStudio(){
 const root=$('viewContent');
 root.innerHTML='<section class="panel empty">Building your Creator Studio…</section>';
 const [postsRes,followersRes,followingRes,reelsRes]=await Promise.all([
  db.from('posts').select('id,author_id,body,image_url,media_type,created_at,likes(user_id),comments(id)').eq('author_id',currentUser.id).order('created_at',{ascending:false}).limit(200),
  db.from('follows').select('*',{count:'exact',head:true}).eq('following_id',currentUser.id),
  db.from('follows').select('*',{count:'exact',head:true}).eq('follower_id',currentUser.id),
  db.from('reels').select('id,caption,created_at,source_type,visibility').eq('user_id',currentUser.id).order('created_at',{ascending:false}).limit(100)
 ]);
 for(const r of [postsRes,followersRes,followingRes,reelsRes])if(r.error)throw r.error;
 const posts=postsRes.data||[],reels=reelsRes.data||[];
 let reelViews=[];
 if(reels.length){const {data,error}=await db.from('circleup_reel_views').select('reel_id,viewer_id,viewed_at').in('reel_id',reels.map(r=>r.id));if(error)throw error;reelViews=data||[]}
 const totalLikes=posts.reduce((n,p)=>n+(p.likes||[]).length,0);
 const totalComments=posts.reduce((n,p)=>n+(p.comments||[]).length,0);
 const engagement=totalLikes+totalComments;
 const average=posts.length?(engagement/posts.length):0;
 const days=[];
 for(let i=6;i>=0;i--){const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-i);const key=d.toISOString().slice(0,10);days.push({key,label:d.toLocaleDateString(undefined,{weekday:'short'}),count:posts.filter(p=>new Date(p.created_at).toISOString().slice(0,10)===key).length})}
 const maxPosts=Math.max(1,...days.map(d=>d.count));
 const top=[...posts].sort((a,b)=>((b.likes||[]).length+(b.comments||[]).length*2)-((a.likes||[]).length+(a.comments||[]).length*2))[0];
 const recent=posts.slice(0,5),totalReelViews=reelViews.length,uniqueReelViewers=new Set(reelViews.map(v=>v.viewer_id)).size;
 const viewsByReel=new Map();for(const v of reelViews)viewsByReel.set(v.reel_id,(viewsByReel.get(v.reel_id)||0)+1);
 root.innerHTML=`
 <section class="panel studio-hero"><div class="studio-kicker">Your space · Your impact</div><h2>Creator Studio</h2><p>A real-time snapshot of what you've shared on CircleUp. Track your posts, see what gets people talking, and export your own content stats whenever you want.</p><div class="studio-actions"><button onclick="showView('home')">＋ Create a post</button><button class="secondary" onclick="exportCreatorStats()">↓ Export my stats (CSV)</button><button class="secondary" onclick="renderCreatorStudio()">↻ Refresh analytics</button></div></section>
 <div class="studio-metrics"><div class="studio-metric"><div class="metric-label">Your posts</div><div class="metric-value">${posts.length}</div><div class="metric-note">${posts.length===200?'Latest 200 loaded':'Published by you'}</div></div><div class="studio-metric"><div class="metric-label">Likes received</div><div class="metric-value">${totalLikes.toLocaleString()}</div><div class="metric-note">Across loaded posts</div></div><div class="studio-metric"><div class="metric-label">Comments received</div><div class="metric-value">${totalComments.toLocaleString()}</div><div class="metric-note">Conversations started</div></div><div class="studio-metric"><div class="metric-label">Followers</div><div class="metric-value">${followersRes.count||0}</div><div class="metric-note">${followingRes.count||0} people you follow</div></div><div class="studio-metric"><div class="metric-label">Your Reels</div><div class="metric-value">${reels.length}</div><div class="metric-note">Latest 100 published</div></div><div class="studio-metric"><div class="metric-label">Reel views</div><div class="metric-value">${totalReelViews.toLocaleString()}</div><div class="metric-note">${uniqueReelViewers.toLocaleString()} distinct viewers</div></div></div>
 <div class="studio-grid"><section class="panel studio-panel"><h3>Posting activity</h3><div class="studio-subtitle">Your posts per day · last 7 days</div><div class="studio-chart">${days.map(d=>`<div class="studio-day"><strong>${d.count}</strong><div class="studio-bar-wrap"><div class="studio-bar" title="${d.count} post(s)" style="height:${Math.max(4,d.count/maxPosts*100)}%"></div></div><span>${d.label}</span></div>`).join('')}</div><p class="muted tiny" style="margin-top:12px">Your posting activity is private to your account.</p></section>
 <section class="panel studio-panel"><h3>Engagement snapshot</h3><div class="studio-subtitle">Based on posts currently loaded</div><div class="studio-metric" style="margin-bottom:10px"><div class="metric-label">Average likes + comments per post</div><div class="metric-value">${average.toFixed(1)}</div><div class="metric-note">${engagement.toLocaleString()} total interactions</div></div><div class="studio-top-stats"><span>♥ ${totalLikes} likes</span><span>▤ ${totalComments} comments</span></div>${top?`<div class="studio-top-post"><span class="studio-kicker">Top post by engagement</span><p>${escapeHTML((top.body||'Media post').slice(0,180))}${(top.body||'').length>180?'…':''}</p><div class="studio-top-stats"><span>♥ ${(top.likes||[]).length}</span><span>▤ ${(top.comments||[]).length}</span><span>${timeAgo(top.created_at)}</span></div></div>`:'<div class="studio-empty">Share your first post to see engagement here.</div>'}</section></div>
 <section class="panel studio-panel"><div class="compose-foot"><div><h3>Your Reel performance</h3><div class="studio-subtitle">View counts are recorded when a community member starts playing an uploaded Reel. Your own plays are excluded.</div></div><span class="muted tiny">${reels.length} Reels</span></div>${reels.length?`<table class="studio-table"><thead><tr><th>Reel</th><th>Views</th><th>Date</th></tr></thead><tbody>${reels.map(r=>`<tr><td>${escapeHTML((r.caption||'Untitled Reel').slice(0,70))}${(r.caption||'').length>70?'…':''}</td><td>${viewsByReel.get(r.id)||0}</td><td>${new Date(r.created_at).toLocaleDateString()}</td></tr>`).join('')}</tbody></table>`:'<div class="studio-empty">Share a Reel to start tracking views.</div>'}</section>
 <section class="panel studio-panel"><div class="compose-foot"><div><h3>Recent posts</h3><div class="studio-subtitle">Your latest five posts and their interactions</div></div><button class="secondary small" onclick="showView('profile')">View my profile</button></div>${recent.length?`<table class="studio-table"><thead><tr><th>Post</th><th>Likes</th><th>Comments</th><th>Date</th></tr></thead><tbody>${recent.map(p=>`<tr><td>${escapeHTML((p.body||'Photo/video post').slice(0,55))}${(p.body||'').length>55?'…':''}</td><td>${(p.likes||[]).length}</td><td>${(p.comments||[]).length}</td><td>${new Date(p.created_at).toLocaleDateString()}</td></tr>`).join('')}</tbody></table>`:'<div class="studio-empty">No posts yet. Publish something from the Home feed to start building your stats.</div>'}</section>
 <section class="panel studio-panel" id="scheduledPublishingPanel">
  <div class="compose-foot"><div><h3>Scheduled publishing</h3><div class="studio-subtitle">Schedule a post or Reel to publish automatically. You can cancel items that have not published yet.</div></div><span class="muted tiny">Automatic · every minute</span></div>
  <form id="scheduleContentForm" style="display:grid;gap:11px;margin-top:12px">
   <div class="media-choice"><div><label for="scheduleKind">Content type</label><select id="scheduleKind"><option value="post">Regular post</option><option value="reel">Reel</option></select></div><div><label for="scheduleAt">Publish date and time</label><input id="scheduleAt" type="datetime-local" required></div></div>
   <div><label for="scheduleBody">Text / caption</label><textarea id="scheduleBody" maxlength="10000" placeholder="Write your post or Reel caption…" rows="3"></textarea></div>
   <div id="schedulePostMediaFields"><label for="schedulePostFile">Photo or video (optional for posts)</label><input id="schedulePostFile" type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"><div class="muted tiny">Images up to 5 MB · videos up to 100 MB</div></div>
   <div id="scheduleReelMediaFields" class="hidden"><label for="scheduleReelFile">Upload a Reel video (optional if using a supported video link)</label><input id="scheduleReelFile" type="file" accept="video/mp4,video/webm,video/quicktime"><label for="scheduleReelUrl" style="margin-top:8px">Or use a YouTube, Vimeo, or TikTok link</label><input id="scheduleReelUrl" type="url" placeholder="https://…"><div class="muted tiny">Uploaded Reels up to 100 MB. Choose a file or enter a link.</div></div>
   <div class="admin-actions"><button id="scheduleSubmitBtn" type="submit">Schedule publishing</button><button type="button" class="secondary" onclick="renderScheduledContent()">Refresh schedule</button></div>
   <div id="scheduleNotice"></div>
  </form>
  <div class="divider" style="margin:18px 0"></div>
  <div class="compose-foot"><h3>Your scheduled items</h3><button class="secondary small" type="button" onclick="renderScheduledContent()">↻ Refresh</button></div>
  <div id="scheduledContentList"><div class="muted tiny">Loading your schedule…</div></div>
 </section>
 <p class="muted tiny">Creator Studio shows your own posting and engagement statistics. Reel view totals include tracked uploaded-video plays from this update onward.</p>`;
 window.circleUpCreatorStats={posts:posts.map(p=>({id:p.id,body:p.body||'',media_type:p.media_type||'',created_at:p.created_at,likes:(p.likes||[]).length,comments:(p.comments||[]).length})),reels:reels.map(r=>({id:r.id,caption:r.caption||'',created_at:r.created_at,views:viewsByReel.get(r.id)||0})),followers:followersRes.count||0,following:followingRes.count||0,totalLikes,totalComments,totalReelViews};
 await setupScheduledPublishingForm();
 await renderScheduledContent();
}


function localDateTimeValue(date){
 const d=new Date(date),pad=n=>String(n).padStart(2,'0');
 return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
async function setupScheduledPublishingForm(){
 const form=$('scheduleContentForm');if(!form||form.dataset.ready==='1')return;form.dataset.ready='1';
 const kind=$('scheduleKind'),postFields=$('schedulePostMediaFields'),reelFields=$('scheduleReelMediaFields'),at=$('scheduleAt');
 const now=Date.now();at.min=localDateTimeValue(now+5*60*1000);at.value=localDateTimeValue(now+60*60*1000);
 const sync=()=>{const reel=kind.value==='reel';postFields.classList.toggle('hidden',reel);reelFields.classList.toggle('hidden',!reel);$('scheduleBody').maxLength=reel?500:10000;$('scheduleBody').placeholder=reel?'Write a short Reel caption…':'Write your post…'};
 kind.onchange=sync;sync();
 form.onsubmit=async e=>{
  e.preventDefault();const btn=$('scheduleSubmitBtn');if(btn.disabled)return;btn.disabled=true;btn.textContent='Scheduling…';setNotice('scheduleNotice','');
  let uploadedPostUrl=null,uploadedReelPath=null;
  try{
   const isReel=kind.value==='reel',body=$('scheduleBody').value.trim(),dateValue=at.value;
   if(!dateValue)throw new Error('Choose a date and time.');
   const publishAt=new Date(dateValue).toISOString();if(Date.parse(publishAt)<Date.now()+5*60*1000)throw new Error('Choose a time at least 5 minutes from now.');
   let media_type=isReel?'reel':'image',media_url=null,media_path=null;
   if(isReel){
    const file=$('scheduleReelFile').files?.[0],link=$('scheduleReelUrl').value.trim();
    if(file&&link)throw new Error('Choose either a video upload or a video link, not both.');
    if(file){if(!['video/mp4','video/webm','video/quicktime'].includes(file.type)||file.size>100*1024*1024)throw new Error('Choose an MP4, WebM, or MOV video up to 100 MB.');const ext=({'video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov'})[file.type];uploadedReelPath=`${currentUser.id}/${crypto.randomUUID()}.${ext}`;const {error}=await db.storage.from('circleup-reels').upload(uploadedReelPath,file,{cacheControl:'3600',upsert:false,contentType:file.type});if(error)throw error;media_path=uploadedReelPath;
    }else if(link){media_url=validateReelLink(link)}else throw new Error('Choose a Reel video or enter a supported video link.');
   }else{
    const file=$('schedulePostFile').files?.[0];if(file){if(file.type.startsWith('video/')){uploadedPostUrl=await uploadCircleVideo(file,'scheduled');media_type='video'}else{uploadedPostUrl=await uploadCircleImage(file,'scheduled');media_type='image'}media_url=uploadedPostUrl;}
    if(!body&&!media_url)throw new Error('Add post text or choose a photo/video.');
   }
   const result=await submitModeratedContent({action:'schedule-post',body,media_type,media_url,media_path,publish_at:publishAt});
   if(!result?.success)throw new Error('CircleUp did not confirm the scheduled item.');
   $('scheduleBody').value='';$('schedulePostFile').value='';$('scheduleReelFile').value='';$('scheduleReelUrl').value='';at.value=localDateTimeValue(Date.now()+60*60*1000);
   setNotice('scheduleNotice','Scheduled successfully. CircleUp will publish it automatically at the selected time.');await renderScheduledContent();
  }catch(err){if(uploadedPostUrl){try{const marker='/storage/v1/object/public/circleup-media/';const path=decodeURIComponent(new URL(uploadedPostUrl).pathname.split(marker)[1]||'');if(path)await db.storage.from('circleup-media').remove([path])}catch(_){}}if(uploadedReelPath){try{await db.storage.from('circleup-reels').remove([uploadedReelPath])}catch(_){}}setNotice('scheduleNotice',err.message||'Could not schedule this item.',true)}
  finally{btn.disabled=false;btn.textContent='Schedule publishing'}
 };
}
async function renderScheduledContent(){
 const box=$('scheduledContentList');if(!box||!currentUser)return;box.innerHTML='<div class="muted tiny">Loading your scheduled items…</div>';
 try{const {data,error}=await db.from('circleup_scheduled_posts').select('id,body,media_url,media_path,media_type,publish_at,status,error_message,published_at,created_at,post_id,published_reel_id').eq('user_id',currentUser.id).order('publish_at',{ascending:false}).limit(30);if(error)throw error;const rows=data||[];
  box.innerHTML=rows.length?rows.map(item=>{const title=item.media_type==='reel'?'Reel':item.media_type==='video'?'Video post':'Post';const date=item.status==='published'&&item.published_at?item.published_at:item.publish_at;const statusColor=item.status==='published'?'#69d6a4':item.status==='failed'?'#ff8799':item.status==='scheduled'?'#78aaff':'#9aabc2';return `<article class="admin-card" style="margin-top:10px"><div class="compose-foot"><strong>${escapeHTML(title)} · <span style="color:${statusColor}">${escapeHTML(item.status)}</span></strong><span class="muted tiny">${new Date(date).toLocaleString()}</span></div><p style="white-space:pre-wrap;overflow-wrap:anywhere">${escapeHTML(item.body||'Media-only item')}</p>${item.error_message?`<div class="notice error">${escapeHTML(item.error_message)}</div>`:''}<div class="admin-meta">${item.status==='published'?'Published':'Publish time'}: ${new Date(date).toLocaleString()}${item.media_path?' · Uploaded video':item.media_url?' · Media attached':''}</div>${item.status==='scheduled'?`<div class="admin-actions"><button class="danger small" onclick="cancelScheduledContent('${item.id}')">Cancel scheduled item</button></div>`:''}</article>`}).join(''):'<div class="muted tiny" style="padding:12px 0">Nothing scheduled yet. Use the form above to queue a post or Reel.</div>';
 }catch(e){box.innerHTML=`<div class="notice error">Could not load scheduled items: ${escapeHTML(e.message||e)}</div>`}
}
async function cancelScheduledContent(id){if(!confirm('Cancel this scheduled item? It will not be published.'))return;try{const {data,error}=await db.functions.invoke('circleup-moderate-content',{body:{action:'cancel-scheduled-post',id}});if(error)throw error;if(data?.error||!data?.success)throw new Error(data?.error||'CircleUp did not confirm cancellation.');await renderScheduledContent()}catch(e){alert('Could not cancel scheduled item: '+(e.message||e))}}

function exportCreatorStats(){
 const stats=window.circleUpCreatorStats;if(!stats){alert('Open Creator Studio and wait for your stats to load first.');return}
 const rows=[['Content type','ID','Text / caption','Media type','Created at','Likes','Comments','Reel views'],...stats.posts.map(p=>['Post',p.id,p.body,p.media_type,p.created_at,p.likes,p.comments,'']),...(stats.reels||[]).map(r=>['Reel',r.id,r.caption,'video',r.created_at,'','',r.views])];
 const csv=rows.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""').replace(/[\r\n]+/g,' ' )+'"').join(',')).join('\r\n');
 const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='circleup-my-creator-stats.csv';document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
}

let cuModerationQueueLimit=50;
async function loadMoreModerationQueue(){cuModerationQueueLimit+=50;await renderModerationQueue();}
async function renderModerationQueue(){
 const root=$('viewContent');
 const {data:events,error}=await db.from('content_moderation_events').select('id,actor_id,content_type,categories,content_text,media_url,status,created_at,reviewed_at').eq('status','pending').order('created_at',{ascending:false}).order('id',{ascending:true}).range(0,cuModerationQueueLimit-1);
 if(error){root.insertAdjacentHTML('beforeend',`<section class="panel"><h3>Blocked-word review queue</h3><p class="notice error">Could not load flagged content: ${escapeHTML(error.message)}</p></section>`);return}
 const rows=events||[];
 root.querySelector('#cuModerationQueueDetails')?.remove();
 root.insertAdjacentHTML('beforeend',`<details class="admin-menu" id="cuModerationQueueDetails"><summary><span>Blocked-word review queue<span class="menu-hint">${rows.length} pending items awaiting review</span></span></summary><div class="admin-menu-body"><section class="panel"><div class="admin-section-head"><h3>Blocked-word review queue</h3><span>${rows.length} pending</span></div><p class="muted tiny">Only pending flags appear here. Dismissed or reviewed flags are removed from this queue; their records remain saved for moderation history. Content shown here was not published or delivered.</p><div class="moderation-queue">${rows.length?rows.map(ev=>`<article class="admin-card"><div class="compose-foot"><strong>${escapeHTML(ev.content_type.toUpperCase())} · ${escapeHTML(ev.status)}</strong><span class="muted tiny">${timeAgo(ev.created_at)}</span></div><p style="white-space:pre-wrap;overflow-wrap:anywhere">${escapeHTML(ev.content_text)}</p><div class="admin-meta">Categories: ${escapeHTML((ev.categories||[]).join(', ')||'blocked-word filter')} · Sender ID: ${escapeHTML(ev.actor_id||'account removed')}</div>${ev.media_url?`<p><a href="${escapeHTML(ev.media_url)}" target="_blank" rel="noopener noreferrer">Review flagged image</a></p>`:''}${ev.status==='pending'?`<div class="admin-actions"><button onclick="reviewModerationEvent('${ev.id}','reviewed')">Mark reviewed</button><button class="secondary" onclick="reviewModerationEvent('${ev.id}','dismissed')">Dismiss flag</button></div>`:`<div class="muted tiny">Reviewed ${ev.reviewed_at?timeAgo(ev.reviewed_at):'previously'}</div>`}</article>`).join(''):'<div class="admin-empty">No content has been blocked by the word filter yet.</div>'}${rows.length>=cuModerationQueueLimit?'<div class="admin-actions"><button type="button" class="secondary" onclick="loadMoreModerationQueue()">Load older flagged items</button></div>':''}</div></section></div></details>`);
}
async function reviewModerationEvent(id,status){
 if(!['reviewed','dismissed'].includes(status))return;
 const {error}=await db.from('content_moderation_events').update({status,reviewed_by:currentUser.id,reviewed_at:new Date().toISOString()}).eq('id',id);
 if(error){alert('Could not update moderation review: '+error.message);return}
 await renderAdmin();
}

async function renderModerationDepartmentWorkspace(append=false){
 const root=$('viewContent');
 const [postsRes,commentsRes,reportsRes]=await Promise.all([
  db.from('posts').select('id,author_id,body,image_url,media_type,created_at,profiles!posts_author_id_fkey(username,display_name)',{count:'exact'}).order('created_at',{ascending:false}).order('id',{ascending:true}).range(cuAdminListPages.posts*CU_ADMIN_LIST_PAGE_SIZE,(cuAdminListPages.posts+1)*CU_ADMIN_LIST_PAGE_SIZE-1),
  db.from('comments').select('id,post_id,author_id,body,created_at,profiles!comments_author_id_fkey(username,display_name)',{count:'exact'}).order('created_at',{ascending:false}).order('id',{ascending:true}).range(cuAdminListPages.comments*CU_ADMIN_LIST_PAGE_SIZE,(cuAdminListPages.comments+1)*CU_ADMIN_LIST_PAGE_SIZE-1),
  db.from('reports').select('id,reason,reason_category,details,target_excerpt,target_label,status,created_at,reporter_id,post_id,comment_id,message_id,reported_user_id,reporter:profiles!reports_reporter_id_fkey(username,display_name),reported_user:profiles!reports_reported_user_id_fkey(username,display_name)',{count:'exact'}).order('created_at',{ascending:false}).order('id',{ascending:true}).range(cuAdminListPages.reports*CU_ADMIN_LIST_PAGE_SIZE,(cuAdminListPages.reports+1)*CU_ADMIN_LIST_PAGE_SIZE-1)
 ]);
 for(const r of [postsRes,commentsRes,reportsRes])if(r.error)throw r.error;
 const posts=postsRes.data||[],comments=commentsRes.data||[],reports=reportsRes.data||[];
 const workspaceHtml=`<section class="panel admin-hero"><div class="admin-eyebrow">CircleUp community safety</div><h2>Moderation Department Workspace</h2><p>Review member reports, remove posts and comments that violate CircleUp rules, and document decisions. Account Enforcement handles temporary suspensions; permanent bans and email bans remain Owner-controlled.</p><div class="admin-actions"><button onclick="renderAdmin()">↻ Refresh workspace</button><span class="admin-badge">DEPARTMENT ACCESS</span></div></section>
 <div class="admin-stats"><div class="admin-stat"><div class="stat-label">Open reports</div><div class="stat-value">${reports.filter(r=>r.status==='open').length}</div><div class="stat-mark">Needs review</div></div><div class="admin-stat"><div class="stat-label">Recent posts</div><div class="stat-value">${posts.length}</div><div class="stat-mark">Review only when needed</div></div><div class="admin-stat"><div class="stat-label">Recent comments</div><div class="stat-value">${comments.length}</div><div class="stat-mark">Community safety</div></div></div>
 <div class="admin-tools"><input class="admin-search" id="modSearch" placeholder="Search reports, posts, and comments…"><button class="secondary" onclick="renderAdmin()">Refresh</button></div>
 <div class="admin-section-head"><h3>Reports queue</h3><span>${reports.length} reports</span></div><div id="modReports">${reports.length?reports.map(r=>`<article class="admin-card mod-filter-item" data-search="${escapeHTML(((r.reason||'')+' '+(r.details||'')+' '+(r.status||'')+' '+(r.reporter?.username||'')+' '+(r.reported_user?.username||'')).toLowerCase())}"><div class="compose-foot"><strong>Report · ${escapeHTML(r.status)}</strong><span class="muted tiny">${timeAgo(r.created_at)}</span></div><div class="admin-meta"><strong>Reported by:</strong> ${escapeHTML(r.reporter?.display_name||'Unknown member')} (@${escapeHTML(r.reporter?.username||'unknown')})</div><div class="admin-meta"><strong>Reported account:</strong> ${r.reported_user?`${escapeHTML(r.reported_user.display_name||'Member')} (@${escapeHTML(r.reported_user.username||'unknown')})`:'Not available'}</div><div class="admin-meta"><strong>Content:</strong> ${escapeHTML(r.target_label|| (r.post_id?'Post':r.comment_id?'Comment':r.message_id?'Message':'Account'))} · ${escapeHTML(r.post_id||r.comment_id||r.message_id||r.reported_user_id||'')}</div><p><strong>Reason:</strong> ${escapeHTML(r.reason_category||'Other')}</p><p style="white-space:pre-wrap">${escapeHTML(r.details||r.reason||'No details supplied')}</p><div class="admin-actions"><select id="status-${r.id}" style="max-width:190px"><option ${r.status==='open'?'selected':''}>open</option><option ${r.status==='reviewing'?'selected':''}>reviewing</option><option ${r.status==='resolved'?'selected':''}>resolved</option><option ${r.status==='dismissed'?'selected':''}>dismissed</option></select><button onclick="updateReport('${r.id}')">Save status</button><button class="secondary" onclick="addModerationNote('report','${r.id}')">Private note</button><button class="danger" onclick="adminDeleteReport('${r.id}')">Delete report</button></div></article>`).join(''):'<div class="admin-empty">No reports to review.</div>'}</div>
 <div class="admin-section-head"><h3>Post moderation</h3><span>${posts.length} recent posts</span></div><div id="modPosts">${posts.length?posts.map(p=>`<article class="admin-card mod-filter-item" data-search="${escapeHTML(((p.profiles?.display_name||'')+' '+(p.profiles?.username||'')+' '+(p.body||'')).toLowerCase())}"><div class="admin-card-main"><strong>${escapeHTML(p.profiles?.display_name||'Member')} <span class="muted">@${escapeHTML(p.profiles?.username||'member')}</span></strong><div class="admin-meta">${timeAgo(p.created_at)}</div><p>${escapeHTML(p.body||'Media post')}</p>${p.image_url?`<a href="${escapeHTML(p.image_url)}" target="_blank" rel="noopener">Open attached media</a>`:''}</div><div class="admin-actions"><button class="danger" onclick="adminDeletePost('${p.id}')">Remove post</button></div></article>`).join(''):'<div class="admin-empty">No posts found.</div>'}</div>
 <div class="admin-section-head"><h3>Comment moderation</h3><span>${comments.length} recent comments</span></div><div id="modComments">${comments.length?comments.map(c=>`<article class="admin-card mod-filter-item" data-search="${escapeHTML(((c.profiles?.display_name||'')+' '+(c.profiles?.username||'')+' '+c.body).toLowerCase())}"><div class="admin-card-main"><strong>${escapeHTML(c.profiles?.display_name||'Member')} <span class="muted">@${escapeHTML(c.profiles?.username||'member')}</span></strong><div class="admin-meta">${timeAgo(c.created_at)}</div><p>${escapeHTML(c.body)}</p></div><div class="admin-actions"><button class="danger" onclick="adminDeleteComment('${c.id}')">Remove comment</button></div></article>`).join(''):'<div class="admin-empty">No comments found.</div>'}</div>`;
 if(append)root.insertAdjacentHTML('beforeend',workspaceHtml);else root.innerHTML=workspaceHtml;
 adminInstallListPager(root,'modReports','reports',reportsRes.count??reports.length);adminInstallListPager(root,'modPosts','posts',postsRes.count??posts.length);adminInstallListPager(root,'modComments','comments',commentsRes.count??comments.length);
 const modSearch=$('modSearch');if(modSearch)modSearch.addEventListener('input',e=>{const q=e.target.value.trim().toLowerCase();root.querySelectorAll('.mod-filter-item').forEach(card=>card.classList.toggle('hidden',!String(card.dataset.search||'').includes(q)));});
 await renderModerationQueue();
}

function buildAdminCollapsibleMenus(root){
 const headingPair=(label,contentSelector)=>{
  const h=[...root.querySelectorAll('.admin-section-head h3')].find(x=>x.textContent.trim().toLowerCase()===label.toLowerCase());
  if(!h)return [];
  const head=h.parentElement,content=head.nextElementSibling;
  return content&&(!contentSelector||content.matches(contentSelector))?[head,content]:[];
 };
 const sectionByHeading=(label)=>[...root.querySelectorAll('section.panel')].find(sec=>sec.querySelector('.admin-section-head h3')?.textContent.trim().toLowerCase()===label.toLowerCase());
 const byId=(id)=>root.querySelector('#'+id)?.closest('section.panel');
 const groups=[
  {title:'Members & access',hint:'Email bans, staff roles, member accounts and feature restrictions',nodes:[byId('banEmailInput'),...headingPair('Member accounts','#adminUsers')]},
  {title:'Security & system controls',hint:'Emergency lockdown, risk flags, deleted posts, activity history and message archive',nodes:[byId('lockdownStatus'),byId('adminRiskFlags'),byId('adminDeletedPosts'),byId('adminActivityLog'),byId('messageArchiveSearch')]},
  {title:'Content moderation',hint:'Review and manage posts, comments, reports, stories and polls',nodes:[...headingPair('Post moderation','#adminPosts'),...headingPair('Comment moderation','#adminComments'),...headingPair('Reports queue','#adminReports'),...headingPair('Stories moderation','#adminStories'),...headingPair('Polls and voting','#adminPolls')]}
 ];
 for(const group of groups){
  const nodes=[...new Set(group.nodes.filter(Boolean))].filter(n=>n.isConnected).sort((a,b)=>a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1);
  if(!nodes.length)continue;
  const details=document.createElement('details');details.className='admin-menu';
  const summary=document.createElement('summary');
  summary.innerHTML=`<span>${group.title}<span class="menu-hint">${group.hint}</span></span>`;
  const body=document.createElement('div');body.className='admin-menu-body';
  details.append(summary,body);nodes[0].before(details);nodes.forEach(n=>body.appendChild(n));
 }
}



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
 if(error){if(notice)notice.textContent=error.message;return}if(!data?.success){if(notice)notice.textContent='The task was not saved.';return}await renderStaffPortal();
}
async function staffUpdateTask(id){
 const status=$('staffTaskStatus-'+id)?.value;if(!status)return;
 const {data,error}=await db.rpc('circleup_staff_task_update',{p_task_id:id,p_status:status,p_note:null});
 if(error){alert('Could not update task: '+error.message);return}if(!data?.success){alert('The task update was not confirmed.');return}await renderStaffPortal();
}

let cuStaffChatTarget = null;
let cuStaffMessengerOwnerMode = false;
let cuStaffMessageLimit = 500;
async function loadOlderStaffMessages(){cuStaffMessageLimit+=500;const panel=document.getElementById('cuStaffMessenger'),root=cuStaffMessengerOwnerMode?panel?.closest('.cu-command-pane'):document.getElementById('viewContent');if(!root)return;try{await renderStaffMessenger(root,null,cuStaffMessengerOwnerMode);const thread=document.getElementById('cuStaffMessageThread');if(thread)thread.scrollTop=0;}catch(error){console.error(error);const status=document.getElementById('cuStaffMessageStatus');if(status)status.textContent=error.message||'Could not load older messages.';}}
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
}
function refreshStaffMessenger(){if(cuStaffMessengerOwnerMode){const panel=document.getElementById('cuStaffMessenger');const root=panel?.closest('.cu-command-pane');if(!root){console.warn('Staff messenger is not mounted in an Owner workspace pane.');return;}renderStaffMessenger(root,null,true).catch(e=>{console.error(e);const status=document.getElementById('cuStaffMessageStatus');if(status)status.textContent=e.message||'Could not refresh staff messages.';});}else{renderStaffPortal().catch(e=>alert(e.message||'Could not refresh staff portal.'));}}
function openStaffChat(userId){cuStaffChatTarget=userId;refreshStaffMessenger();}
async function sendStaffMessage(event,receiverId){
 event.preventDefault();const field=document.getElementById('cuStaffMessageBody'),status=document.getElementById('cuStaffMessageStatus');const body=field?.value?.trim()||'';
 if(!body)return;if(status)status.textContent='Sending…';
 try{
  const {data,error}=await db.rpc('circleup_staff_send_message',{p_receiver_id:receiverId,p_body:body});
  if(error)throw error;if(!data?.success)throw new Error('The message was not confirmed as saved.');
  cuStaffChatTarget=receiverId;
  if(cuStaffMessengerOwnerMode){const panel=document.getElementById('cuStaffMessenger');const root=panel?.closest('.cu-command-pane');if(!root)throw new Error('The staff messenger workspace is unavailable.');await renderStaffMessenger(root,null,true);}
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
function refreshStaffDepartmentChats(){const panel=document.getElementById('cuStaffDepartmentChats');const root=cuStaffGroupOwnerMode?panel?.closest('.cu-command-pane'):document.getElementById('viewContent');if(!root){console.warn('Department chat workspace is not mounted.');return Promise.resolve();}return renderStaffDepartmentChats(root,cuStaffGroupAssignment,cuStaffGroupOwnerMode).catch(e=>{console.error('Could not refresh department group chat:',e);const status=document.getElementById('cuStaffDepartmentChatStatus');if(status)status.textContent=e.message||'Could not refresh department messages.';});}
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
  const position=cuStaffGroupOwnerMode?'Owner':String(cuStaffGroupAssignment?.position||'staff member').replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
  const {error}=await db.from('circleup_staff_department_messages').insert({department:cuStaffGroupDepartment,sender_id:currentUser.id,sender_name:myProfile?.display_name||'Staff member',sender_job:position,body});
  if(error)throw error;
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

async function adminGiftEasterEggs(){
 const target=$('adminEasterEggTarget')?.value,amount=Number($('adminEasterEggAmount')?.value),note=$('adminEasterEggNote')?.value?.trim()||'',status=$('adminEasterEggStatus'),btn=$('adminEasterEggSubmit');
 if(!target){if(status)status.textContent='Choose a member first.';return}
 if(!Number.isInteger(amount)||amount<1||amount>100000){if(status)status.textContent='Enter a whole number from 1 to 100,000.';return}
 const targetLabel=$('adminEasterEggTarget')?.selectedOptions?.[0]?.textContent||'this member';
 if(!confirm(`Give ${amount.toLocaleString()} Easter egg points to ${targetLabel}? This adds to their existing Easter Egg wallet.`))return;
 if(btn){btn.disabled=true;btn.textContent='Sending gift…'}if(status)status.textContent='Adding Easter eggs to the member wallet…';
 try{
  const {data,error}=await db.rpc('circleup_admin_gift_easter_eggs',{p_target_user_id:target,p_amount:amount,p_note:note||null});
  if(error)throw error;
  if(!data?.success)throw new Error('The Easter egg gift was not completed.');
  if(status)status.textContent=`Gift sent! Added ${amount.toLocaleString()} Easter eggs. New balance: ${Number(data.eggs||0).toLocaleString()} 🥚.`;
  $('adminEasterEggAmount').value='';$('adminEasterEggNote').value='';
 }catch(e){if(status)status.textContent=e.message||'Could not gift Easter eggs.'}
 finally{if(btn){btn.disabled=false;btn.textContent='🥚 Give Easter eggs'}}
}

async function adminGiftHalloweenCandy(){
 const target=$('adminHalloweenCandyTarget')?.value,amount=Number($('adminHalloweenCandyAmount')?.value),note=$('adminHalloweenCandyNote')?.value?.trim()||'',status=$('adminHalloweenCandyStatus'),btn=$('adminHalloweenCandySubmit');
 if(!target){if(status)status.textContent='Choose a member first.';return}
 if(!Number.isInteger(amount)||amount<1||amount>100000){if(status)status.textContent='Enter a whole number from 1 to 100,000.';return}
 const targetLabel=$('adminHalloweenCandyTarget')?.selectedOptions?.[0]?.textContent||'this member';
 if(!confirm(`Give ${amount.toLocaleString()} Halloween candy to ${targetLabel}? This adds to their saved candy balance.`))return;
 if(btn){btn.disabled=true;btn.textContent='Sending candy…'}if(status)status.textContent='Adding candy to the member wallet…';
 try{const {data,error}=await db.rpc('circleup_admin_gift_halloween_candy',{p_target_user_id:target,p_amount:amount,p_note:note||null});if(error)throw error;if(!data?.success)throw new Error('The candy gift was not completed.');if(status)status.textContent=`Gift sent! Added ${amount.toLocaleString()} candy. New balance: ${Number(data.candy||0).toLocaleString()} 🍬.`;$('adminHalloweenCandyAmount').value='';$('adminHalloweenCandyNote').value='';}
 catch(e){if(status)status.textContent=e.message||'Could not gift Halloween candy.'}
 finally{if(btn){btn.disabled=false;btn.textContent='🎃 Give candy'}}
}


const ADMIN_TAB_IDS=['overview','communications','people','moderation','security','rewards','seasonal','analytics'];
const ADMIN_TAB_LABELS={overview:'Command center',communications:'Communications',people:'People & staff',moderation:'Content review',security:'Trust & security',rewards:'Rewards',seasonal:'Events & seasonal',analytics:'Analytics'};
const ADMIN_TAB_META={
 overview:{icon:'⌂',eyebrow:'OPERATIONS',description:'Your central view of CircleUp operations and priority actions.'},
 communications:{icon:'✉',eyebrow:'OFFICIAL CHANNELS',description:'Publish official announcements and manage the CircleUp Administration inbox.'},
 people:{icon:'♙',eyebrow:'PEOPLE OPERATIONS',description:'Manage member accounts, staff appointments, access, and enforcement workflows.'},
 moderation:{icon:'◈',eyebrow:'COMMUNITY STANDARDS',description:'Review reported content and manage posts, comments, stories, polls, and blocked words.'},
 security:{icon:'⬡',eyebrow:'TRUST & SECURITY',description:'Review appeals, verification, account risks, audit history, and emergency controls.'},
 rewards:{icon:'✦',eyebrow:'MEMBER EXPERIENCE',description:'Manage Snowflakes, achievement catalogs, badges, and titles.'},
 seasonal:{icon:'❄',eyebrow:'EVENT OPERATIONS',description:'Configure seasonal themes, shops, holiday activities, and event controls.'},
 analytics:{icon:'▥',eyebrow:'COMMUNITY INSIGHTS',description:'Review activity trends and community health metrics.'}
};
let activeAdminTab=(()=>{try{const saved=sessionStorage.getItem('cuOwnerAdminTab');return ADMIN_TAB_IDS.includes(saved)?saved:'overview'}catch(_){return 'overview'}})();
const CU_ADMIN_LIST_PAGE_SIZE=40;
const cuAdminListPages={users:0,posts:0,comments:0,reports:0,stories:0,polls:0};
async function fetchAllAdminMemberDirectory(){
 const all=[];let from=0;const pageSize=1000;
 while(true){
  const {data,error}=await db.from('profiles').select('id,username,display_name,created_at').neq('username','circleupo').order('created_at',{ascending:false}).order('id',{ascending:true}).range(from,from+pageSize-1);
  if(error)throw error;
  const rows=data||[];all.push(...rows);if(rows.length<pageSize)break;from+=pageSize;
 }
 return {data:all,error:null};
}
async function fetchAllAdminPollVotes(){
 const all=[];let from=0;const pageSize=1000;
 while(true){
  const {data,error}=await db.from('poll_votes').select('poll_id,user_id,option_index').order('poll_id',{ascending:true}).order('user_id',{ascending:true}).range(from,from+pageSize-1);
  if(error)throw error;
  const rows=data||[];all.push(...rows);if(rows.length<pageSize)break;from+=pageSize;
 }
 return {data:all,error:null};
}

function adminSetListPage(key,delta){
 if(!Object.prototype.hasOwnProperty.call(cuAdminListPages,key))return;
 cuAdminListPages[key]=Math.max(0,cuAdminListPages[key]+delta);
 renderAdmin().catch(error=>console.error('Could not change admin list page:',error));
}
function adminInstallListPager(root,id,key,total){
 const list=root.querySelector('#'+id);if(!list)return;
 const pageSize=CU_ADMIN_LIST_PAGE_SIZE,pages=Math.max(1,Math.ceil(total/pageSize));
 if(cuAdminListPages[key]>=pages)cuAdminListPages[key]=pages-1;
 const page=cuAdminListPages[key];
 const pager=document.createElement('div');pager.className='cu-admin-pager';pager.setAttribute('aria-label',key+' pagination');
 pager.innerHTML=`<span>Page ${page+1} of ${pages} · ${Number(total).toLocaleString()} total records</span><div class="admin-actions"><button type="button" class="secondary small" ${page===0?'disabled':''} onclick="adminSetListPage('${key}',-1)">Previous</button><button type="button" class="secondary small" ${page>=pages-1?'disabled':''} onclick="adminSetListPage('${key}',1)">Next</button></div>`;
 list.append(pager);
}

function adminSectionForNode(el){
 const id=(el.id||'').toLowerCase();
 const heading=(el.querySelector('h1,h2,h3,h4,summary')?.textContent||el.getAttribute('aria-label')||'').replace(/\s+/g,' ').trim().toLowerCase();
 const text=(id+' '+heading+' '+(el.className?.toString()||'')).toLowerCase();
 const has=(...words)=>words.some(w=>text.includes(w));
 if(has('officialpostcomposer','officialinboxpanel','official account','official circleup announcements','official inbox'))return 'communications';
 if(has('adminusers','banemail','staff','cu-staff','restriction','member accounts','email bans','members & access','feature access','appointments','department group','workbench','task board'))return 'people';
 if(has('adminposts','admincomments','adminreports','adminstories','adminpolls','moderation','blocked-word','reports queue','content review','post moderation','comment moderation','stories moderation','polls and voting'))return 'moderation';
 if(has('lockdown','security','risk flag','deleted post','activitylog','activity & ban history','messagearchive','message archive','appeal','verification','enforcement history'))return 'security';
 if(has('snowflake','achievement','badge','title','catalog','seasonal badge','custom earnable'))return 'rewards';
 if(has('holiday','winter','christmas','easter','halloween','seasonal shop','whole-app holiday','holiday theme','trick-or-treat'))return 'seasonal';
 if(has('analytics','community activity','daily analytics'))return 'analytics';
 if(el.classList.contains('admin-hero')||el.classList.contains('admin-stats')||el.classList.contains('admin-tools')||has('command center','community command'))return 'overview';
 if(el.tagName==='DETAILS'){
  const summary=el.querySelector(':scope > summary')?.textContent.toLowerCase()||'';
  if(/appeal|verification|security|risk|archive|activity/.test(summary))return 'security';
  if(/staff|member|access|ban/.test(summary))return 'people';
  if(/moderation|report|content|blocked/.test(summary))return 'moderation';
  if(/reward|achievement|badge|title|snowflake/.test(summary))return 'rewards';
  if(/season|holiday|christmas|winter|halloween/.test(summary))return 'seasonal';
  if(/analytics|activity/.test(summary))return 'analytics';
 }
 return 'overview';
}
function buildAdminTabs(root){
 if(!root||root.querySelector('.cu-command-center'))return;
 const original=[...root.children].filter(node=>node.nodeType===1);
 const panes={};
 const shell=document.createElement('div');shell.className='cu-command-center';
 const rail=document.createElement('aside');rail.className='cu-command-rail';
 rail.innerHTML=`<div class="cu-command-brand"><span class="cu-command-mark">C</span><span><b>CircleUp</b><small>ADMINISTRATION</small></span></div><div class="cu-command-identity"><span class="cu-command-avatar">O</span><span><b>Owner workspace</b><small>Protected controls</small></span><i aria-label="Admin tools"></i></div><div class="cu-command-nav-label">WORKSPACES</div>`;
 const nav=document.createElement('nav');nav.className='cu-command-nav';nav.setAttribute('aria-label','Administration workspaces');nav.setAttribute('role','tablist');
 ADMIN_TAB_IDS.forEach(id=>{
  const selected=id===activeAdminTab;
  const b=document.createElement('button');b.type='button';b.className='cu-command-nav-item'+(selected?' active':'');b.dataset.adminTab=id;b.id='cu-command-tab-'+id;b.setAttribute('role','tab');b.setAttribute('aria-controls','cu-command-pane-'+id);b.setAttribute('aria-selected',selected?'true':'false');b.tabIndex=selected?0:-1;
  b.innerHTML=`<span class="cu-command-icon" aria-hidden="true">${ADMIN_TAB_META[id].icon}</span><span class="cu-command-nav-text"><b>${ADMIN_TAB_LABELS[id]}</b><small>${ADMIN_TAB_META[id].eyebrow}</small></span><span class="cu-command-arrow">›</span>`;nav.appendChild(b);
  const pane=document.createElement('section');pane.className='cu-command-pane';pane.id='cu-command-pane-'+id;pane.dataset.adminPane=id;pane.setAttribute('role','tabpanel');pane.setAttribute('aria-labelledby',b.id);pane.hidden=true;panes[id]=pane;
 });
 rail.appendChild(nav);rail.insertAdjacentHTML('beforeend',`<div class="cu-command-rail-foot"><span class="cu-command-foot-dot"></span><span><b>Secure workspace</b><small>Server-checked actions</small></span></div>`);
 const work=document.createElement('div');work.className='cu-command-work';
 const head=document.createElement('header');head.className='cu-command-header';
 head.innerHTML=`<div class="cu-command-heading"><div class="cu-command-crumb">CIRCLEUP <span>/</span> ADMINISTRATION <span>/</span> <b id="cuCommandEyebrow">${ADMIN_TAB_META[activeAdminTab].eyebrow}</b></div><h1 id="cuCommandTitle">${ADMIN_TAB_LABELS[activeAdminTab]}</h1><p id="cuCommandDescription">${ADMIN_TAB_META[activeAdminTab].description}</p></div><div class="cu-command-header-actions"><span class="cu-command-session"><i></i> ADMIN SESSION</span><button type="button" class="cu-command-refresh" id="cuCommandRefresh"><span>↻</span> Refresh</button></div>`;
 const body=document.createElement('div');body.className='cu-command-body';
 ADMIN_TAB_IDS.forEach(id=>body.appendChild(panes[id]));work.append(head,body);shell.append(rail,work);root.replaceChildren(shell);
 original.forEach(node=>panes[adminSectionForNode(node)].appendChild(node));
 const activate=(id,focus=false)=>{
  if(!ADMIN_TAB_IDS.includes(id))return;
  activeAdminTab=id;try{sessionStorage.setItem('cuOwnerAdminTab',id)}catch(_){}
  ADMIN_TAB_IDS.forEach(key=>{const on=key===id;panes[key].hidden=!on;const b=nav.querySelector(`[data-admin-tab="${key}"]`);b.classList.toggle('active',on);b.setAttribute('aria-selected',on?'true':'false');b.tabIndex=on?0:-1;});
  head.querySelector('#cuCommandEyebrow').textContent=ADMIN_TAB_META[id].eyebrow;head.querySelector('#cuCommandTitle').textContent=ADMIN_TAB_LABELS[id];head.querySelector('#cuCommandDescription').textContent=ADMIN_TAB_META[id].description;
  if(focus)nav.querySelector(`[data-admin-tab="${id}"]`)?.focus();
 };
 nav.addEventListener('click',e=>{const b=e.target.closest('[data-admin-tab]');if(!b)return;e.preventDefault();activate(b.dataset.adminTab)});
 nav.addEventListener('keydown',e=>{const keys=['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'];if(!keys.includes(e.key))return;const buttons=[...nav.querySelectorAll('[data-admin-tab]')];const i=buttons.indexOf(document.activeElement);if(i<0)return;let n=i;if(e.key==='ArrowDown'||e.key==='ArrowRight')n=(i+1)%buttons.length;if(e.key==='ArrowUp'||e.key==='ArrowLeft')n=(i-1+buttons.length)%buttons.length;if(e.key==='Home')n=0;if(e.key==='End')n=buttons.length-1;e.preventDefault();activate(buttons[n].dataset.adminTab,true)});
 head.querySelector('#cuCommandRefresh').addEventListener('click',e=>{e.preventDefault();renderAdmin().catch(err=>console.error('Admin refresh failed',err))});
 activate(activeAdminTab);
 root.dataset.commandCenterReady='true';
}
function installOwnerDashboardInteractionGuard(root){
 if(!root||root.dataset.ownerInteractionGuard==='true')return;
 root.dataset.ownerInteractionGuard='true';
 // Prevent accidental browser navigation while preserving each control's
 // inline handler, delegated listener, and normal event propagation.
 root.addEventListener('submit',event=>{
  if(event.target instanceof HTMLFormElement&&event.target.closest('.cu-command-center'))event.preventDefault();
 },true);
}
let adminRenderPromise=null,adminRenderPromiseSequence=null;
async function renderAdmin(viewSequence=viewRenderSequence){
 if(adminRenderPromise){
  if(adminRenderPromiseSequence===viewSequence)return adminRenderPromise;
  try{await adminRenderPromise}catch(_){}
  if(viewSequence!==viewRenderSequence||currentView!=='admin')return;
 }
 adminRenderPromiseSequence=viewSequence;
 const thisRender=(async()=>{
  try{if(viewSequence!==viewRenderSequence||currentView!=='admin')return;await renderAdminImpl(viewSequence);}
  catch(error){
   console.error('CircleUp admin dashboard failed to load:',error);
   if(viewSequence!==viewRenderSequence||currentView!=='admin')return;
   const root=$('viewContent');
   if(root){
    const message=escapeHTML(error?.message||'An unexpected error occurred while loading the dashboard.');
    root.innerHTML=`<section class="panel" role="alert" style="max-width:850px;margin:24px auto;border:1px solid rgba(240,110,110,.45)"><div class="admin-eyebrow">Dashboard loading error</div><h2>Some admin data could not be loaded</h2><p>The dashboard stopped because a required request failed. Your existing data has not been deleted. Check your connection and permissions, then retry.</p><p class="notice error" style="white-space:pre-wrap;overflow-wrap:anywhere">${message}</p><div class="admin-actions"><button type="button" onclick="renderAdmin()">Retry dashboard</button><button type="button" class="secondary" onclick="renderStaffPortal()">Open staff portal</button></div></section>`;
   }
  }
 })();
 adminRenderPromise=thisRender.finally(()=>{if(adminRenderPromiseSequence===viewSequence){adminRenderPromise=null;adminRenderPromiseSequence=null;}});
 return adminRenderPromise;
}
async function renderAdminImpl(viewSequence=viewRenderSequence){
 if(viewSequence!==viewRenderSequence||currentView!=='admin')return;
 const root=$('viewContent');
 const {data:role,error:roleError}=await db.from('admin_roles').select('role').eq('user_id',currentUser.id).maybeSingle();
 if(roleError)throw roleError;
 if(viewSequence!==viewRenderSequence||currentView!=='admin')return;
 if(role?.role!=='admin'){await renderStaffPortal();return}
 const [usersRes,postsRes,commentsRes,reportsRes,storiesRes,pollsRes,votesRes,openReportsRes,memberDirectoryRes]=await Promise.all([
  db.from('profiles').select('id,username,display_name,bio,avatar_url,created_at,account_suspended,suspension_reason,suspended_until',{count:'exact'}).neq('username','circleupo').order('created_at',{ascending:false}).order('id',{ascending:true}).range(cuAdminListPages.users*CU_ADMIN_LIST_PAGE_SIZE,(cuAdminListPages.users+1)*CU_ADMIN_LIST_PAGE_SIZE-1),
  db.from('posts').select('id,author_id,body,image_url,media_type,created_at,profiles!posts_author_id_fkey(username,display_name)',{count:'exact'}).order('created_at',{ascending:false}).order('id',{ascending:true}).range(cuAdminListPages.posts*CU_ADMIN_LIST_PAGE_SIZE,(cuAdminListPages.posts+1)*CU_ADMIN_LIST_PAGE_SIZE-1),
  db.from('comments').select('id,post_id,author_id,body,created_at,profiles!comments_author_id_fkey(username,display_name)',{count:'exact'}).order('created_at',{ascending:false}).order('id',{ascending:true}).range(cuAdminListPages.comments*CU_ADMIN_LIST_PAGE_SIZE,(cuAdminListPages.comments+1)*CU_ADMIN_LIST_PAGE_SIZE-1),
  db.from('reports').select('id,reason,reason_category,details,target_excerpt,target_label,status,created_at,reporter_id,post_id,comment_id,message_id,reported_user_id,reporter:profiles!reports_reporter_id_fkey(username,display_name),reported_user:profiles!reports_reported_user_id_fkey(username,display_name)',{count:'exact'}).order('created_at',{ascending:false}).order('id',{ascending:true}).range(cuAdminListPages.reports*CU_ADMIN_LIST_PAGE_SIZE,(cuAdminListPages.reports+1)*CU_ADMIN_LIST_PAGE_SIZE-1),
  db.from('stories').select('id,user_id,media_url,media_type,caption,created_at,expires_at,profiles!stories_user_id_fkey(username,display_name)',{count:'exact'}).order('created_at',{ascending:false}).order('id',{ascending:true}).range(cuAdminListPages.stories*CU_ADMIN_LIST_PAGE_SIZE,(cuAdminListPages.stories+1)*CU_ADMIN_LIST_PAGE_SIZE-1),
  db.from('polls').select('id,creator_id,question,options,created_at,expires_at,profiles!polls_creator_id_fkey(username,display_name)',{count:'exact'}).order('created_at',{ascending:false}).order('id',{ascending:true}).range(cuAdminListPages.polls*CU_ADMIN_LIST_PAGE_SIZE,(cuAdminListPages.polls+1)*CU_ADMIN_LIST_PAGE_SIZE-1),
  fetchAllAdminPollVotes(),
  db.from('reports').select('id',{count:'exact',head:true}).eq('status','open'),
  fetchAllAdminMemberDirectory()
 ]);
 for(const r of [usersRes,postsRes,commentsRes,reportsRes,storiesRes,pollsRes,votesRes,openReportsRes,memberDirectoryRes])if(r.error)throw r.error;
 if(viewSequence!==viewRenderSequence||currentView!=='admin')return;
 const pageTotals={users:usersRes.count??usersRes.data?.length??0,posts:postsRes.count??postsRes.data?.length??0,comments:commentsRes.count??commentsRes.data?.length??0,reports:reportsRes.count??reportsRes.data?.length??0,stories:storiesRes.count??storiesRes.data?.length??0,polls:pollsRes.count??pollsRes.data?.length??0};
 let correctedPage=false;for(const [key,total] of Object.entries(pageTotals)){const last=Math.max(0,Math.ceil(total/CU_ADMIN_LIST_PAGE_SIZE)-1);if(cuAdminListPages[key]>last){cuAdminListPages[key]=last;correctedPage=true;}}
 if(correctedPage){if(viewSequence===viewRenderSequence&&currentView==='admin')return renderAdminImpl(viewSequence);return;}

 const users=(usersRes.data||[]),memberDirectory=(memberDirectoryRes.data||[]),posts=postsRes.data||[],comments=commentsRes.data||[],reports=reportsRes.data||[],stories=storiesRes.data||[],polls=pollsRes.data||[],pollVotes=votesRes.data||[];
 window.circleUpAdminReports=reports;
 const {data:emailResult,error:emailError}=await db.functions.invoke('circleup-admin-account',{body:{action:'list-user-emails'}});
 if(viewSequence!==viewRenderSequence||currentView!=='admin')return;
 const adminEmails=emailResult?.emails||{};
 const {data:roleRows,error:rolesError}=await db.from('admin_roles').select('user_id,role,permissions');
 if(rolesError)throw rolesError;
 const rolesByUser=Object.fromEntries((roleRows||[]).map(x=>[x.user_id,x.role]));const permissionsByUser=Object.fromEntries((roleRows||[]).map(x=>[x.user_id,x.permissions||{}]));
 const {data:restrictionRows,error:restrictionError}=await db.from('member_feature_restrictions').select('*');
 if(restrictionError)throw restrictionError;
 const restrictionsByUser=Object.fromEntries((restrictionRows||[]).map(x=>[x.user_id,x]));
 const {data:seasonalCatalog,error:seasonalCatalogError}=await db.from('circleup_achievement_catalog').select('*').eq('is_seasonal',true).order('sort_order').order('name');
 if(seasonalCatalogError)throw seasonalCatalogError;
 window.circleUpSeasonalCatalog=seasonalCatalog||[];
 const {data:adminOnlyCatalog,error:adminOnlyCatalogError}=await db.from('circleup_achievement_catalog').select('*').eq('admin_only',true).order('sort_order').order('name');
 if(adminOnlyCatalogError)throw adminOnlyCatalogError;
 window.circleUpAdminOnlyCatalog=adminOnlyCatalog||[];
 const {data:customTitleCatalog,error:customTitleCatalogError}=await db.from('circleup_achievement_catalog').select('*').eq('is_title',true).eq('is_seasonal',false).eq('admin_only',false).order('sort_order').order('name');
 if(customTitleCatalogError)throw customTitleCatalogError;
 window.circleUpAchievementCatalog=customTitleCatalog||[];
 window.circleUpAdminProfiles=memberDirectory; const isCurrentlySuspended=u=>Boolean(u.account_suspended&&(!u.suspended_until||new Date(u.suspended_until).getTime()>Date.now())); const suspended=users.filter(isCurrentlySuspended).length,openReports=openReportsRes.count??reports.filter(r=>r.status==='open').length,openPolls=polls.filter(p=>new Date(p.expires_at)>new Date()).length;
 root.innerHTML=`
 <section class="panel admin-hero"><div class="admin-eyebrow">CircleUp control center / administrator</div><h2>Community command</h2><p>Manage member accounts, edit or remove any post or comment, and review reports from one place. Changes are checked by Supabase permissions.</p><div class="admin-actions"><button onclick="renderAdmin()">↻ Refresh dashboard</button><span class="admin-badge">ADMIN ACCESS VERIFIED</span></div></section>
 <section class="panel" style="margin:16px 0;border-color:rgba(39,190,218,.55);background:linear-gradient(135deg,rgba(20,72,82,.28),rgba(8,25,43,.55))" id="officialPostComposer">
  <div class="admin-section-head"><h3>Official CircleUp announcements</h3><span>Published as @circleupo</span></div>
  <p>Write an announcement here and it will appear in the community feed from the separate verified <strong>CircleUp Administration</strong> profile. Your personal account remains a normal member profile. The official profile has no public login.</p>
  <textarea id="officialPostBody" maxlength="10000" placeholder="Write an official CircleUp announcement…" style="width:100%;min-height:120px"></textarea>
  <div class="admin-actions" style="margin-top:10px"><button id="officialPostSubmit" onclick="adminPublishOfficialPost()">Publish as CircleUp Administration</button></div>
  <div id="officialPostNotice" class="admin-meta" role="status" aria-live="polite" style="margin-top:8px"></div>
 </section>
 <section class="panel" id="officialInboxPanel" style="margin:16px 0;border-color:rgba(39,190,218,.45)"><div class="admin-section-head"><h3>Official account inbox</h3><span>Private messages to @circleupo</span></div><p class="admin-meta">Members can message CircleUp Administration. Replies sent here appear from the official account, not your personal profile.</p><div class="admin-actions"><button class="secondary small" onclick="adminLoadOfficialInbox()">Refresh inbox</button></div><div class="admin-card" style="margin-top:12px"><h4 style="margin:0 0 8px">Start a new conversation</h4><p class="admin-meta">Choose a member and send them a private message as CircleUp Administration.</p><label for="officialNewMessageRecipient">Member</label><select id="officialNewMessageRecipient" style="width:100%;margin:6px 0 10px"><option value="">Loading members…</option></select><textarea id="officialNewMessageBody" maxlength="4000" placeholder="Write a message as CircleUp Administration…" style="width:100%;min-height:90px"></textarea><div class="admin-actions"><button id="officialNewMessageSend" onclick="adminSendOfficialNewMessage()">Send official message</button></div><div id="officialNewMessageNotice" class="admin-meta" role="status" aria-live="polite"></div></div><div id="officialInboxThreads" style="margin-top:12px">Loading official messages…</div><div id="officialInboxThread" style="margin-top:12px"></div></section>
 <section class="panel" style="margin:16px 0;border-color:rgba(39,190,218,.42)"><div class="admin-section-head"><h3>Seasonal badge &amp; title control</h3><span>Admin-only · ${window.circleUpSeasonalCatalog.length} seasonal items</span></div><p>Create limited-time badges or titles, set their availability window, choose how members unlock them, and retire or reactivate them. Admin accounts automatically unlock every catalog item, including future seasonal releases.</p><div class="admin-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px"><label>Display name<input id="seasonName" maxlength="40" placeholder="Frostline" /></label><label>Fallback icon / symbol<input id="seasonIcon" maxlength="8" value="✦" /></label><label style="grid-column:1/-1">Upload symbol image<input id="seasonSymbolFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" /><small class="muted">PNG, JPG, WebP, or GIF · max 5 MB</small></label><label>Type<select id="seasonIsTitle"><option value="false">Badge</option><option value="true">Title</option></select></label><label>Rarity<select id="seasonRarity"><option value="standard">Standard</option><option value="rare">Rare</option><option value="epic">Epic</option><option value="legendary">Legendary</option></select></label><label>Unlock requirement<select id="seasonRequirement"><option value="posts">Publish posts</option><option value="comments">Write comments</option><option value="reels">Publish Reels</option><option value="polls">Create polls</option><option value="allrounder">Use all four content types</option></select></label><label>Required amount<input id="seasonRequirementCount" type="number" min="1" max="500" value="5" /></label><label>Starts<input id="seasonStart" type="datetime-local" /></label><label>Ends<input id="seasonEnd" type="datetime-local" /></label><label style="grid-column:1/-1">Description<input id="seasonDescription" maxlength="140" placeholder="A limited seasonal achievement." /></label></div><div class="admin-actions" style="margin-top:12px"><button onclick="adminCreateSeasonalAchievement()">＋ Create seasonal item</button><span class="muted tiny">Dates use your browser's local time. Choose an image file from your device to upload a custom symbol.</span></div><div id="seasonalAchievementList" style="margin-top:14px">${window.circleUpSeasonalCatalog.length?window.circleUpSeasonalCatalog.map(a=>`<article class="admin-card" style="margin:8px 0"><div class="admin-card-head"><div class="cu-achievement-icon">${achievementSymbolHTML(a,40)}</div><div class="admin-card-main"><strong>${escapeHTML(a.name)} ${a.is_title?'· TITLE':'· BADGE'}</strong><div class="admin-meta">${escapeHTML(a.rarity)} · ${escapeHTML(a.requirement_key)} × ${a.requirement_count} · ${a.is_active?'ACTIVE':'RETIRED'}</div><div class="admin-meta">${a.season_start_at?new Date(a.season_start_at).toLocaleString():'No start'} → ${a.season_end_at?new Date(a.season_end_at).toLocaleString():'No end'}</div></div></div><div class="admin-actions"><button class="secondary small" onclick="adminEditSeasonalAchievement('${escapeHTML(a.code)}')">Edit details / dates</button><label class="secondary small" style="display:inline-flex;align-items:center;gap:6px;cursor:pointer">Upload symbol<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" style="display:none" onchange="adminReplaceAchievementSymbol('${escapeHTML(a.code)}',this)"></label><button class="${a.is_active?'danger':'secondary'} small" onclick="adminToggleSeasonalAchievement('${escapeHTML(a.code)}',${!a.is_active})">${a.is_active?'Retire':'Reactivate'}</button><button class="danger small" onclick="adminDeleteAchievement('${escapeHTML(a.code)}','seasonal')">Delete</button></div></article>`).join(''):'<div class="admin-empty">No seasonal badges or titles yet. Create the first one above.</div>'}</div></section>
 <section class="panel" style="margin:16px 0;border-color:rgba(54,190,190,.45)" id="adminCustomTitlesPanel"><div class="admin-section-head"><h3>Custom earnable titles</h3><span>Members unlock through activity</span></div><p>Create permanent titles that members can earn automatically by completing a requirement. These are separate from seasonal titles and admin-only awards.</p><div class="admin-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px"><label>Title name<input id="customTitleName" maxlength="40" placeholder="Community Legend" /></label><label>Fallback icon / symbol<input id="customTitleIcon" maxlength="8" value="✦" /></label><label style="grid-column:1/-1">Upload title image<input id="customTitleSymbolFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" /><small class="muted">PNG, JPG, WebP, or GIF · max 5 MB</small></label><label>Rarity<select id="customTitleRarity"><option value="standard">Standard</option><option value="rare">Rare</option><option value="epic">Epic</option><option value="legendary">Legendary</option></select></label><label>Unlock requirement<select id="customTitleRequirement"><option value="posts">Publish posts</option><option value="comments">Write comments</option><option value="reels">Publish Reels</option><option value="polls">Create polls</option><option value="allrounder">Use all four content types</option></select></label><label>Required amount<input id="customTitleCount" type="number" min="1" max="500" value="10" /></label><label style="grid-column:1/-1">Description<input id="customTitleDescription" maxlength="140" placeholder="A title earned through community participation." /></label></div><div class="admin-actions" style="margin-top:10px"><button onclick="adminCreateEarnableTitle()">＋ Create earnable title</button></div><div id="customTitleList" style="margin-top:12px">${(window.circleUpAchievementCatalog||[]).filter(a=>a.is_title&&!a.is_seasonal&&!a.admin_only).map(a=>`<article class="admin-card" style="margin:8px 0"><div class="admin-card-head"><div class="cu-achievement-icon">${achievementSymbolHTML(a,40)}</div><div class="admin-card-main"><strong>${escapeHTML(a.name)}</strong><div class="admin-meta">${escapeHTML(a.rarity)} · ${escapeHTML(a.requirement_key)} × ${a.requirement_count} · ${a.is_active?'ACTIVE':'RETIRED'}</div><div class="admin-meta">${escapeHTML(a.description||'')}</div></div></div><div class="admin-actions"><button class="secondary small" onclick="adminEditCustomTitle('${escapeHTML(a.code)}')">Edit title</button><button class="${a.is_active?'danger':'secondary'} small" onclick="adminToggleCustomTitle('${escapeHTML(a.code)}',${!a.is_active})">${a.is_active?'Retire':'Reactivate'}</button><button class="danger small" onclick="adminDeleteCustomTitle('${escapeHTML(a.code)}')">Delete</button></div></article>`).join('')||'<div class="admin-empty">No custom earnable titles yet.</div>'}</div></section>
 <section class="panel" style="margin:16px 0;border-color:rgba(180,130,255,.5)" id="adminExclusiveBadgesPanel"><div class="admin-section-head"><h3>Admin-exclusive badges</h3><span>Cannot be earned · Admin bestowed</span></div><p>Create badges that never unlock from posts, comments, Reels, or polls. Every admin receives each admin-exclusive badge automatically. You can personally bestow one on a member or revoke it later.</p><div class="admin-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px"><label>Badge / title name<input id="adminBadgeName" maxlength="40" placeholder="Founder's Mark" /></label><label>Type<select id="adminBadgeIsTitle"><option value="false">Badge</option><option value="true">Title</option></select></label><label>Fallback icon / symbol<input id="adminBadgeIcon" maxlength="8" value="✦" /></label><label style="grid-column:1/-1">Upload badge image<input id="adminBadgeSymbolFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" /><small class="muted">PNG, JPG, WebP, or GIF · max 5 MB</small></label><label>Rarity<select id="adminBadgeRarity"><option value="rare">Rare</option><option value="epic">Epic</option><option value="legendary" selected>Legendary</option></select></label><label style="grid-column:1/-1">Description<input id="adminBadgeDescription" maxlength="140" placeholder="Awarded personally by CircleUp administration." /></label></div><div class="admin-actions" style="margin-top:10px"><button onclick="adminCreateExclusiveBadge()">＋ Create admin-exclusive badge / title</button><span class="muted tiny">Choose an image from your device for a custom badge symbol.</span></div><div id="adminExclusiveBadgeList" style="margin-top:12px">${(window.circleUpAdminOnlyCatalog||[]).length?(window.circleUpAdminOnlyCatalog||[]).map(a=>`<article class="admin-card" style="margin:8px 0"><div class="admin-card-head"><div class="cu-achievement-icon">${achievementSymbolHTML(a,40)}</div><div class="admin-card-main"><strong>${escapeHTML(a.name)}</strong><div class="admin-meta">${escapeHTML(a.rarity)} · ${a.is_active?'ACTIVE':'RETIRED'} · ${a.is_title?'Title':'Badge'}</div><div class="admin-meta">${escapeHTML(a.description||'Admin-exclusive award.')}</div><div class="admin-actions" style="margin-top:8px"><button class="secondary small" onclick="adminEditExclusiveBadge('${escapeHTML(a.code)}')">Edit ${a.is_title?'title':'badge'}</button><label class="secondary small" style="display:inline-flex;align-items:center;gap:6px;cursor:pointer">Upload symbol<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" style="display:none" onchange="adminReplaceAchievementSymbol('${escapeHTML(a.code)}',this)"></label><button class="danger small" onclick="adminDeleteAchievement('${escapeHTML(a.code)}','admin-exclusive')">Delete ${a.is_title?'title':'badge'}</button></div></div></div></article>`).join(''):'<div class="admin-empty">No admin-exclusive badges yet. Create one above.</div>'}</div><div class="divider" style="margin:14px 0;border-top:1px solid var(--line)"></div><h4 style="margin:0 0 8px">Bestow or revoke an exclusive badge or title</h4><div class="admin-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px"><label>Member<select id="adminBadgeTarget" onchange="adminRefreshBestowStatus()"><option value="">Choose a member…</option>${memberDirectory.filter(u=>rolesByUser[u.id]!=='admin').map(u=>`<option value="${u.id}">${escapeHTML(u.display_name||u.username||'Member')} (@${escapeHTML(u.username||'member')})</option>`).join('')}</select></label><label>Admin-exclusive badge / title<select id="adminBadgeChoice"><option value="">Choose an award…</option>${(window.circleUpAdminOnlyCatalog||[]).filter(a=>a.is_active!==false).map(a=>`<option value="${escapeHTML(a.code)}">${escapeHTML(a.icon||'✦')} ${escapeHTML(a.name)}</option>`).join('')}</select></label></div><div class="admin-actions" style="margin-top:10px"><button onclick="adminBestowExclusiveBadge()">Bestow selected award</button><button class="danger" onclick="adminRevokeExclusiveBadge()">Revoke selected award</button></div><div id="adminBestowStatus" class="admin-meta" style="margin-top:10px">Choose a member to see their admin-exclusive awards.</div></section>
 <section class="panel" id="adminExclusiveTitlesPanel" style="margin:16px 0;border:1px solid rgba(180,130,255,.65);background:linear-gradient(135deg,rgba(90,65,130,.12),transparent)"><div class="admin-section-head"><h3>Admin-exclusive titles</h3><span>Created and awarded manually by admins</span></div><p>These are permanent special titles—not seasonal and not earned through activity. Create a title here, then choose a member and award it directly to their account. Members can equip titles they receive.</p><div class="admin-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px"><label>Title name<input id="adminExclusiveTitleName" maxlength="40" placeholder="Founding Member" /></label><label>Fallback icon / symbol<input id="adminExclusiveTitleIcon" maxlength="8" value="✦" /></label><label>Rarity<select id="adminExclusiveTitleRarity"><option value="rare">Rare</option><option value="epic">Epic</option><option value="legendary" selected>Legendary</option></select></label><label style="grid-column:1/-1">Upload title symbol<input id="adminExclusiveTitleFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" /><small class="muted">PNG, JPG, WebP, or GIF · max 5 MB</small></label><label style="grid-column:1/-1">Description<input id="adminExclusiveTitleDescription" maxlength="140" placeholder="A special title personally awarded by the CircleUp admin." /></label></div><div class="admin-actions" style="margin-top:10px"><button onclick="adminCreateExclusiveTitle()">＋ Create admin-exclusive title</button></div><div id="adminExclusiveTitleList" style="margin-top:12px">${(window.circleUpAdminOnlyCatalog||[]).filter(a=>a.is_title).length?(window.circleUpAdminOnlyCatalog||[]).filter(a=>a.is_title).map(a=>`<article class="admin-card" style="margin:8px 0"><div class="admin-card-head"><div class="cu-achievement-icon">${achievementSymbolHTML(a,40)}</div><div class="admin-card-main"><strong>${escapeHTML(a.name)}</strong><div class="admin-meta">${escapeHTML(a.rarity)} · ${a.is_active?'ACTIVE':'RETIRED'} · Admin-exclusive title</div><div class="admin-meta">${escapeHTML(a.description||'')}</div></div></div><div class="admin-actions"><button class="secondary small" onclick="adminEditExclusiveBadge('${escapeHTML(a.code)}')">Edit title</button><button class="${a.is_active?'danger':'secondary'} small" onclick="adminToggleExclusiveTitle('${escapeHTML(a.code)}',${!a.is_active})">${a.is_active?'Retire':'Reactivate'}</button><button class="danger small" onclick="adminDeleteAchievement('${escapeHTML(a.code)}','admin-exclusive')">Delete title</button></div></article>`).join(''):'<div class="admin-empty">No admin-exclusive titles yet. Create your first title above.</div>'}</div><div class="divider" style="margin:14px 0;border-top:1px solid var(--line)"></div><h4 style="margin:0 0 8px">Give an exclusive title to a member</h4><div class="admin-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px"><label>Member<select id="adminExclusiveTitleTarget" onchange="adminExclusiveTitleStatus()"><option value="">Choose a member…</option>${memberDirectory.filter(u=>rolesByUser[u.id]!=='admin').map(u=>`<option value="${u.id}">${escapeHTML(u.display_name||u.username||'Member')} (@${escapeHTML(u.username||'member')})</option>`).join('')}</select></label><label>Title<select id="adminExclusiveTitleChoice"><option value="">Choose a title…</option>${(window.circleUpAdminOnlyCatalog||[]).filter(a=>a.is_title&&a.is_active!==false).map(a=>`<option value="${escapeHTML(a.code)}">${escapeHTML(a.icon||'✦')} ${escapeHTML(a.name)}</option>`).join('')}</select></label></div><div class="admin-actions" style="margin-top:10px"><button onclick="adminBestowExclusiveTitle()">Give title to member</button><button class="danger" onclick="adminRevokeExclusiveTitle()">Revoke title from member</button></div><div id="adminExclusiveTitleStatus" class="admin-meta" style="margin-top:10px">Choose a member to check their exclusive titles.</div></section>
 <section class="panel" style="margin:16px 0"><div class="admin-section-head"><h3>Email bans</h3><span>Admin-only · Blocks new signups</span></div><p>Ban a school email address so it cannot register for CircleUp. If an account already exists for that email, CircleUp also blocks that account from signing in. Removing the email ban restores that account only if it was not already suspended separately.</p><div class="admin-actions" style="align-items:center"><input id="banEmailInput" type="email" autocomplete="off" placeholder="student@ncs.charter.k12.de.us" style="flex:1;min-width:210px"><input id="banEmailReason" maxlength="500" placeholder="Reason (optional)" style="flex:1;min-width:180px"><button class="danger" onclick="adminBanEmail()">Ban email</button></div><div id="bannedEmailsList" style="margin-top:12px"><div class="muted tiny">Loading banned email addresses…</div></div></section>
 <section class="panel" style="margin:16px 0;border-color:#7a4b56"><div class="admin-section-head"><h3>Emergency lockdown</h3><span>Administrator only</span></div><p>Temporarily pauses new posts, comments, messages, stories, Reels, polls, music, videos, and game uploads. Members can still sign in and read existing content.</p><div id="lockdownStatus" class="admin-meta">Loading system status…</div><div class="admin-actions"><input id="lockdownReason" maxlength="500" placeholder="Reason for lockdown (optional)" style="flex:1;min-width:190px"><button class="danger" onclick="adminSetLockdown(true)">Enable lockdown</button><button class="secondary" onclick="adminSetLockdown(false)">Disable lockdown</button></div></section>
 <div class="admin-stats"><div class="admin-stat"><div class="stat-label">Members</div><div class="stat-value">${users.length}</div><div class="stat-mark">Page ${cuAdminListPages.users+1} · ${usersRes.count??users.length} total</div></div><div class="admin-stat"><div class="stat-label">Posts</div><div class="stat-value">${posts.length}</div><div class="stat-mark">Page ${cuAdminListPages.posts+1} · ${postsRes.count??posts.length} total</div></div><div class="admin-stat"><div class="stat-label">Comments</div><div class="stat-value">${comments.length}</div><div class="stat-mark">Page ${cuAdminListPages.comments+1} · ${commentsRes.count??comments.length} total</div></div><div class="admin-stat"><div class="stat-label">Open reports</div><div class="stat-value">${openReports}</div><div class="stat-mark">Needs review</div></div><div class="admin-stat"><div class="stat-label">Stories</div><div class="stat-value">${stories.length}</div><div class="stat-mark">Active and expired</div></div><div class="admin-stat"><div class="stat-label">Community polls</div><div class="stat-value">${polls.length}</div><div class="stat-mark">${openPolls} currently open · ${pollVotes.length} votes</div></div></div>
 <div class="admin-tools"><input class="admin-search" id="adminSearch" placeholder="Search this page: names, usernames, emails, posts, comments, or reports…"><button class="secondary" onclick="renderAdmin()">Refresh</button></div><p class="muted tiny">Each primary list has its own pagination. Search filters the records on the currently displayed page.</p>
 <section class="panel" style="margin:16px 0"><div class="admin-section-head"><h3>Account risk flags</h3><span>Manual review only</span></div><p>Accounts with repeated reports in the last 30 days are flagged for review. Reports are not proof of wrongdoing and never trigger an automatic ban.</p><div id="adminRiskFlags" class="admin-empty">Loading risk flags…</div></section>
 <section class="panel" style="margin:16px 0"><div class="admin-section-head"><h3>Recently deleted posts</h3><span>Restore window</span></div><p>Posts removed through moderation are kept here with their comments and likes where possible. Restoring a post does not restore its old notifications or report links.</p><div id="adminDeletedPosts" class="admin-empty">Loading deleted posts…</div></section>
 <section class="panel" style="margin:16px 0"><div class="admin-section-head"><h3>Admin activity &amp; ban history</h3><span>Latest 100 actions</span></div><p>Records account suspensions, reactivations, email bans, restrictions, report actions, post removals, deletions, and lockdown changes.</p><div id="adminActivityLog" class="admin-empty">Loading activity…</div></section>
 <section class="panel" style="margin:16px 0"><div class="admin-section-head"><h3>Private message archive</h3><span>Admin-only · Access logged</span></div><p>Stored direct and group chat messages are available here for safety review. Department staff do not have access. Each archive search and permanent deletion is recorded in the access log. Deleting a message here removes it from the live chat and the archive.</p><div class="admin-actions" style="align-items:center"><input id="messageArchiveSearch" placeholder="Search message text, sender, or chat name…" style="flex:1;min-width:180px"><button onclick="adminLoadMessageArchive()">Search archive</button><button class="secondary" onclick="adminLoadMessageArchive(true)">Show latest</button></div><div id="messageArchiveResults" style="margin-top:14px"><div class="muted tiny">Select Search archive to load messages. Up to 200 results are shown.</div></div></section>
 <section class="panel" id="adminSnowflakeTools" style="margin:16px 0;border:1px solid rgba(115,190,235,.42);background:linear-gradient(135deg,rgba(24,83,130,.22),rgba(8,25,43,.55))"><div class="admin-section-head"><h3>❄ Snowflake controls</h3><span>Admin only · Gifts and removals</span></div><p>Choose a member to add snowflakes to their wallet or remove snowflakes. Every adjustment is recorded in the admin adjustment log.</p><div class="admin-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px"><label>Member<select id="adminSnowflakeTarget" onchange="adminLoadSnowflakeBalance()"><option value="">Choose a member…</option>${memberDirectory.filter(u=>u.id===currentUser.id||rolesByUser[u.id]!=='admin').map(u=>`<option value="${u.id}">${escapeHTML(u.display_name||u.username||'Member')} (@${escapeHTML(u.username||'member')})${u.id===currentUser.id?' · You':''}</option>`).join('')}</select></label><label>Action<select id="adminSnowflakeAction"><option value="gift">Give snowflakes</option><option value="remove">Take away snowflakes</option></select></label><label>Amount<input id="adminSnowflakeAmount" type="number" min="1" max="100000" step="1" placeholder="e.g. 100" /></label><label>Admin note (optional)<input id="adminSnowflakeNote" maxlength="300" placeholder="Reason for adjustment" /></label></div><div id="adminSnowflakeBalance" class="admin-meta" style="margin-top:10px">Choose a member to view their current snowflake balance.</div><div class="admin-actions" style="margin-top:10px"><button id="adminSnowflakeSubmit" onclick="adminAdjustSnowflakes()">Apply adjustment</button><button class="secondary" onclick="adminLoadSnowflakeBalance()">Refresh balance</button></div><div id="adminSnowflakeStatus" class="admin-meta" role="status" aria-live="polite" style="margin-top:8px"></div><div style="margin-top:16px;padding:14px;border:1px solid rgba(70,205,220,.35);border-radius:12px;background:rgba(5,35,49,.45)"><strong>❄ Community-wide snowflake gift</strong><p class="muted tiny">Give the same amount to every account in CircleUp at once, including your own admin account. Each member’s wallet and the admin adjustment log are updated together.</p><div class="admin-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px"><label>Snowflakes per account<input id="adminSnowflakeAllAmount" type="number" min="1" max="100000" step="1" placeholder="e.g. 100" /></label><label>Admin note (optional)<input id="adminSnowflakeAllNote" maxlength="300" placeholder="Community gift" /></label></div><div class="admin-actions" style="margin-top:10px"><button id="adminSnowflakeAllSubmit" onclick="adminGiftSnowflakesToAll()">❄ Give snowflakes to everyone</button></div><div id="adminSnowflakeAllStatus" class="admin-meta" role="status" aria-live="polite" style="margin-top:8px"></div></div><div style="margin-top:16px;padding:14px;border:1px solid rgba(130,210,150,.38);border-radius:12px;background:rgba(15,55,35,.28)"><strong>🥚 Gift Easter egg points</strong><p class="muted tiny">Add Easter egg points directly to one member’s existing Easter Egg wallet. This does not change snowflakes, and the gift is recorded in the admin adjustment log.</p><div class="admin-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px"><label>Member<select id="adminEasterEggTarget"><option value="">Choose a member…</option>${memberDirectory.filter(u=>u.id===currentUser.id||rolesByUser[u.id]!=='admin').map(u=>`<option value="${u.id}">${escapeHTML(u.display_name||u.username||'Member')} (@${escapeHTML(u.username||'member')})${u.id===currentUser.id?' · You':''}</option>`).join('')}</select></label><label>Egg points<input id="adminEasterEggAmount" type="number" min="1" max="100000" step="1" placeholder="e.g. 100" /></label><label>Admin note (optional)<input id="adminEasterEggNote" maxlength="300" placeholder="Reason for gift" /></label></div><div class="admin-actions" style="margin-top:10px"><button id="adminEasterEggSubmit" onclick="adminGiftEasterEggs()">🥚 Give Easter eggs</button></div><div id="adminEasterEggStatus" class="admin-meta" role="status" aria-live="polite" style="margin-top:8px"></div></div><div style="margin-top:16px;padding:14px;border:1px solid rgba(245,145,65,.38);border-radius:12px;background:rgba(100,48,20,.18)"><strong>🎃 Gift Halloween candy</strong><p class="muted tiny">Give candy directly to a member’s permanent Halloween wallet. Gifts work all year and are recorded in the admin adjustment log.</p><div class="admin-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px"><label>Member<select id="adminHalloweenCandyTarget"><option value="">Choose a member…</option>${memberDirectory.filter(u=>u.id===currentUser.id||rolesByUser[u.id]!=='admin').map(u=>`<option value="${u.id}">${escapeHTML(u.display_name||u.username||'Member')} (@${escapeHTML(u.username||'member')})${u.id===currentUser.id?' · You':''}</option>`).join('')}</select></label><label>Candy amount<input id="adminHalloweenCandyAmount" type="number" min="1" max="100000" step="1" placeholder="e.g. 250" /></label><label>Admin note (optional)<input id="adminHalloweenCandyNote" maxlength="300" placeholder="Reason for gift" /></label></div><div class="admin-actions" style="margin-top:10px"><button id="adminHalloweenCandySubmit" onclick="adminGiftHalloweenCandy()">🎃 Give candy</button></div><div id="adminHalloweenCandyStatus" class="admin-meta" role="status" aria-live="polite" style="margin-top:8px"></div></div></section>
 <div class="admin-section-head"><h3>Member accounts</h3><span>${users.length} profiles</span></div><div id="adminUsers">${users.length?users.map(u=>`<article class="admin-card admin-filter-item" data-search="${escapeHTML((u.display_name+' '+u.username+' '+(adminEmails[u.id]||'')+' '+u.id).toLowerCase())}"><div class="admin-card-head">${avatarHTML(u)}<div class="admin-card-main"><strong>${escapeHTML(u.display_name)} <span class="muted">@${escapeHTML(u.username)}</span></strong><div class="admin-meta">Email: ${escapeHTML(adminEmails[u.id]|| (emailError?'Could not load email':'No email on account'))}</div><div class="admin-meta">Joined ${new Date(u.created_at).toLocaleDateString()} · ID ${escapeHTML(u.id)}</div><div style="margin-top:7px"><span class="admin-badge ${isCurrentlySuspended(u)?'suspended':''}">${isCurrentlySuspended(u)?'ACCOUNT SUSPENDED':'ACCOUNT ACTIVE'}</span></div>${u.suspension_reason?`<div class="admin-meta">Reason: ${escapeHTML(u.suspension_reason)}</div>`:''}</div></div><div class="admin-meta">Staff role: <strong>${escapeHTML(rolesByUser[u.id]||'member')}</strong></div>${rolesByUser[u.id]!=='admin'&&u.id!==currentUser.id?`<details style="margin-top:10px"><summary style="cursor:pointer;font-weight:800;color:var(--cyan)">Feature access restrictions</summary><div class="admin-meta" style="margin:8px 0">Uncheck a feature to block this member from using it. Changes are enforced by the database, not just hidden in the page.</div><div class="admin-actions" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px">${[['can_post','Create posts'],['can_comment','Comment'],['can_message','Send messages'],['can_share_reels','Share Reels'],['can_share_stories','Share Stories'],['can_create_polls','Create polls'],['can_share_music','Share music'],['can_upload_games','Upload games'],['can_share_videos','Share videos'],['can_edit_bio','Edit bio']].map(([key,label])=>`<label style="display:flex;align-items:center;gap:8px;font-size:12px"><input type="checkbox" ${restrictionsByUser[u.id]?.[key]!==false?'checked':''} onchange="adminSetFeatureRestriction('${u.id}','${key}',this.checked)"> ${label}</label>`).join('')}</div></details>`:''}<div class="admin-actions"><button class="secondary" onclick="adminEditProfile('${u.id}')">Edit profile</button>${u.id!==currentUser.id&&rolesByUser[u.id]!=='admin'?`<button class="${isCurrentlySuspended(u)?'':'danger'}" onclick="adminModerateAccount('${u.id}','${isCurrentlySuspended(u)?'unsuspend':'suspend'}')">${isCurrentlySuspended(u)?'Reactivate account':'Suspend account'}</button><button class="danger" onclick="adminDeleteAccount('${u.id}')">Delete account</button>`:u.id===currentUser.id?'<span class="muted tiny">Your admin account</span>':'<span class="admin-badge">ADMIN PROTECTED</span>'}</div></article>`).join(''):'<div class="admin-empty">No member profiles found.</div>'}</div>
 <div class="admin-section-head"><h3>Post moderation</h3><span>${posts.length} recent posts</span></div><div id="adminPosts">${posts.length?posts.map(p=>`<article class="admin-card admin-filter-item" data-search="${escapeHTML(((p.profiles?.display_name||'')+' '+(p.profiles?.username||'')+' '+p.body).toLowerCase())}"><div class="admin-card-head"><div class="admin-card-main"><strong>${escapeHTML(p.profiles?.display_name||'Member')} <span class="muted">@${escapeHTML(p.profiles?.username||'member')}</span></strong><div class="admin-meta">${timeAgo(p.created_at)} · Post ID ${escapeHTML(p.id)}</div><p>${escapeHTML(p.body)}</p>${p.image_url?`<img class="post-image" src="${escapeHTML(p.image_url)}" alt="Post attachment" loading="lazy">`:''}</div></div><div class="admin-actions"><button class="secondary" onclick="adminEditPost('${p.id}')">Edit post</button><button class="danger" onclick="adminDeletePost('${p.id}')">Delete post</button></div></article>`).join(''):'<div class="admin-empty">No posts to moderate yet.</div>'}</div>
 <div class="admin-section-head"><h3>Comment moderation</h3><span>${comments.length} recent comments</span></div><div id="adminComments">${comments.length?comments.map(c=>`<article class="admin-card admin-filter-item" data-search="${escapeHTML(((c.profiles?.display_name||'')+' '+(c.profiles?.username||'')+' '+c.body).toLowerCase())}"><div class="admin-card-main"><strong>${escapeHTML(c.profiles?.display_name||'Member')} <span class="muted">@${escapeHTML(c.profiles?.username||'member')}</span></strong><div class="admin-meta">${timeAgo(c.created_at)} · Comment ID ${escapeHTML(c.id)}</div><p>${escapeHTML(c.body)}</p></div><div class="admin-actions"><button class="secondary" onclick="adminEditComment('${c.id}')">Edit comment</button><button class="danger" onclick="adminDeleteComment('${c.id}')">Delete comment</button></div></article>`).join(''):'<div class="admin-empty">No comments to moderate yet.</div>'}</div>
 <div class="admin-section-head"><h3>Reports queue</h3><span>${reports.length} reports</span></div><div id="adminReports">${reports.length?reports.map(r=>`<article class="admin-card admin-filter-item" data-search="${escapeHTML(((r.reason||'')+' '+(r.details||'')+' '+(r.status||'')+' '+(r.reporter?.username||'')+' '+(r.reported_user?.username||'')).toLowerCase())}"><div class="compose-foot"><strong>Report · ${escapeHTML(r.status)}</strong><span class="muted tiny">${timeAgo(r.created_at)}</span></div><div class="admin-meta"><strong>Reported by:</strong> ${escapeHTML(r.reporter?.display_name||'Unknown member')} (@${escapeHTML(r.reporter?.username||'unknown')})</div><div class="admin-meta"><strong>Reported account:</strong> ${r.reported_user?`${escapeHTML(r.reported_user.display_name||'Member')} (@${escapeHTML(r.reported_user.username||'unknown')})`:'Not available'}</div><div class="admin-meta"><strong>Content:</strong> ${escapeHTML(r.target_label|| (r.post_id?'Post':r.comment_id?'Comment':r.message_id?'Message':'Account'))} · ${escapeHTML(r.post_id||r.comment_id||r.message_id||r.reported_user_id||'')}</div><p><strong>Reason:</strong> ${escapeHTML(r.reason_category||'Other')}</p><p style="white-space:pre-wrap">${escapeHTML(r.details||r.reason||'No details supplied')}</p>${r.target_excerpt?`<div class="admin-meta"><strong>Reported content:</strong><p style="white-space:pre-wrap;overflow-wrap:anywhere">${escapeHTML(r.target_excerpt)}</p></div>`:''}<div class="admin-actions"><select id="status-${r.id}" style="max-width:190px"><option ${r.status==='open'?'selected':''}>open</option><option ${r.status==='reviewing'?'selected':''}>reviewing</option><option ${r.status==='resolved'?'selected':''}>resolved</option><option ${r.status==='dismissed'?'selected':''}>dismissed</option></select><button onclick="updateReport('${r.id}')">Save status</button><button class="danger" onclick="adminDeleteReport('${r.id}')">Delete report</button></div></article>`).join(''):'<div class="admin-empty">No reports to review.</div>'}</div>
 <div class="admin-section-head"><h3>Stories moderation</h3><span>${stories.length} recent stories</span></div><div id="adminStories">${stories.length?stories.map(st=>`<article class="admin-card admin-filter-item" data-search="${escapeHTML(((st.profiles?.display_name||'')+' '+(st.profiles?.username||'')+' '+(st.caption||'')).toLowerCase())}"><div class="admin-card-head"><div class="admin-card-main"><strong>${escapeHTML(st.profiles?.display_name||'Member')} <span class="muted">@${escapeHTML(st.profiles?.username||'member')}</span></strong><div class="admin-meta">${timeAgo(st.created_at)} · ${new Date(st.expires_at)<=new Date()?'EXPIRED':'ACTIVE'} · ${escapeHTML(st.media_type||'media')}</div>${st.caption?`<p>${escapeHTML(st.caption)}</p>`:''}${st.media_type==='image'?`<img class="post-image" src="${escapeHTML(st.media_url)}" alt="Story media" loading="lazy">`:`<a href="${escapeHTML(st.media_url)}" target="_blank" rel="noopener">Open story video</a>`}</div></div><div class="admin-actions"><button class="danger" onclick="adminDeleteStory('${st.id}')">Remove story</button></div></article>`).join(''):'<div class="admin-empty">No stories found.</div>'}</div>
 <div class="admin-section-head"><h3>Polls and voting</h3><span>${polls.length} polls · ${pollVotes.length} votes loaded</span></div><div id="adminPolls">${polls.length?polls.map(po=>{const author=po.profiles?.display_name||'Member';const related=pollVotes.filter(v=>v.poll_id===po.id);const expired=new Date(po.expires_at)<=new Date();const opts=Array.isArray(po.options)?po.options:[];return `<article class="admin-card admin-filter-item" data-search="${escapeHTML((author+' '+(po.profiles?.username||'')+' '+po.question+' '+opts.join(' ')).toLowerCase())}"><div class="admin-card-main"><strong>${escapeHTML(author)} <span class="muted">@${escapeHTML(po.profiles?.username||'member')}</span></strong><div class="admin-meta">${timeAgo(po.created_at)} · ${expired?'CLOSED':'OPEN'} · ${related.length} votes · Poll ID ${escapeHTML(po.id)}</div><p>${escapeHTML(po.question)}</p><ul>${opts.map((opt,i)=>`<li>${escapeHTML(opt)} — ${related.filter(v=>v.option_index===i).length} vote${related.filter(v=>v.option_index===i).length===1?'':'s'}</li>`).join('')}</ul></div><div class="admin-actions"><button class="danger" onclick="adminDeletePoll('${po.id}')">Remove poll</button></div></article>`}).join(''):'<div class="admin-empty">No community polls yet.</div>'}</div>`;
 adminInstallListPager(root,'adminUsers','users',usersRes.count??users.length);
 adminInstallListPager(root,'adminPosts','posts',postsRes.count??posts.length);
 adminInstallListPager(root,'adminComments','comments',commentsRes.count??comments.length);
 adminInstallListPager(root,'adminReports','reports',reportsRes.count??reports.length);
 adminInstallListPager(root,'adminStories','stories',storiesRes.count??stories.length);
 adminInstallListPager(root,'adminPolls','polls',pollsRes.count??polls.length);
 root.insertAdjacentHTML('afterbegin',renderHolidayAdminControl());
 root.insertAdjacentHTML('afterbegin',`<details class="admin-menu"><summary>Analytics &amp; community activity</summary><div class="admin-menu-body"><section class="panel"><div id="adminAnalytics" class="admin-empty">Loading daily analytics…</div></section></div></details><details class="admin-menu"><summary>Appeals &amp; verification</summary><div class="admin-menu-body"><section class="panel"><h3>Account appeals</h3><div id="adminAppeals">Loading appeals…</div></section><section class="panel"><h3>Verification requests</h3><div id="adminVerificationRequests">Loading requests…</div></section></div></details><details class="admin-menu"><summary>Security alerts</summary><div class="admin-menu-body"><section class="panel"><div id="adminSecurityAlerts">Loading alerts…</div></section></div></details>`);
 buildAdminCollapsibleMenus(root);
 await adminStaffRenderPanel(root,false);if(viewSequence!==viewRenderSequence||currentView!=='admin')return;
 await renderStaffMessenger(root,null,true);if(viewSequence!==viewRenderSequence||currentView!=='admin')return;
 await renderStaffDepartmentChats(root,null,true);if(viewSequence!==viewRenderSequence||currentView!=='admin')return;
 await renderStaffJobWorkbench(root,null,true);if(viewSequence!==viewRenderSequence||currentView!=='admin')return;
 await renderStaffTaskBoard(root,{ownerMode:true,position:'director',department:'operations'});if(viewSequence!==viewRenderSequence||currentView!=='admin')return;
 const adminSearch=$('adminSearch');if(adminSearch)adminSearch.addEventListener('input',e=>{const q=e.target.value.trim().toLowerCase();root.querySelectorAll('.admin-filter-item').forEach(card=>card.classList.toggle('hidden',!String(card.dataset.search||'').includes(q)));});
 await renderModerationQueue();if(viewSequence!==viewRenderSequence||currentView!=='admin')return;
 await adminLoadBannedEmails();if(viewSequence!==viewRenderSequence||currentView!=='admin')return;
 await adminLoadSafetyControls();if(viewSequence!==viewRenderSequence||currentView!=='admin')return;
 await Promise.all([loadAdminAnalytics(),loadAdminAppeals(),loadAdminVerificationRequests(),loadAdminSecurityAlerts()]);
 if(viewSequence!==viewRenderSequence||currentView!=='admin')return;
 buildAdminTabs(root);
 installOwnerDashboardInteractionGuard(root);
 // Dashboard actions must never trigger an accidental page reload.
 // Mark ordinary controls as buttons, then explicitly preserve the one
 // dashboard form action that relies on native form submission.
 root.querySelectorAll('button:not([type])').forEach(button=>{button.type='button'});
 const officialReplyButton=root.querySelector('#officialInboxReplyButton');
 if(officialReplyButton)officialReplyButton.type='submit';
 // Preserve the selected workspace section across data refreshes.
 try{sessionStorage.setItem('cuOwnerAdminTab',activeAdminTab)}catch(_){}
 await adminLoadOfficialInbox();
 if(viewSequence!==viewRenderSequence||currentView!=='admin')return;
 // Inbox content is injected asynchronously; normalize its controls too.
 root.querySelectorAll('.cu-command-center button:not([type])').forEach(button=>{button.type='button'});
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

async function adminSetLockdown(enabled){
 const reason=($('lockdownReason')?.value||'').trim();
 if(enabled&&!confirm('Enable emergency lockdown? Members will temporarily be unable to create posts, comments, messages, stories, Reels, polls, music, videos, or games.'))return;
 if(!enabled&&!confirm('Disable emergency lockdown and allow normal activity again?'))return;
 const {data,error}=await db.functions.invoke('circleup-admin-moderation',{body:{action:'set-lockdown',enabled,reason}});
 if(error||data?.error){alert('Could not change lockdown: '+(data?.error||error.message));return}
 alert(data?.message||'System controls updated.');await adminLoadSafetyControls();
}
async function adminRestorePost(archiveId){
 if(!confirm('Restore this deleted post and its saved comments?'))return;
 const {data,error}=await db.functions.invoke('circleup-admin-moderation',{body:{action:'restore-post',id:archiveId}});
 if(error||data?.error){alert('Could not restore post: '+(data?.error||error.message));return}
 alert(data?.message||'Post restored.');await renderAdmin();
}
async function loadAdminAnalytics(){const box=$('adminAnalytics');if(!box)return;const {data,error}=await db.rpc('circleup_admin_daily_analytics',{p_days:30});if(error){box.innerHTML=`<div class="notice error">Analytics unavailable: ${escapeHTML(error.message)}</div>`;return}const rows=data||[];const sum=key=>rows.reduce((n,r)=>n+Number(r[key]||0),0);box.innerHTML=`<div class="admin-stats"><div class="admin-stat"><div class="stat-label">Daily active users</div><div class="stat-value">${rows.at(-1)?.active_users||0}</div><div class="stat-mark">Today · activity-based estimate</div></div><div class="admin-stat"><div class="stat-label">Signups</div><div class="stat-value">${sum('signups')}</div><div class="stat-mark">Last 30 days</div></div><div class="admin-stat"><div class="stat-label">Posts</div><div class="stat-value">${sum('posts')}</div><div class="stat-mark">Last 30 days</div></div><div class="admin-stat"><div class="stat-label">Messages</div><div class="stat-value">${sum('messages')}</div><div class="stat-mark">Last 30 days</div></div></div><div class="admin-meta">Daily active users count distinct accounts that posted, sent a message, shared a Reel, or published a Story that day.</div>`}
async function addModerationNote(caseType,caseId){const note=prompt('Private staff note for this case:');if(note===null)return;const clean=note.trim();if(clean.length<1||clean.length>3000){alert('Notes must be between 1 and 3,000 characters.');return}const {error}=await db.from('circleup_moderation_notes').insert({case_type:caseType,case_id:String(caseId),note:clean,author_id:currentUser.id});if(error){alert('Could not save private note: '+error.message);return}alert('Private moderation note saved.');}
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

async function adminEditProfile(id){
 const profile=(window.circleUpAdminProfiles||[]).find(u=>u.id===id);if(!profile){alert('Profile not found. Refresh the dashboard.');return}
 const displayName=profile.display_name,bio=profile.bio||'';
 const name=prompt('Edit display name:',displayName);if(name===null)return;
 const about=prompt('Edit profile bio:',bio||'');if(about===null)return;
 if(name.trim().length<1||name.trim().length>60||about.length>280){alert('Display name or bio is outside the allowed length.');return}
 const {error}=await db.from('profiles').update({display_name:name.trim(),bio:about.trim(),updated_at:new Date().toISOString()}).eq('id',id);
 if(error){alert('Could not update profile: '+error.message);return}alert('Profile updated.');await renderAdmin();
}
async function adminModerateAccount(userId,action){
 const member=(window.circleUpAdminProfiles||[]).find(u=>u.id===userId);
 const name=member?.display_name||member?.username||'this member';
 let reason='';let duration='permanent';
 if(action==='suspend'){
  const choice=prompt('Choose suspension length for '+name+':\nType 1h, 24h, 7d, 30d, or permanent.','24h');
  if(choice===null)return;
  duration=choice.trim().toLowerCase();
  if(!['1h','24h','7d','30d','permanent'].includes(duration)){alert('Invalid duration. Choose 1h, 24h, 7d, 30d, or permanent.');return;}
  reason=prompt('Why are you suspending '+name+'? This note is visible to admins.','Community rules violation')??'';
  if(!confirm('Suspend '+name+' for '+duration+'?'))return;
 }else{reason=(prompt('Why is '+name+' being reactivated? (At least 10 characters)')||'').trim();if(reason.length<10){if(reason)alert('Please provide a clearer reason.');return}if(!confirm('Reactivate '+name+' and allow them to sign in again?'))return;}
 if(action==='suspend'&&reason.trim().length<10){alert('Enter at least 10 characters explaining what happened.');return}
 const {data,error}=await db.functions.invoke('circleup-admin-account',{body:{action,userId,reason,duration}});
 if(error){alert('Account action failed: '+error.message);return}
 if(data?.error){alert(data.error);return}
 alert(data?.message||'Account updated.');await renderAdmin();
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
async function adminEditPost(id){const {data:post,error:loadError}=await db.from('posts').select('body').eq('id',id).maybeSingle();if(loadError||!post){alert(loadError?.message||'Post not found.');return}const body=prompt('Edit post text:',post.body);if(body===null)return;if(!body.trim()||body.trim().length>10000){alert('Post must contain 1–10,000 characters.');return}try{await submitModeratedContent({action:'edit-post',id,body:body.trim()})}catch(err){alert('Could not edit post: '+err.message);return}await renderAdmin()}
async function adminDeletePost(id){const reason=(prompt('Why is this post being removed? Include the rule and what happened (at least 5 characters).')||'').trim();if(reason.length<5){if(reason)alert('Please enter a clearer reason.');return}if(!confirm('Remove this post? The reason will be recorded in the activity log.'))return;const {data,error}=await db.functions.invoke('circleup-admin-moderation',{body:{action:'delete-post',id,reason}});if(error||data?.error){alert('Could not delete post: '+(data?.error||error.message));return}await renderAdmin()}
async function adminEditComment(id){const {data:comment,error:loadError}=await db.from('comments').select('body').eq('id',id).maybeSingle();if(loadError||!comment){alert(loadError?.message||'Comment not found.');return}const body=prompt('Edit comment text:',comment.body);if(body===null)return;if(!body.trim()||body.trim().length>1000){alert('Comment must contain 1–1,000 characters.');return}try{await submitModeratedContent({action:'edit-comment',id,body:body.trim()})}catch(err){alert('Could not edit comment: '+err.message);return}await renderAdmin()}
async function adminDeleteComment(id){const reason=(prompt('Why is this comment being removed? Include the rule and what happened (at least 5 characters).')||'').trim();if(reason.length<5){if(reason)alert('Please enter a clearer reason.');return}if(!confirm('Remove this comment? The reason will be recorded in the activity log.'))return;const {data,error}=await db.functions.invoke('circleup-admin-moderation',{body:{action:'delete-comment',id,reason}});if(error||data?.error){alert('Could not delete comment: '+(data?.error||error.message));return}await renderAdmin()}
async function updateReport(id){const status=$('status-'+id).value;const {data,error}=await db.functions.invoke('circleup-admin-moderation',{body:{action:'update-report',id,status}});if(error||data?.error)alert('Could not save report: '+(data?.error||error.message));else renderAdmin()}

// Community Polls: shared polls and votes stored securely in Supabase.
async function renderPolls(){
 const root=$('viewContent');
 root.innerHTML=`<section class="panel poll-intro"><div class="eyebrow">CIRCLEUP COMMUNITY</div><h2>Ask your circle.</h2><p class="muted">Make a quick poll, hear everyone's take, and see results update as people vote.</p><div class="poll-meta"><span>2–6 choices</span><span>Single or multiple selections</span><span>Choose a closing timer</span></div></section>
 <section class="panel"><form id="pollCreateForm" class="poll-compose"><div><label for="pollQuestion"><strong>What do you want to ask?</strong></label><input id="pollQuestion" maxlength="240" required placeholder="Example: What should our next game night be?"></div><div><strong>Answer choices</strong><div class="muted tiny">Add between 2 and 6 choices.</div></div><div id="pollOptionInputs" class="poll-option-inputs"><div class="poll-option-row"><input maxlength="100" required placeholder="Choice 1"><button class="secondary small" type="button" disabled aria-label="Required first choice">×</button></div><div class="poll-option-row"><input maxlength="100" required placeholder="Choice 2"><button class="secondary small" type="button" disabled aria-label="Required second choice">×</button></div></div><div class="field"><label for="pollDuration">Poll closing timer</label><select id="pollDuration"><option value="1">1 day</option><option value="3">3 days</option><option value="7" selected>7 days</option><option value="14">14 days</option><option value="30">30 days</option></select></div><label style="display:flex;gap:8px;align-items:center;margin:10px 0"><input id="pollMultiChoice" type="checkbox" style="width:auto"> Allow members to select multiple choices</label><div class="poll-form-footer"><button type="button" class="secondary" id="addPollOptionBtn">＋ Add choice</button><button type="submit" id="createPollBtn">Publish poll</button></div><div id="pollCreateNotice" aria-live="polite"></div></form></section>
 <div class="compose-foot" style="margin:0 2px 12px"><div><h2 class="section-title" style="margin:0">Community polls</h2><span class="muted tiny">Vote in open polls and explore the results.</span></div><button class="secondary small" onclick="renderPolls()">↻ Refresh</button></div><div id="pollList"><section class="panel empty">Loading polls…</section></div>`;
 const optionBox=$('pollOptionInputs');
 $('addPollOptionBtn').onclick=()=>{const rows=optionBox.querySelectorAll('.poll-option-row');if(rows.length>=6)return;const n=rows.length+1;const row=document.createElement('div');row.className='poll-option-row';row.innerHTML=`<input maxlength="100" required placeholder="Choice ${n}"><button class="secondary small" type="button" aria-label="Remove choice ${n}">Remove</button>`;row.querySelector('button').onclick=()=>{row.remove();[...optionBox.querySelectorAll('input')].forEach((input,i)=>input.placeholder=`Choice ${i+1}`);$('addPollOptionBtn').disabled=optionBox.querySelectorAll('.poll-option-row').length>=6};optionBox.appendChild(row);$('addPollOptionBtn').disabled=optionBox.querySelectorAll('.poll-option-row').length>=6};
 $('pollCreateForm').onsubmit=async e=>{e.preventDefault();const button=$('createPollBtn');const question=$('pollQuestion').value.trim();const options=[...optionBox.querySelectorAll('input')].map(x=>x.value.trim()).filter(Boolean);if(question.length<5){setNotice('pollCreateNotice','Make the question at least 5 characters long.',true);return}if(options.length<2||options.length>6||new Set(options.map(x=>x.toLowerCase())).size!==options.length){setNotice('pollCreateNotice','Add 2–6 different, non-empty choices.',true);return}button.disabled=true;button.textContent='Publishing…';setNotice('pollCreateNotice','');try{const {error}=await db.from('polls').insert({creator_id:currentUser.id,question,options,expires_at:new Date(Date.now()+Number($('pollDuration').value)*86400000).toISOString(),allow_multiple_votes:$('pollMultiChoice').checked});if(error)throw error;$('pollQuestion').value='';optionBox.innerHTML='<div class="poll-option-row"><input maxlength="100" required placeholder="Choice 1"><button class="secondary small" type="button" disabled aria-label="Required first choice">×</button></div><div class="poll-option-row"><input maxlength="100" required placeholder="Choice 2"><button class="secondary small" type="button" disabled aria-label="Required second choice">×</button></div>'; $('addPollOptionBtn').disabled=false;setNotice('pollCreateNotice','Your poll is live.');await loadPollCards()}catch(err){setNotice('pollCreateNotice','Could not publish poll: '+(err?.message||err)+'. If you have not run the Polls SQL setup yet, do that first.',true)}finally{button.disabled=false;button.textContent='Publish poll'}};
 await loadPollCards();
}
async function loadPollCards(){const target=$('pollList');if(!target)return;target.innerHTML='<section class="panel empty">Loading polls…</section>';const {data:polls,error}=await db.from('polls').select('id,creator_id,question,options,created_at,expires_at,allow_multiple_votes').order('created_at',{ascending:false}).limit(100);if(error){target.innerHTML=`<section class="panel notice error"><strong>Polls could not load.</strong><p>${escapeHTML(error.message)}</p></section>`;return}if(!polls?.length){target.innerHTML='<section class="panel polls-empty"><div class="symbol">◉</div><strong>No polls yet</strong><p class="muted">Start the first one and ask your circle a question.</p></section>';return}const ids=polls.map(p=>p.id),userIds=[...new Set(polls.map(p=>p.creator_id))];const [{data:profiles,error:profilesError},{data:singleVotes,error:votesError},{data:multiVotes,error:multiError}]=await Promise.all([db.from('profiles').select('id,username,display_name,avatar_url').in('id',userIds),db.from('poll_votes').select('poll_id,user_id,option_index').in('poll_id',ids),db.from('circleup_poll_multi_votes').select('poll_id,user_id,option_index').in('poll_id',ids)]);if(profilesError||votesError||multiError){target.innerHTML=`<section class="panel notice error">Could not load poll details: ${escapeHTML((profilesError||votesError||multiError).message)}</section>`;return}const profileMap=new Map((profiles||[]).map(p=>[p.id,p]));const singleByPoll=new Map(),multiByPoll=new Map();for(const v of singleVotes||[]){if(!singleByPoll.has(v.poll_id))singleByPoll.set(v.poll_id,[]);singleByPoll.get(v.poll_id).push(v)}for(const v of multiVotes||[]){if(!multiByPoll.has(v.poll_id))multiByPoll.set(v.poll_id,[]);multiByPoll.get(v.poll_id).push(v)}target.innerHTML=polls.map(p=>{const author=profileMap.get(p.creator_id)||{display_name:'CircleUp member',username:'member'};const list=p.allow_multiple_votes?(multiByPoll.get(p.id)||[]):(singleByPoll.get(p.id)||[]);const mine=list.filter(v=>v.user_id===currentUser.id);const expired=new Date(p.expires_at)<=new Date();const total=new Set(list.map(v=>v.user_id)).size;const options=Array.isArray(p.options)?p.options:[];return `<article class="panel" id="poll-${p.id}"><div class="poll-card-head">${avatarHTML(author)}<div class="poll-author"><strong>${escapeHTML(author.display_name||'CircleUp member')}</strong><div class="muted tiny">@${escapeHTML(author.username||'member')} · ${timeAgo(p.created_at)}</div></div><span class="poll-badge ${expired?'closed':'open'}">${expired?'Closed':'Open'}</span></div><h3 class="poll-question">${escapeHTML(p.question)}</h3><div>${options.map((opt,i)=>{const count=list.filter(v=>v.option_index===i).length;const pct=total?Math.round(count/total*100):0;const selected=mine.some(v=>v.option_index===i);return `<button class="poll-option ${selected?'selected':''}" ${expired?'disabled':''} onclick="castPollVote('${p.id}',${i})" aria-pressed="${selected?'true':'false'}"><span class="poll-bar" style="width:${mine.length||expired?pct:0}%"></span><span class="poll-option-label">${escapeHTML(opt)}</span>${mine.length||expired?`<span class="poll-percent">${pct}% · ${count}</span>`:''}</button>`}).join('')}</div><div class="poll-meta"><span>${total} ${total===1?'voter':'voters'}</span><span>${expired?'Ended':'Ends '+new Date(p.expires_at).toLocaleDateString()}</span><span>${p.allow_multiple_votes?'Multiple choices allowed':'One choice per member'}</span>${mine.length?`<span>✓ You selected ${mine.length} choice${mine.length===1?'':'s'}${p.allow_multiple_votes?' · click to toggle':' · click another choice to change'}</span>`:''}</div>${p.creator_id===currentUser.id?`<div class="poll-actions"><button class="danger small" onclick="deleteCirclePoll('${p.id}')">Delete poll</button></div>`:''}</article>`}).join('')}
async function castPollVote(pollId,optionIndex){const {data:poll,error:pollError}=await db.from('polls').select('allow_multiple_votes,expires_at,options').eq('id',pollId).maybeSingle();if(pollError||!poll){alert(pollError?.message||'Poll not found.');return}if(new Date(poll.expires_at)<=new Date()){alert('This poll is closed.');await loadPollCards();return}if(poll.allow_multiple_votes){const {data:existing,error}=await db.from('circleup_poll_multi_votes').select('option_index').eq('poll_id',pollId).eq('user_id',currentUser.id).eq('option_index',optionIndex).maybeSingle();if(error){alert(error.message);return}const result=existing?await db.from('circleup_poll_multi_votes').delete().eq('poll_id',pollId).eq('user_id',currentUser.id).eq('option_index',optionIndex):await db.from('circleup_poll_multi_votes').insert({poll_id:pollId,user_id:currentUser.id,option_index:optionIndex});if(result.error){alert('Could not save your selection: '+result.error.message);return}}else{const {error}=await db.from('poll_votes').upsert({poll_id:pollId,user_id:currentUser.id,option_index:optionIndex},{onConflict:'poll_id,user_id'});if(error){alert('Could not save your vote: '+error.message);return}}await loadPollCards()}
async function deleteCirclePoll(pollId){if(!confirm('Delete this poll and its votes? This cannot be undone.'))return;const {error}=await db.from('polls').delete().eq('id',pollId).eq('creator_id',currentUser.id);if(error){alert('Could not delete poll: '+error.message);return}await loadPollCards()}

// CircleUp Video: a separate feature backed by its own additive tables.
function getYouTubeId(raw){
 try{const u=new URL(raw.trim());const host=u.hostname.toLowerCase().replace(/^www\./,'');let id='';
  if(host==='youtu.be')id=u.pathname.split('/').filter(Boolean)[0]||'';
  else if(['youtube.com','m.youtube.com','music.youtube.com'].includes(host)){
   const parts=u.pathname.split('/').filter(Boolean);
   if(u.pathname==='/watch')id=u.searchParams.get('v')||'';
   else if(['shorts','embed','live'].includes(parts[0]))id=parts[1]||'';
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id)?id:null;
 }catch{return null}
}
async function renderCircleUpVideo(){
 const root=$('viewContent');
 root.innerHTML=`<section class="panel cuv-hero"><div class="music-kicker">CIRCLEUP · VIDEO</div><h2 style="margin:8px 0">Videos from your circle</h2><p class="muted">Share a YouTube video link and watch it right here without leaving CircleUp.</p></section>
 <section class="panel"><div class="compose-foot"><div><h2 style="margin:0">Share a YouTube video</h2><span class="muted tiny">Paste a regular YouTube, Shorts, youtu.be, or live link.</span></div></div>
 <form id="cuvShareForm" class="cuv-form"><div class="wide"><label for="cuvUrl">YouTube link</label><input id="cuvUrl" type="url" inputmode="url" required maxlength="500" placeholder="https://www.youtube.com/watch?v=..."></div><div class="wide"><label for="cuvTitle">Video title</label><input id="cuvTitle" maxlength="120" required placeholder="What is this video about?"></div><div class="wide"><label for="cuvCaption">Caption (optional)</label><textarea id="cuvCaption" maxlength="500" placeholder="Add a note for your circle…" style="min-height:70px"></textarea></div><div class="wide compose-foot"><span class="muted tiny">Only share links to videos you are allowed to share.</span><button id="cuvShareBtn" type="submit">Share video ↗</button></div><div id="cuvNotice" class="wide" aria-live="polite"></div></form></section>
 <div class="compose-foot" style="padding:4px 2px"><div><h2 style="margin:0">Community videos</h2><span class="muted tiny">Latest videos shared by CircleUp members</span></div><button class="secondary small" id="cuvRefreshBtn" type="button">↻ Refresh</button></div>
 <div id="cuvVideoList" class="cuv-video-grid"><section class="panel empty cuv-empty">Loading videos…</section></div>`;
 $('cuvShareForm').onsubmit=shareCircleUpVideo;$('cuvRefreshBtn').onclick=renderCircleUpVideo;
 await loadCircleUpVideos();
}
async function shareCircleUpVideo(e){
 e.preventDefault();const btn=$('cuvShareBtn');if(btn.disabled)return;btn.disabled=true;btn.textContent='Sharing…';setNotice('cuvNotice','');
 try{const url=$('cuvUrl').value.trim(),video_id=getYouTubeId(url),title=$('cuvTitle').value.trim(),caption=$('cuvCaption').value.trim();
  if(!video_id)throw new Error('That does not look like a valid YouTube video link. Try a youtube.com/watch, youtu.be, or Shorts link.');
  if(!title)throw new Error('Add a title for your video.');
  const {error}=await db.from('circleup_youtube_videos').insert({user_id:currentUser.id,video_id,title,caption,source_url:url});if(error)throw error;
  $('cuvShareForm').reset();setNotice('cuvNotice','Your video was shared with CircleUp.');await loadCircleUpVideos();
 }catch(err){setNotice('cuvNotice',err.message||'Could not share this video.',true)}finally{btn.disabled=false;btn.textContent='Share video ↗'}
}
async function loadCircleUpVideos(){
 const target=$('cuvVideoList');if(!target)return;target.innerHTML='<section class="panel empty cuv-empty">Loading videos…</section>';
 const {data:videos,error}=await db.from('circleup_youtube_videos').select('id,user_id,video_id,title,caption,source_url,created_at').order('created_at',{ascending:false}).limit(100);
 if(error){target.innerHTML=`<section class="panel notice error cuv-empty"><strong>CircleUp Video needs its database setup.</strong><p>${escapeHTML(error.message)}</p><p class="tiny">Run the separate CircleUp Video SQL setup in Supabase, then refresh this tab. It only creates new CircleUp Video tables and does not alter existing tables.</p></section>`;return}
 if(!videos?.length){target.innerHTML='<section class="panel empty cuv-empty"><div class="symbol">▶</div><strong>No videos shared yet</strong><p>Be the first to share a YouTube video with your circle.</p></section>';return}
 const ids=[...new Set(videos.map(v=>v.user_id))],videoIds=videos.map(v=>v.id);
 const [{data:profiles,error:profileError},{data:likes,error:likesError}]=await Promise.all([
  db.from('profiles').select('id,username,display_name,avatar_url').in('id',ids),
  db.from('circleup_youtube_video_likes').select('video_id,user_id').in('video_id',videoIds)
 ]);
 if(profileError||likesError){target.innerHTML=`<section class="panel notice error cuv-empty">Could not load video details: ${escapeHTML((profileError||likesError).message)}</section>`;return}
 const byId=new Map((profiles||[]).map(p=>[p.id,p]));const allLikes=likes||[];
 target.innerHTML=videos.map(v=>{const profile=byId.get(v.user_id)||{display_name:'CircleUp member',username:'member'};const own=v.user_id===currentUser.id;const count=allLikes.filter(x=>x.video_id===v.id).length;const liked=allLikes.some(x=>x.video_id===v.id&&x.user_id===currentUser.id);
  return `<article class="panel cuv-card"><iframe class="cuv-player" src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.video_id)}" title="${escapeHTML(v.title)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe><div class="cuv-card-body"><h3>${escapeHTML(v.title)}</h3><div class="cuv-card-meta">${escapeHTML(profile.display_name||profile.username||'CircleUp member')} · @${escapeHTML(profile.username||'member')} · ${timeAgo(v.created_at)}</div>${v.caption?`<p style="white-space:pre-wrap;overflow-wrap:anywhere">${escapeHTML(v.caption)}</p>`:''}<div class="cuv-actions"><button class="${liked?'':'secondary'}" onclick="toggleCircleUpVideoLike('${v.id}',${liked})">${liked?'♥ Liked':'♡ Like'} · ${count}</button><a class="secondary small" href="${escapeHTML(v.source_url)}" target="_blank" rel="noopener noreferrer">Open on YouTube ↗</a>${own?`<button class="danger small" onclick="deleteCircleUpVideo('${v.id}')">Delete</button>`:''}</div></div></article>`;
 }).join('');
}
async function toggleCircleUpVideoLike(videoId,liked){
 let result;if(liked)result=await db.from('circleup_youtube_video_likes').delete().eq('video_id',videoId).eq('user_id',currentUser.id);else result=await db.from('circleup_youtube_video_likes').insert({video_id:videoId,user_id:currentUser.id});
 if(result.error){alert('Could not update like: '+result.error.message);return}await loadCircleUpVideos();
}
async function deleteCircleUpVideo(id){
 if(!confirm('Delete this video share from CircleUp?'))return;const {error}=await db.from('circleup_youtube_videos').delete().eq('id',id).eq('user_id',currentUser.id);if(error){alert('Could not delete video: '+error.message);return}await loadCircleUpVideos();
}

async function adminDeleteStory(id){if(!confirm('Remove this story from CircleUp? This cannot be undone.'))return;const {error}=await db.from('stories').delete().eq('id',id);if(error){alert('Could not remove story: '+error.message);return}await renderAdmin()}
async function adminDeletePoll(id){if(!confirm('Remove this community poll and all its votes? This cannot be undone.'))return;const {error}=await db.from('polls').delete().eq('id',id);if(error){alert('Could not remove poll: '+error.message);return}await renderAdmin()}
async function adminDeleteReport(id){if(!confirm('Permanently delete this report? This cannot be undone.'))return;const {data,error}=await db.functions.invoke('circleup-admin-moderation',{body:{action:'delete-report',id}});if(error||data?.error){alert('Could not delete report: '+(data?.error||error.message));return}await renderAdmin()}


let circleUpRecapLoaded = false;
async function loadWhileAwaySummary(){
 const box=$('whileAwayCard');if(!box||!currentUser||circleUpRecapLoaded)return;circleUpRecapLoaded=true;
 const key='circleup_last_visit_'+currentUser.id;let lastVisit=null;try{lastVisit=localStorage.getItem(key)}catch(e){}
 const now=new Date();const weekStart=new Date(now);weekStart.setHours(0,0,0,0);weekStart.setDate(weekStart.getDate()-((weekStart.getDay()+6)%7));const weekISO=weekStart.toISOString();
 const since=lastVisit?new Date(lastVisit).toISOString():weekISO;
 const [posts,reels,notices,stories,followers,likes]=await Promise.all([
  db.from('posts').select('id',{count:'exact',head:true}).gte('created_at',since).neq('author_id',currentUser.id),
  db.from('reels').select('id',{count:'exact',head:true}).gte('created_at',since).neq('user_id',currentUser.id),
  db.from('notifications').select('id',{count:'exact',head:true}).eq('user_id',currentUser.id).gte('created_at',since),
  db.from('circleup_story_activity').select('id',{count:'exact',head:true}).eq('user_id',currentUser.id).gte('created_at',weekISO),
  db.from('follows').select('follower_id',{count:'exact'}).eq('following_id',currentUser.id).gte('created_at',weekISO),
  db.from('likes').select('post_id,created_at,posts!likes_post_id_fkey!inner(author_id)').eq('posts.author_id',currentUser.id).gte('created_at',weekISO).limit(100)
 ]);
 const failed=[posts,reels,notices,stories,followers,likes].some(x=>x.error);
 if(failed){box.innerHTML='<div class="muted tiny">YOUR CIRCLE THIS WEEK</div><strong>Welcome back.</strong><p class="muted tiny">Your recap could not load right now. Your feed and notifications are still available.</p>';return}
 const p=posts.count||0,r=reels.count||0,n=notices.count||0,storyCount=stories.count||0,likeCount=(likes.data||[]).length,followCount=followers.count||0;
 let newPeople='';const followerIds=(followers.data||[]).map(x=>x.follower_id).filter(Boolean);
 if(followerIds.length){const names=await db.from('profiles').select('id,display_name,username').in('id',followerIds.slice(0,4));if(!names.error)newPeople=(names.data||[]).map(x=>x.display_name||'A new member').join(', ')}
 box.innerHTML=`<div class="muted tiny">YOUR CIRCLE THIS WEEK</div><strong>${p+r+storyCount+likeCount+followCount?'Here is what happened around your Circle.':'A fresh week in your Circle.'}</strong><div class="cu-recap-grid"><div class="cu-recap-stat"><strong>${p}</strong><span>New posts since last visit</span></div><div class="cu-recap-stat"><strong>${r}</strong><span>New Reels since last visit</span></div><div class="cu-recap-stat"><strong>${n}</strong><span>Notifications since last visit</span></div><div class="cu-recap-stat"><strong>${storyCount}</strong><span>Your Stories this week</span></div><div class="cu-recap-stat"><strong>${likeCount}</strong><span>Reactions on your posts</span></div><div class="cu-recap-stat"><strong>${followCount}</strong><span>New followers</span></div></div>${newPeople?`<p class="muted tiny" style="margin:8px 0 0">New around your profile: ${escapeHTML(newPeople)}${followCount>4?' and others':''}</p>`:''}<p class="muted tiny" style="margin:9px 0 0">A real activity summary. No fake alerts or engagement pressure.</p>`;
 try{localStorage.setItem(key,now.toISOString())}catch(e){}
}

function circleUpLevelInfo(xp){const level=1+Math.floor(Math.sqrt(Math.max(0,xp)/100));const start=(level-1)*(level-1)*100;const next=level*level*100;return {level,start,next,percent:Math.max(0,Math.min(100,((xp-start)/(next-start))*100))}}
async function renderVault(){
 const root=$('viewContent');root.innerHTML='<section class="panel empty">Loading your Vault…</section>';
 const [catalogRes,progressRes,earnedRes,loadoutRes,equippedRes,postsRes,commentsRes,reelsRes,pollsRes]=await Promise.all([
  db.from('circleup_achievement_catalog').select('*').order('sort_order'),
  db.from('circleup_member_progress').select('xp,level').eq('user_id',currentUser.id).maybeSingle(),
  db.from('circleup_member_achievements').select('achievement_code,unlocked_at').eq('user_id',currentUser.id),
  db.from('circleup_member_loadout').select('equipped_title_code').eq('user_id',currentUser.id).maybeSingle(),
  db.from('circleup_member_equipped_badges').select('achievement_code').eq('user_id',currentUser.id),
  db.from('posts').select('id',{count:'exact',head:true}).eq('author_id',currentUser.id),
  db.from('comments').select('id',{count:'exact',head:true}).eq('author_id',currentUser.id),
  db.from('reels').select('id',{count:'exact',head:true}).eq('user_id',currentUser.id),
  db.from('polls').select('id',{count:'exact',head:true}).eq('creator_id',currentUser.id)
 ]);
 const errors=[catalogRes,progressRes,earnedRes,loadoutRes,equippedRes,postsRes,commentsRes,reelsRes,pollsRes].filter(x=>x.error);
 if(errors.length)throw new Error('Could not load your Vault: '+errors[0].error.message);
 const catalog=catalogRes.data||[],earned=earnedRes.data||[],earnedSet=new Set(earned.map(x=>x.achievement_code)),equippedSet=new Set((equippedRes.data||[]).map(x=>x.achievement_code));
 const xp=progressRes.data?.xp||0,info=circleUpLevelInfo(xp),loadout=loadoutRes.data||{};
 const counts={posts:postsRes.count||0,comments:commentsRes.count||0,reels:reelsRes.count||0,polls:pollsRes.count||0};
 const seasonalCounts={};
 await Promise.all(catalog.filter(a=>a.is_seasonal).map(async a=>{
  const spec=a.requirement_key==='posts'?['posts','author_id']:a.requirement_key==='comments'?['comments','author_id']:a.requirement_key==='reels'?['reels','user_id']:a.requirement_key==='polls'?['polls','creator_id']:null;
  if(spec){let q=db.from(spec[0]).select('id',{count:'exact',head:true}).eq(spec[1],currentUser.id);if(a.season_start_at)q=q.gte('created_at',a.season_start_at);if(a.season_end_at)q=q.lt('created_at',a.season_end_at);const r=await q;if(r.error)throw r.error;seasonalCounts[a.code]=r.count||0;}
  else if(a.requirement_key==='allrounder'){const checks=await Promise.all([db.from('posts').select('id',{count:'exact',head:true}).eq('author_id',currentUser.id),db.from('comments').select('id',{count:'exact',head:true}).eq('author_id',currentUser.id),db.from('reels').select('id',{count:'exact',head:true}).eq('user_id',currentUser.id),db.from('polls').select('id',{count:'exact',head:true}).eq('creator_id',currentUser.id)].map(async q=>{let x=q;if(a.season_start_at)x=x.gte('created_at',a.season_start_at);if(a.season_end_at)x=x.lt('created_at',a.season_end_at);return x}));if(checks.some(x=>x.error))throw checks.find(x=>x.error).error;seasonalCounts[a.code]=checks.every(x=>(x.count||0)>0)?1:0;}
 }));
 const currentTitle=catalog.find(x=>x.code===loadout.equipped_title_code);
 const titles=catalog.filter(x=>x.is_title&&earnedSet.has(x.code));
 const achievements=catalog.map(a=>{const unlocked=earnedSet.has(a.code),now=Date.now(),startAt=a.season_start_at?new Date(a.season_start_at).getTime():null,endAt=a.season_end_at?new Date(a.season_end_at).getTime():null;const seasonStatus=a.is_seasonal?(a.is_active===false?'RETIRED':startAt&&now<startAt?'UPCOMING':endAt&&now>=endAt?'ENDED':'SEASONAL'):null;let current=a.admin_only?0:(a.is_seasonal?(seasonalCounts[a.code]||0):0);if(!a.admin_only&&!a.is_seasonal){if(a.requirement_key==='allrounder')current=counts.posts>0&&counts.comments>0&&counts.reels>0&&counts.polls>0?1:0;else current=counts[a.requirement_key]||0;}const progress=a.admin_only?0:Math.min(100,Math.round(current/Math.max(1,a.requirement_count)*100));return `<article class="cu-achievement ${unlocked?'unlocked':'locked'}"><div class="cu-achievement-icon">${achievementSymbolHTML(a,40)}</div><div class="cu-pill">${escapeHTML(a.rarity)} · ${unlocked?'UNLOCKED':(a.admin_only?'ADMIN AWARD ONLY':(seasonStatus||'LOCKED'))}</div><h3 style="margin:8px 0 4px">${escapeHTML(a.name)}</h3><p class="muted tiny" style="margin:0">${escapeHTML(a.description)}</p>${a.is_seasonal?`<div class="muted tiny" style="margin-top:7px">${startAt?'Starts '+new Date(startAt).toLocaleDateString():'No start date'} · ${endAt?'Ends '+new Date(endAt).toLocaleDateString():'No end date'}</div>`:''}${unlocked?`<div class="cu-achievement-actions"><button class="secondary small ${equippedSet.has(a.code)?'cu-equipped':''}" onclick="toggleVaultBadge('${a.code}')">${equippedSet.has(a.code)?'Unequip badge':'Equip badge'}</button>${a.is_title?`<button class="secondary small" onclick="equipVaultTitle('${a.code}')">Equip title</button>`:''}</div>`:a.admin_only?`<div class="muted tiny" style="margin-top:8px">This badge cannot be earned through activity. It must be bestowed by a CircleUp admin.</div>`:`<div class="cu-levelbar"><span style="width:${progress}%"></span></div><div class="muted tiny">${a.requirement_key==='allrounder'?(current?'Complete':'Try posts, comments, Reels, and polls'):Math.min(current,a.requirement_count)+' / '+a.requirement_count} · ${a.is_seasonal?'season progress':'+'+a.xp_reward+' XP'}</div>`}</article>`}).join('');
 const equippedBadges=catalog.filter(a=>equippedSet.has(a.code));
 root.innerHTML=`<section class="panel"><div class="compose-foot"><div><div class="muted tiny">CIRCLEUP PROGRESSION</div><h2 style="margin:3px 0">Your Vault</h2><p class="muted tiny">Your achievements, purchased profile badges, titles, and permanent CircleUp items.</p></div><span class="cu-pill">LEVEL ${info.level}</span></div><div class="split"><div class="cu-stat"><strong>${xp.toLocaleString()}</strong><span>Total XP</span></div><div class="cu-stat"><strong>${earned.length}</strong><span>Achievements</span></div><div class="cu-stat"><strong>${equippedBadges.length}/3</strong><span>Equipped badges</span></div></div><div class="compose-foot" style="margin-top:14px"><strong>Level ${info.level}</strong><span class="muted tiny">${Math.max(0,info.next-xp)} XP to level ${info.level+1}</span></div><div class="cu-levelbar"><span style="width:${info.percent}%"></span></div><div class="muted tiny">Progress is earned from posts, comments, Reels, and polls. Daily XP is capped to discourage spam.</div></section>
 <section class="panel"><h3 class="section-title">Equipped identity</h3><div class="cu-loadout-row"><span class="cu-pill">TITLE · ${escapeHTML(currentTitle?.name||'Rookie')}</span>${equippedBadges.length?equippedBadges.map(a=>`<span class="cu-pill">${a.symbol_image_url?`<img src="${escapeHTML(a.symbol_image_url)}" alt="" style="width:18px;height:18px;object-fit:contain;vertical-align:middle">`:escapeHTML(a.icon)} ${escapeHTML(a.name)}</span>`).join(''):'<span class="muted tiny">No badges equipped yet.</span>'}</div><div class="field" style="margin-top:12px"><label for="vaultTitleSelect">Choose your title</label><select id="vaultTitleSelect"><option value="">Rookie (default)</option>${titles.map(t=>`<option value="${escapeHTML(t.code)}" ${loadout.equipped_title_code===t.code?'selected':''}>${escapeHTML(t.name)}</option>`).join('')}</select></div><button onclick="saveVaultTitle()">Save title</button><p class="muted tiny">Equip up to three earned badges. Titles and badges can only be equipped after unlocking them.</p><div class="cu-vault-cosmetics" style="margin-top:18px;padding-top:15px;border-top:1px solid rgba(128,181,145,.28)"><h3 class="section-title">Inventory</h3><p class="muted tiny">Your permanent CircleUp cosmetics from Christmas, Halloween, and Easter Shops. Equip or unequip supported items here; profile badges are managed with your other badges.</p><div id="cuOwnedItems"><span class="muted tiny">Loading cosmetics…</span></div></div></section>
 <section class="panel" id="weeklyCircleChallenges"><div class="muted tiny">THIS WEEK · FRIENDS ONLY</div><h3 class="section-title">Weekly Circle challenges</h3><p class="muted tiny">Small creative goals, not an endless grind. Progress resets each Monday.</p><div class="empty">Loading this week's challenges…</div></section>
 <section class="panel"><div class="compose-foot"><h3 class="section-title">Badges &amp; achievements</h3><span class="muted tiny">${earned.length} / ${catalog.length} unlocked</span></div><div class="cu-achievement-grid">${achievements}</div></section>`;await loadChristmasInventory(null,null);await renderWeeklyCircleChallenges();
}
async function saveVaultTitle(){const code=$('vaultTitleSelect')?.value||null;const {error}=await db.from('circleup_member_loadout').upsert({user_id:currentUser.id,equipped_title_code:code},{onConflict:'user_id'});if(error){alert('Could not save title: '+error.message);return}await renderVault()}
async function equipVaultTitle(code){const select=$('vaultTitleSelect');if(select){select.value=code;return saveVaultTitle()}const {error}=await db.from('circleup_member_loadout').upsert({user_id:currentUser.id,equipped_title_code:code},{onConflict:'user_id'});if(error){alert('Could not equip title: '+error.message);return}await renderVault()}
async function toggleVaultBadge(code){const {data:rows,error:readError}=await db.from('circleup_member_equipped_badges').select('achievement_code').eq('user_id',currentUser.id);if(readError){alert(readError.message);return}const existing=(rows||[]).some(x=>x.achievement_code===code);if(existing){const {error}=await db.from('circleup_member_equipped_badges').delete().eq('user_id',currentUser.id).eq('achievement_code',code);if(error){alert('Could not unequip badge: '+error.message);return}}else{if((rows||[]).length>=3){alert('You can equip up to three badges. Unequip one first.');return}const {error}=await db.from('circleup_member_equipped_badges').insert({user_id:currentUser.id,achievement_code:code});if(error){alert('Could not equip badge: '+error.message);return}}await renderVault()}
