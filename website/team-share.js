'use strict';
// Shared projects on the Team page: the two dialogs that open chosen coatings to another company.
// A project is its own space: guests see it and nothing else of the company (docs/ACCOUNTS-DESIGN.md, section 16).
(() => {
  const A = window.AccountClient, K = window.AccountCore;
  const make = (tag, props, parent) => { const n = Object.assign(document.createElement(tag), props || {}); if (parent) parent.append(n); return n; };
  function dialog(title) {
    const d = make('dialog', { className: 'acct-dialog t-share' }, document.body), box = make('div', {}, d);
    d.setAttribute('aria-label', title); make('h2', { textContent: title }, box);
    d.addEventListener('close', () => d.remove());
    return { d, box };
  }
  const field = (parent, text, props) => make('input', { type: 'text', autocomplete: 'off', ...props }, make('label', { className: 'acct-field', textContent: text }, parent));
  const link = (parent, text, onclick, danger) => make('button', { type: 'button', className: 'acct-link' + (danger ? ' acct-danger' : ''), textContent: text, onclick }, parent);
  const small = (parent, text) => make('p', { className: 'acct-small', textContent: text }, parent);

  // Copies chosen coatings of a company into a new or existing project.
  // { company, projects (of this company), items: [{ id, name, design, format_version }], selected, done(projectId, isNew, count) }
  function share({ company, projects, items, selected, done }) {
    const { d, box } = dialog('Share with another company'), manage = K.canManage(company.role);
    make('p', { textContent: `The coatings you tick are copied into a project. Guests see that project only, never the rest of ${company.name}: no earlier versions, notes or other designs.` }, box);
    const form = make('form', { noValidate: true }, box);
    const l = make('label', { className: 'acct-field', textContent: 'Project', hidden: !projects.length }, form), where = make('select', {}, l);
    if (manage) where.add(new Option('New project', ''));
    for (const p of projects) where.add(new Option(p.name, p.id));
    const name = field(form, 'Project name, visible to the guests', { maxLength: 120 }), show = () => { name.parentElement.hidden = !!where.value; };
    where.addEventListener('change', show); show();
    const set = make('fieldset', { className: 't-ticks' }, form); make('legend', { textContent: 'Coatings to copy' }, set);
    for (const r of items) { const c = make('label', { className: 'acct-check' }, set); make('input', { type: 'checkbox', value: r.id, checked: r.id === selected }, c); c.append(r.name); }
    const error = make('p', { role: 'alert' }, form), row = make('p', { className: 'acct-actions' }, form);
    const go = make('button', { type: 'submit', className: 'btn', textContent: 'Copy to the project' }, row); link(row, 'Cancel', () => d.close());
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const chosen = items.filter(r => set.querySelector(`input[value="${r.id}"]`).checked);
      if (!where.value && name.value.trim().length < 2) { error.textContent = 'Give the project a name.'; name.focus(); return; }
      if (!chosen.length) { error.textContent = 'Tick at least one coating.'; return; }
      go.disabled = true; error.textContent = '';
      let id = where.value, fresh = false, copied = 0;
      try {
        if (!id) {
          id = await A.createProject(company.id, name.value); fresh = true;
          try { await A.companyKey(id); } catch (e) { await A.deleteOrg(id).catch(() => {}); id = ''; throw e; }   // no passphrase chosen: no project left behind
        }
        for (const r of chosen) { await A.save('coating', { name: r.name, data: r.design, formatVersion: r.format_version, orgId: id, note: '' }); copied++; }
        d.close(); done(id, fresh, copied);
      } catch (e) {
        go.disabled = false;
        if (fresh && id) { d.close(); done(id, true, copied, K.explain(e)); }
        else if (!(e && e.code === 'vault_cancel')) error.textContent = (copied ? `${copied} copied, then: ` : '') + K.explain(e);
      }
    });
    d.showModal(); (projects.length ? where : name).focus();
  }

  // The guests of a project: who is in, invitations, and the project itself. For owners and admins of the host.
  // { project, changed(), gone(), newKey() }
  function guests({ project, changed, gone, newKey }) {
    const { d, box } = dialog(`Guests of “${project.name}”`);
    make('p', { textContent: `Guests see this project only. Everyone at ${project.host_name} can see it too.` }, box);
    const error = make('p', { role: 'alert' }), list = make('ul', { className: 'acct-list' }, box);
    const attempt = async work => { error.textContent = ''; try { await work(); } catch (e) { if (!(e && e.code === 'vault_cancel')) error.textContent = K.explain(e); } };
    async function draw() {
      const [people, open] = await Promise.all([A.projectPeople(project.id), A.invites(project.id)]);
      list.replaceChildren();
      const inside = people.filter(p => p.guest), waiting = open.filter(i => !i.accepted_at && new Date(i.expires_at) > new Date());
      if (!inside.length && !waiting.length) make('li', { className: 'acct-meta', textContent: 'No guests yet.' }, list);
      for (const p of inside) {
        const li = make('li', {}, list); make('span', { className: 'acct-name', textContent: `${p.email} · ${p.company}` }, li);
        const role = make('select', {}, li); role.setAttribute('aria-label', 'What ' + p.email + ' can do');
        for (const [r, text] of Object.entries(K.GUEST_ROLES)) role.add(new Option(text, r, false, r === p.role));
        role.addEventListener('change', () => attempt(async () => { try { await A.setRole(project.id, p.user_id, role.value); } finally { await draw(); } changed(); }));
        link(li, 'Remove', () => attempt(async () => {
          if (!confirm(`Remove ${p.email} from “${project.name}”? They can no longer open it here. Copies they made stay with them. If the project goes on, then set a new project passphrase.`)) return;
          await A.removeMember(project.id, p.user_id); await draw(); changed();
        }), true);
      }
      for (const i of waiting) {
        const li = make('li', {}, list); make('span', { className: 'acct-name', textContent: `${i.email} · ${i.company}` }, li);
        make('span', { className: 'acct-meta', textContent: `Invited, ${K.GUEST_ROLES[i.role].toLowerCase()}` }, li);
        link(li, 'Withdraw', () => attempt(async () => { await A.withdrawInvite(i.id); await draw(); }));
      }
    }
    make('h3', { textContent: 'Invite a guest' }, box);
    const form = make('form', { noValidate: true }, box), row = make('div', { className: 'acct-row' }, form);
    const mail = field(row, 'Their email', { type: 'email', maxLength: 254 }), firm = field(row, 'Their company', { maxLength: 80 });
    const role = make('select', {}, make('label', { className: 'acct-field', textContent: 'They' }, form));
    role.add(new Option('Can comment: see designs and versions, write notes', 'commenter')); role.add(new Option('Can edit: also change designs and add new ones', 'member'));
    const act = make('p', { className: 'acct-actions' }, form); make('button', { type: 'submit', className: 'btn', textContent: 'Make an invitation link' }, act);
    const out = make('div', { hidden: true }, form);
    form.addEventListener('submit', event => {
      event.preventDefault();
      const to = mail.value.trim();
      if (!K.emailOk(to)) { error.textContent = 'Enter their email address.'; mail.focus(); return; }
      if (!firm.value.trim()) { error.textContent = 'Write the company of the guest. Everyone in the project sees it beside their name.'; firm.focus(); return; }
      attempt(async () => {
        const url = await A.createInvite(project.id, to, role.value, firm.value);
        out.replaceChildren(); small(out, `Send this link to ${to} yourself. It works once, only for that address, for 7 days, and is shown only now. Give them the project passphrase another way, for example by phone.`);
        const r = make('div', { className: 'acct-invite-link' }, out), input = make('input', { type: 'text', readOnly: true, value: url, ariaLabel: 'Invitation link' }, r);
        const copy = make('button', { type: 'button', className: 'btn btn-quiet', textContent: 'Copy', onclick: async () => { try { await navigator.clipboard.writeText(url); copy.textContent = 'Copied'; } catch (_) { input.select(); } } }, r);
        out.hidden = false; mail.value = ''; await draw(); out.scrollIntoView({ block: 'nearest' });
      });
    });
    box.append(error);
    const more = make('p', { className: 'acct-actions t-more' }, box);
    link(more, 'Rename', () => attempt(async () => { const n = prompt('Project name, visible to the guests', project.name); if (n === null) return; if (n.trim().length < 2) throw { message: 'violates check' }; await A.updateOrg(project.id, { name: n }); d.close(); changed(true); }));
    link(more, 'New passphrase', () => attempt(async () => { await newKey(); d.close(); }));
    link(more, 'Delete the project', () => attempt(async () => {
      if (!confirm(`Delete “${project.name}” with its coatings, versions and notes, for you and for the guests? The originals in ${project.host_name} stay.`)) return;
      await A.deleteOrg(project.id); d.close(); gone();
    }), true);
    link(more, 'Close', () => d.close());
    attempt(draw); d.showModal();
  }
  window.TeamShare = Object.freeze({ share, guests });
})();
