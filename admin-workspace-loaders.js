/* CircleUp Owner Workspace — on-demand feature loaders.
   This file is loaded after app.js and admin-workspace.js. It deliberately
   reuses the existing authenticated feature actions; it does not duplicate
   permissions or bypass the server-side authorization layer. */
(() => {
  const states = new WeakMap();
  const jobs = {
    communications: async (viewRoot) => {
      await requireFunction('renderStaffMessenger')(viewRoot, null, true);
      await requireFunction('renderStaffDepartmentChats')(viewRoot, null, true);
      await requireFunction('adminLoadOfficialInbox')();
    },
    people: async (viewRoot) => {
      await requireFunction('adminStaffRenderPanel')(viewRoot, false);
      await requireFunction('renderStaffJobWorkbench')(viewRoot, null, true);
      await requireFunction('renderStaffTaskBoard')(viewRoot, { ownerMode: true, position: 'director', department: 'operations' });
    },
    moderation: async (viewRoot) => {
      await requireFunction('renderModerationQueue')(viewRoot);
    },
    security: async () => {
      await requireFunction('adminLoadBannedEmails')();
      await requireFunction('adminLoadSafetyControls')();
      await Promise.all([
        requireFunction('loadAdminAppeals')(),
        requireFunction('loadAdminVerificationRequests')(),
        requireFunction('loadAdminSecurityAlerts')()
      ]);
    },
    analytics: async () => {
      await requireFunction('loadAdminAnalytics')();
    }
  };

  function requireFunction(name) {
    const fn = window[name];
    if (typeof fn !== 'function') throw new Error(`Workspace module could not find ${name}(). Check the script loading order.`);
    return fn;
  }

  function statusNode(page) {
    let node = page.querySelector('[data-workspace-load-status]');
    if (!node) {
      node = document.createElement('div');
      node.dataset.workspaceLoadStatus = 'true';
      node.className = 'cu-workspace-load-status';
      node.setAttribute('role', 'status');
      node.setAttribute('aria-live', 'polite');
      page.prepend(node);
    }
    return node;
  }

  function normalizeInjectedButtons(page) {
    page.querySelectorAll('button:not([type])').forEach(button => { button.type = 'button'; });
    const reply = page.querySelector('#officialInboxReplyButton');
    if (reply) reply.type = 'submit';
  }

  async function load(id, shell, retry = false) {
    const job = jobs[id];
    if (!job || !shell) return;
    let state = states.get(shell);
    if (!state) { state = new Map(); states.set(shell, state); }
    if (!retry && state.has(id)) return state.get(id);

    const page = shell.querySelector(`[data-admin-page="${id}"]`);
    if (!page) return;
    const status = statusNode(page);
    status.replaceChildren();
    status.textContent = 'Loading this workspace…';
    status.hidden = false;

    // Feature renderers must receive the active workspace page, not its parent.
    // Inserting into the parent caused staff panels to escape tab visibility and
    // appear above the dashboard, which made navigation look like it was jumping.
    const promise = (async () => {
      try {
        await job(page);
        normalizeInjectedButtons(page);
        status.remove();
      } catch (error) {
        console.error(`CircleUp ${id} workspace failed to load:`, error);
        status.replaceChildren();
        const message = document.createElement('p');
        message.textContent = `This workspace could not finish loading: ${error?.message || 'Unknown error'}`;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'secondary';
        button.textContent = 'Retry workspace';
        button.addEventListener('click', () => load(id, shell, true));
        status.append(message, button);
        state.delete(id);
      }
    })();
    state.set(id, promise);
    return promise;
  }

  window.loadAdminWorkspace = load;
})();
