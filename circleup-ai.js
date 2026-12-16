/* A.E.G.I.S. — full-page workspace with private per-account conversations. */
(() => {
  const MODEL_LABEL = 'GPT-OSS 20B · Groq';
  const STYLE_OPTIONS = [
    ['adaptive', 'Adaptive'],
    ['friendly', 'Friendly'],
    ['professional', 'Professional'],
    ['creative', 'Creative'],
    ['concise', 'Concise']
  ];
  const state = {
    conversations: [], currentId: null, messages: [], memories: [], preferences: { response_style: 'adaptive', memory_enabled: true },
    busy: false, mobilePanelOpen: false, search: '', notice: '', noticeError: false, loadedUserId: null, mode: 'chat', images: []
  };

  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const shortDate = value => {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    return d.toDateString() === now.toDateString() ? d.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}) : d.toLocaleDateString([], {month:'short',day:'numeric'});
  };
  const activeConversation = () => state.conversations.find(c => c.id === state.currentId);

  async function loadWorkspace() {
    if (!currentUser) throw new Error('Please sign in to use A.E.G.I.S.');
    const [conversations, memories, preferences] = await Promise.all([
      db.from('circleup_ai_conversations').select('id,title,created_at,updated_at').eq('user_id', currentUser.id).order('updated_at', {ascending:false}).limit(100),
      db.from('circleup_ai_memories').select('id,memory_text,created_at').eq('user_id', currentUser.id).order('created_at', {ascending:false}).limit(50),
      db.from('circleup_ai_preferences').select('response_style,memory_enabled').eq('user_id', currentUser.id).maybeSingle()
    ]);
    if (conversations.error) throw conversations.error;
    if (memories.error) throw memories.error;
    if (preferences.error) throw preferences.error;
    state.conversations = conversations.data || [];
    state.memories = memories.data || [];
    state.preferences = preferences.data || {response_style:'adaptive',memory_enabled:true};
    state.loadedUserId = currentUser.id;
    if (!state.conversations.some(c => c.id === state.currentId)) state.currentId = state.conversations[0]?.id || null;
    state.messages = state.currentId ? await fetchMessages(state.currentId) : [];
    state.images = state.currentId ? await fetchImages(state.currentId) : [];
  }

  async function fetchImages(conversationId) {
    const {data,error}=await db.from('circleup_ai_generated_images').select('id,prompt,image_base64,created_at').eq('conversation_id',conversationId).eq('user_id',currentUser.id).order('created_at',{ascending:true}).limit(10);
    if(error) throw error;
    return data || [];
  }

  async function fetchMessages(conversationId) {
    const {data,error} = await db.from('circleup_ai_messages').select('id,role,content,created_at').eq('conversation_id',conversationId).eq('user_id',currentUser.id).order('created_at',{ascending:true}).limit(150);
    if (error) throw error;
    return data || [];
  }

  async function createConversation() {
    const {data,error} = await db.from('circleup_ai_conversations').insert({user_id:currentUser.id,title:'New chat'}).select('id,title,created_at,updated_at').single();
    if (error) throw error;
    state.conversations.unshift(data);
    state.currentId = data.id;
    state.messages = [];
    state.images = [];
    state.notice = '';
    render();
    document.getElementById('cuaiPrompt')?.focus();
    return data;
  }

  function renderConversationList() {
    const list = state.conversations.filter(c => c.title.toLowerCase().includes(state.search.toLowerCase()));
    if (!list.length) return `<div class="cuai-list-empty">${state.search ? 'No matching chats.' : 'Your chats will appear here.'}</div>`;
    return list.map(c => `<div class="cuai-chat-row ${c.id===state.currentId?'is-active':''}">
      <button class="cuai-chat-select" data-ai-action="select" data-id="${esc(c.id)}" title="Open ${esc(c.title)}"><span class="cuai-chat-glyph">◌</span><span class="cuai-chat-title">${esc(c.title)}</span><span class="cuai-chat-date">${esc(shortDate(c.updated_at))}</span></button>
      <button class="cuai-chat-more" data-ai-action="rename" data-id="${esc(c.id)}" aria-label="Rename chat" title="Rename">···</button>
      <button class="cuai-chat-delete" data-ai-action="delete" data-id="${esc(c.id)}" aria-label="Delete chat" title="Delete">×</button>
    </div>`).join('');
  }

  function renderMessages() {
    if (!state.messages.length && !state.images.length && !state.busy) return `<div class="cuai-welcome"><div class="cuai-mark">C<span>✦</span></div><p class="cuai-eyebrow">A.E.G.I.S.</p><h2>What can I help you with?</h2><p class="cuai-welcome-copy">Ask a question, work through an idea, or get help planning something. I'll explain when I'm unsure.</p><div class="cuai-suggestions">
      <button data-ai-action="suggest" data-text="Help me brainstorm a new idea for CircleUp.">Brainstorm a CircleUp idea</button>
      <button data-ai-action="suggest" data-text="Explain a difficult topic in a simple way.">Explain something simply</button>
      <button data-ai-action="suggest" data-text="Help me make a plan for a project.">Plan a project</button>
    </div></div>`;
    const rows = state.messages.map(m => `<article class="cuai-message ${m.role==='user'?'from-user':'from-ai'}"><div class="cuai-message-avatar">${m.role==='user'?'YOU':'C'}</div><div class="cuai-message-body"><div class="cuai-message-label">${m.role==='user'?'You':'A.E.G.I.S.'} <span>${esc(shortDate(m.created_at))}</span></div><div class="cuai-message-text">${esc(m.content)}</div></div></article>`).join('');
    const imageCards = state.images.map(img => `<article class="cuai-generated-image"><div class="cuai-image-caption">Generated image <span>${esc(shortDate(img.created_at))}</span></div><img src="data:image/jpeg;base64,${img.image_base64}" alt="AI-generated image: ${esc(img.prompt)}" loading="lazy"><p>${esc(img.prompt)}</p><a href="data:image/jpeg;base64,${img.image_base64}" download="circleup-ai-image-${esc(img.id)}.jpg">Download image</a></article>`).join('');
    return rows + imageCards + (state.busy ? `<article class="cuai-message from-ai"><div class="cuai-message-avatar">C</div><div class="cuai-message-body"><div class="cuai-message-label">A.E.G.I.S.</div><div class="cuai-typing"><i></i><i></i><i></i><span>Thinking</span></div></div></article>` : '');
  }

  function renderMemoryModal() {
    return `<div class="cuai-modal-backdrop" data-ai-action="close-modal"><section class="cuai-modal" role="dialog" aria-modal="true" aria-labelledby="cuaiMemoryTitle" data-ai-modal="1">
      <div class="cuai-modal-head"><div><p class="cuai-eyebrow">PERSONAL CONTEXT</p><h2 id="cuaiMemoryTitle">A.E.G.I.S. Memory</h2></div><button class="cuai-icon-button" data-ai-action="close-modal" aria-label="Close">×</button></div>
      <p class="cuai-modal-copy">Only save details you want A.E.G.I.S. to use in future chats. Memories are private to your account and are never added automatically.</p>
      <form id="cuaiMemoryForm" class="cuai-memory-form"><textarea id="cuaiMemoryInput" maxlength="700" rows="3" placeholder="Example: I prefer explanations with short steps."></textarea><div class="cuai-form-foot"><span>Up to 700 characters</span><button type="submit">Save memory</button></div></form>
      <div class="cuai-memory-list">${state.memories.length ? state.memories.map(m=>`<div class="cuai-memory-item"><p>${esc(m.memory_text)}</p><button data-ai-action="delete-memory" data-id="${esc(m.id)}" aria-label="Delete memory">Delete</button></div>`).join('') : '<div class="cuai-list-empty">No saved memories yet.</div>'}</div>
    </section></div>`;
  }

  function render() {
    const root = document.getElementById('viewContent');
    if (!root) return;
    const conversation = activeConversation();
    root.innerHTML = `<section class="cuai-shell ${state.mobilePanelOpen?'panel-open':''}">
      <aside class="cuai-sidebar">
        <div class="cuai-side-brand"><div class="cuai-brand-mark">C</div><div><strong>A.E.G.I.S.</strong><span>Intelligent Ai assistant</span></div><button class="cuai-icon-button cuai-mobile-close" data-ai-action="toggle-panel" aria-label="Close chat list">×</button></div>
        <button class="cuai-new-chat" data-ai-action="new-chat"><span>＋</span> New chat</button>
        <label class="cuai-search"><span>⌕</span><input id="cuaiSearch" type="search" placeholder="Search converations" value="${esc(state.search)}"></label>
        <div class="cuai-history-heading">RECENT CONVERSATIONS</div><div class="cuai-chat-list">${renderConversationList()}</div>
        <div class="cuai-side-bottom">
          <button class="cuai-side-tool" data-ai-action="memories"><span>✧</span><span><strong>A.E.G.I.S. memories</strong><small>${state.memories.length} saved</small></span><b>›</b></button>
          <label class="cuai-style-setting"><span>Personality</span><select id="cuaiStyle">${STYLE_OPTIONS.map(([v,l])=>`<option value="${v}" ${state.preferences.response_style===v?'selected':''}>${l}</option>`).join('')}</select></label>
          <label class="cuai-memory-toggle"><input id="cuaiMemoryEnabled" type="checkbox" ${state.preferences.memory_enabled!==false?'checked':''}><span>Use saved memories in chats</span></label>
          <button class="cuai-back" data-ai-action="back">← Back to CircleUp</button>
        </div>
      </aside>
      <div class="cuai-backdrop" data-ai-action="toggle-panel"></div>
      <main class="cuai-main">
        <header class="cuai-header"><div class="cuai-header-left"><button class="cuai-icon-button cuai-mobile-menu" data-ai-action="toggle-panel" aria-label="Open chat list">☰</button><div><p class="cuai-eyebrow">CIRCLEUP / A.E.G.I.S.</p><h1>${esc(conversation?.title || 'New conversation')}</h1></div></div><div class="cuai-header-right"><span class="cuai-model-pill"><i></i>${state.mode==='image'?'FLUX.1 · Image AI':MODEL_LABEL}</span><button class="cuai-back-top" data-ai-action="back">Exit A.E.G.I.S.</button></div></header>
        <div class="cuai-notice ${state.noticeError?'is-error':''}" id="cuaiNotice" ${state.notice?'':'hidden'}>${esc(state.notice)}</div>
        <div class="cuai-messages" id="cuaiMessages">${renderMessages()}</div>
        <div class="cuai-composer-wrap"><div class="cuai-mode-switch"><button type="button" data-ai-action="mode-chat" class="${state.mode==='chat'?'is-active':''}">Chat</button><button type="button" data-ai-action="mode-image" class="${state.mode==='image'?'is-active':''}">✦ Create image</button></div><form id="cuaiSendForm" class="cuai-composer"><textarea id="cuaiPrompt" rows="1" maxlength="${state.mode==='image'?2048:4000}" placeholder="${state.mode==='image'?'Describe the image you want to create…':'Message CircleUp AI…'}" ${state.busy?'disabled':''}></textarea><button type="submit" ${state.busy?'disabled':''} aria-label="${state.mode==='image'?'Generate image':'Send message'}">${state.busy?'…':state.mode==='image'?'✦':'↑'}</button></form><div class="cuai-disclaimer">${state.mode==='image'?'Images are generated with FLUX.1 and saved to your private CircleUp AI history.':'Chats are saved to your CircleUp account. Messages are sent to Groq to generate replies. Don’t include passwords or sensitive personal information.'}</div></div>
      </main>
      ${root.querySelector('.cuai-modal-backdrop') || ''}
    </section>`;
    if (state.modalOpen) root.insertAdjacentHTML('beforeend', renderMemoryModal());
    bindEvents(root);
    scrollMessages();
  }

  function scrollMessages() {
    const box = document.getElementById('cuaiMessages');
    if (box) requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; });
  }

  function setNotice(message, error=false) {
    state.notice = message || '';
    state.noticeError = error;
    const box = document.getElementById('cuaiNotice');
    if (box) { box.textContent = state.notice; box.hidden = !state.notice; box.classList.toggle('is-error',error); }
  }

  function bindEvents(root) {
    root.onclick = async event => {
      const button = event.target.closest('[data-ai-action]');
      if (!button) return;
      const action = button.dataset.aiAction;
      const id = button.dataset.id;
      try {
        if (action === 'back') { showView('home'); return; }
        if (action === 'mode-chat') { state.mode='chat'; render(); return; }
        if (action === 'mode-image') { state.mode='image'; render(); document.getElementById('cuaiPrompt')?.focus(); return; }
        if (action === 'toggle-panel') { state.mobilePanelOpen = !state.mobilePanelOpen; render(); return; }
        if (action === 'new-chat') { await createConversation(); state.mobilePanelOpen=false; return; }
        if (action === 'select') { state.currentId=id; state.messages=await fetchMessages(id); state.images=await fetchImages(id); state.notice=''; state.mobilePanelOpen=false; render(); return; }
        if (action === 'suggest') { const prompt=document.getElementById('cuaiPrompt'); if(prompt){prompt.value=button.dataset.text||'';prompt.focus();} return; }
        if (action === 'rename') {
          const item=state.conversations.find(c=>c.id===id); if(!item)return;
          const next=window.prompt('Rename this chat:',item.title); if(next===null)return;
          const title=next.trim().slice(0,80); if(!title)throw new Error('Chat titles cannot be empty.');
          const {error}=await db.from('circleup_ai_conversations').update({title,updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',currentUser.id); if(error)throw error;
          item.title=title; render(); return;
        }
        if (action === 'delete') {
          if(!window.confirm('Delete this chat and its messages? This cannot be undone.'))return;
          const {error}=await db.from('circleup_ai_conversations').delete().eq('id',id).eq('user_id',currentUser.id); if(error)throw error;
          state.conversations=state.conversations.filter(c=>c.id!==id);
          if(state.currentId===id){state.currentId=state.conversations[0]?.id||null;state.messages=state.currentId?await fetchMessages(state.currentId):[];state.images=state.currentId?await fetchImages(state.currentId):[];}
          render(); return;
        }
        if (action === 'memories') { state.modalOpen=true; render(); return; }
        if (action === 'close-modal') { if(event.target===button || button.classList.contains('cuai-icon-button')){state.modalOpen=false;render();} return; }
        if (action === 'delete-memory') {
          const {error}=await db.from('circleup_ai_memories').delete().eq('id',id).eq('user_id',currentUser.id); if(error)throw error;
          state.memories=state.memories.filter(m=>m.id!==id); render(); return;
        }
      } catch(error) { setNotice(error.message||'That action could not be completed.',true); }
    };
    root.onsubmit = async event => {
      if (event.target.id === 'cuaiSendForm') { event.preventDefault(); await sendMessage(); }
      if (event.target.id === 'cuaiMemoryForm') { event.preventDefault(); try { await saveMemory(); } catch(error) { setNotice(error.message||'The memory could not be saved.',true); } }
    };
    root.onchange = async event => {
      if(event.target.id==='cuaiStyle') await savePreferences({response_style:event.target.value});
      if(event.target.id==='cuaiMemoryEnabled') await savePreferences({memory_enabled:event.target.checked});
    };
    root.oninput = event => {
      if(event.target.id==='cuaiSearch') { const pos=event.target.selectionStart; state.search=event.target.value; const list=root.querySelector('.cuai-chat-list'); if(list)list.innerHTML=renderConversationList(); const search=root.querySelector('#cuaiSearch'); if(search){search.focus();search.setSelectionRange(pos,pos);} }
    };
    root.onkeydown = event => {
      if(event.target.id==='cuaiPrompt' && event.key==='Enter' && !event.shiftKey){event.preventDefault();root.querySelector('#cuaiSendForm')?.requestSubmit();}
    };
  }

  async function savePreferences(patch) {
    state.preferences={...state.preferences,...patch};
    const {error}=await db.from('circleup_ai_preferences').upsert({user_id:currentUser.id,...state.preferences,updated_at:new Date().toISOString()},{onConflict:'user_id'});
    if(error) setNotice(error.message,true); else setNotice('Preferences saved.');
  }

  async function saveMemory() {
    const input=document.getElementById('cuaiMemoryInput');
    const memory=input?.value.trim();
    if(!memory)return setNotice('Enter a memory before saving.',true);
    const {data,error}=await db.from('circleup_ai_memories').insert({user_id:currentUser.id,memory_text:memory}).select('id,memory_text,created_at').single();
    if(error)throw error;
    state.memories.unshift(data); state.modalOpen=true; render();
  }

  async function sendMessage() {
    if(state.busy)return;
    if(state.mode==='image') return generateImage();
    const input=document.getElementById('cuaiPrompt');
    const content=input?.value.trim();
    if(!content)return;
    if(content.length>4000)return setNotice('Messages must be 4,000 characters or fewer.',true);
    state.notice='';
    try {
      if(!state.currentId) await createConversation();
      const conversationId=state.currentId;
      const optimistic={id:'local-'+Date.now(),role:'user',content,created_at:new Date().toISOString()};
      state.messages.push(optimistic); state.busy=true; render();
      const {data,error}=await db.functions.invoke('circleup-ai',{body:{conversation_id:conversationId,message:content}});
      if(error){let message=error.message||'CircleUp AI could not respond.';try{const details=await error.context?.json?.();message=details?.error||message;}catch{}throw new Error(message);}
      if(data?.error)throw new Error(data.error);
      if(!data?.message?.content)throw new Error('The AI service returned an empty response. Please try again.');
      state.messages=await fetchMessages(conversationId);
      const conv=state.conversations.find(c=>c.id===conversationId);
      if(conv&&data.conversation?.title)conv.title=data.conversation.title;
      if(conv)conv.updated_at=new Date().toISOString();
      state.conversations.sort((a,b)=>new Date(b.updated_at)-new Date(a.updated_at));
      state.notice='';
    } catch(error) {
      state.messages=state.currentId?await fetchMessages(state.currentId).catch(()=>state.messages):state.messages;
      state.notice=error.message||'Something went wrong while contacting CircleUp AI.';
      state.noticeError=true;
    } finally { state.busy=false; render(); }
  }

  async function generateImage() {
    if(state.busy)return;
    const input=document.getElementById('cuaiPrompt');
    const prompt=input?.value.trim();
    if(!prompt)return;
    if(prompt.length>2048)return setNotice('Image prompts must be 2,048 characters or fewer.',true);
    state.notice='';
    try {
      if(!state.currentId) await createConversation();
      const conversationId=state.currentId;
      state.busy=true; render();
      const {data,error}=await db.functions.invoke('circleup-ai-image',{body:{conversation_id:conversationId,prompt}});
      if(error){let message=error.message||'CircleUp AI could not generate that image.';try{const details=await error.context?.json?.();message=details?.error||message;}catch{}throw new Error(message);}
      if(data?.error)throw new Error(data.error);
      if(!data?.image?.id)throw new Error('The image service returned no saved image.');
      state.images=await fetchImages(conversationId);
      const conv=state.conversations.find(c=>c.id===conversationId);
      if(conv)conv.updated_at=new Date().toISOString();
      state.conversations.sort((a,b)=>new Date(b.updated_at)-new Date(a.updated_at));
      state.notice='Image created and saved to this chat.';
    } catch(error) {
      state.notice=error.message||'Something went wrong while generating the image.';
      state.noticeError=true;
    } finally { state.busy=false; render(); }
  }

  async function renderCircleUpAI() {
    const root=document.getElementById('viewContent');
    if(!root)return;
    state.busy=false; state.mobilePanelOpen=false; state.modalOpen=false; state.search=''; state.notice=''; state.mode='chat';
    root.innerHTML='<section class="cuai-loading"><div class="cuai-mark">C</div><p>Opening CircleUp AI…</p></section>';
    try { await loadWorkspace(); render(); }
    catch(error) { root.innerHTML=`<section class="cuai-load-error"><h2>CircleUp AI could not load</h2><p>${esc(error.message||'Please try again.')}</p><button onclick="showView('home')">Back to CircleUp</button></section>`; }
  }

  window.CircleUpAI = { render: renderCircleUpAI };
})();
