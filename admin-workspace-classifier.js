/* Maps existing admin content panels into their owning workspace. */
function classifyAdminWorkspaceNode(el){
 const id=(el.id||'').toLowerCase();
 const heading=(el.querySelector('h1,h2,h3,h4,summary')?.textContent||el.getAttribute('aria-label')||'').replace(/\s+/g,' ').trim().toLowerCase();
 const text=(id+' '+heading+' '+(el.className?.toString()||'')).toLowerCase();
 const has=(...words)=>words.some(w=>text.includes(w));
 if(has('officialpostcomposer','officialinboxpanel','official account','official circleup announcements','official inbox','staffmessenger','staff messages','department group chats','department chats'))return 'communications';
 if(has('seasonal badge','seasonal title','seasonal achievement','seasonal controls','seasonal catalog','holiday','winter','christmas','easter','halloween','seasonal shop','whole-app holiday','holiday theme','trick-or-treat'))return 'seasonal';
 if(has('adminusers','banemail','staff','cu-staff','restriction','member accounts','email bans','members & access','feature access','appointments','department group','workbench','task board'))return 'people';
 if(has('adminposts','admincomments','adminreports','adminstories','adminpolls','moderation','blocked-word','reports queue','content review','post moderation','comment moderation','stories moderation','polls and voting'))return 'moderation';
 if(has('lockdown','security','risk flag','deleted post','activitylog','activity & ban history','messagearchive','message archive','appeal','verification','enforcement history'))return 'security';
 if(has('snowflake','achievement','badge','title','catalog','seasonal badge','custom earnable'))return 'rewards';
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

window.adminSectionForNode = classifyAdminWorkspaceNode;
