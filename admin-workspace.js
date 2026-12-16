/* CircleUp Owner Workspace — modular navigation/controller layer.
   Loaded after app.js so it can use the app's authenticated data/actions. */
(() => {
  const ids = ['overview','communications','people','moderation','security','rewards','seasonal','analytics'];
  const labels = {
    overview:'Overview', communications:'Communications', people:'People & staff',
    moderation:'Content review', security:'Trust & security', rewards:'Rewards',
    seasonal:'Events & seasonal', analytics:'Analytics'
  };
  const meta = {
    overview:['OPERATIONS','Your central view of CircleUp operations and priority actions.'],
    communications:['OFFICIAL CHANNELS','Publish official announcements and manage the CircleUp Administration inbox.'],
    people:['PEOPLE OPERATIONS','Manage member accounts, staff appointments, access, and enforcement workflows.'],
    moderation:['COMMUNITY STANDARDS','Review reported content and manage posts, comments, stories, polls, and blocked words.'],
    security:['TRUST & SECURITY','Review appeals, verification, account risks, audit history, and emergency controls.'],
    rewards:['MEMBER EXPERIENCE','Manage Snowflakes, achievement catalogs, badges, and titles.'],
    seasonal:['EVENT OPERATIONS','Configure seasonal themes, shops, holiday activities, and event controls.'],
    analytics:['COMMUNITY INSIGHTS','Review activity trends and community health metrics.']
  };
  const icons = {overview:'01',communications:'02',people:'03',moderation:'04',security:'05',rewards:'06',seasonal:'07',analytics:'08'};
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

  function activate(root, id, focus=false) {
    if (!ids.includes(id)) return;
    // Keep the legacy app-level tab variable in sync as renderAdminImpl
    // persists it after asynchronous dashboard loading completes.
    try { if (typeof activeAdminTab !== 'undefined') activeAdminTab = id; } catch (_) {}
    try { sessionStorage.setItem('cuOwnerAdminTab', id); } catch (_) {}
    root.dataset.activeAdminPage = id;
    root.querySelectorAll('[data-admin-page]').forEach(page => { page.hidden = page.dataset.adminPage !== id; });
    root.querySelectorAll('[data-admin-tab]').forEach(button => {
      const active = button.dataset.adminTab === id;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
      button.tabIndex = active ? 0 : -1;
    });
    const eyebrow = root.querySelector('[data-admin-eyebrow]');
    const title = root.querySelector('[data-admin-title]');
    const description = root.querySelector('[data-admin-description]');
    if (eyebrow) eyebrow.textContent = meta[id][0];
    if (title) title.textContent = labels[id];
    if (description) description.textContent = meta[id][1];
    if (focus) root.querySelector(`[data-admin-tab="${id}"]`)?.focus();
    if (typeof window.loadAdminWorkspace === 'function') window.loadAdminWorkspace(id, root);
  }

  window.buildAdminTabs = function buildAdminTabs(root) {
    if (!root || root.querySelector('.cu-admin-app')) return;
    const original = [...root.children].filter(node => node.nodeType === 1);
    const pages = {};
    const shell = document.createElement('div');
    shell.className = 'cu-admin-app';
    shell.innerHTML = `
      <aside class="cu-admin-sidebar">
        <div class="cu-admin-brand"><span class="cu-admin-brand-mark">C</span><span><strong>CircleUp</strong><small>ADMIN WORKSPACE</small></span></div>
        <button type="button" class="cu-admin-exit" data-admin-exit>← Back to CircleUp</button>
        <div class="cu-admin-identity"><span class="cu-admin-avatar">O</span><span><strong>Owner workspace</strong><small>Administrative access</small></span></div>
        <div class="cu-admin-nav-label">WORKSPACES</div>
        <nav class="cu-admin-nav" aria-label="Owner workspaces" role="tablist">
          ${ids.map(id => `<button id="cu-admin-tab-${id}" class="cu-admin-nav-item" type="button" role="tab" data-admin-tab="${id}" aria-controls="cu-admin-page-${id}" aria-selected="false" tabindex="-1"><span class="cu-admin-nav-number">${icons[id]}</span><span class="cu-admin-nav-copy"><strong>${labels[id]}</strong><small>${meta[id][0]}</small></span><span class="cu-admin-nav-chevron">›</span></button>`).join('')}
        </nav>
        <div class="cu-admin-sidebar-foot"><span class="cu-admin-status-dot"></span><span><strong>Connected workspace</strong><small>Actions remain server-authorized</small></span></div>
      </aside>
      <main class="cu-admin-main">
        <header class="cu-admin-header">
          <div><div class="cu-admin-breadcrumb">CIRCLEUP <span>/</span> ADMINISTRATION <span>/</span> <b data-admin-eyebrow>OPERATIONS</b></div><h1 data-admin-title>Overview</h1><p data-admin-description>Your central view of CircleUp operations and priority actions.</p></div>
          <div class="cu-admin-header-actions"><span class="cu-admin-session"><i></i> OWNER SESSION</span><button type="button" class="cu-admin-refresh" data-admin-refresh>Refresh data</button></div>
        </header>
        <div class="cu-admin-content" data-admin-content></div>
      </main>`;
    const content = shell.querySelector('[data-admin-content]');
    ids.forEach(id => {
      const page = document.createElement('section');
      page.className = 'cu-admin-page'; page.dataset.adminPage = id;
      page.id = `cu-admin-page-${id}`; page.setAttribute('role','tabpanel'); page.setAttribute('aria-labelledby', `cu-admin-tab-${id}`); page.hidden = true;
      pages[id] = page; content.appendChild(page);
    });
    root.replaceChildren(shell);
    original.forEach(node => {
      let section = 'overview';
      try { section = typeof window.adminSectionForNode === 'function' ? window.adminSectionForNode(node) : 'overview'; } catch (_) {}
      if (!pages[section]) section = 'overview';
      pages[section].appendChild(node);
    });
    shell.querySelector('[data-admin-exit]').addEventListener('click', () => {
      if (typeof window.showView === 'function') window.showView('home');
    });
    const nav = shell.querySelector('.cu-admin-nav');
    nav.addEventListener('click', event => {
      const button = event.target.closest('[data-admin-tab]');
      if (button) activate(shell, button.dataset.adminTab);
    });
    nav.addEventListener('keydown', event => {
      const keys = ['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'];
      if (!keys.includes(event.key)) return;
      const buttons = [...nav.querySelectorAll('[data-admin-tab]')];
      const index = buttons.indexOf(document.activeElement);
      if (index < 0) return;
      let next = index;
      if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % buttons.length;
      if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (index - 1 + buttons.length) % buttons.length;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = buttons.length - 1;
      event.preventDefault(); activate(shell, buttons[next].dataset.adminTab, true);
    });
    shell.querySelector('[data-admin-refresh]').addEventListener('click', () => {
      const button = shell.querySelector('[data-admin-refresh]');
      button.disabled = true; button.textContent = 'Refreshing…';
      Promise.resolve(typeof renderAdmin === 'function' ? renderAdmin() : null)
        .catch(error => console.error('CircleUp admin refresh failed:', error))
        .finally(() => { if (button.isConnected) { button.disabled = false; button.textContent = 'Refresh data'; } });
    });
    let initial = 'overview';
    try { const saved = sessionStorage.getItem('cuOwnerAdminTab'); if (ids.includes(saved)) initial = saved; } catch (_) {}
    activate(shell, initial);
    root.dataset.adminWorkspaceReady = 'true';
  };

  window.installOwnerDashboardInteractionGuard = function installOwnerDashboardInteractionGuard(root) {
    if (!root || root.dataset.ownerInteractionGuard === 'true') return;
    root.dataset.ownerInteractionGuard = 'true';
    root.addEventListener('submit', event => {
      if (event.target instanceof HTMLFormElement && event.target.closest('.cu-admin-app')) event.preventDefault();
    }, true);
  };
})();
