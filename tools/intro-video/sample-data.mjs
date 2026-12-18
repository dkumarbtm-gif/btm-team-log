// A made-up team for the intro video. Every name, title, task and link here is invented: no colleague's
// real work ever appears in the video. buildState runs inside the page (it is sent as source), so it
// must not use anything from outside itself. It fills the local preview's storage before the app loads.
export function buildState(arg) {
  const viewing = arg.viewing;
  const OWNER = 'dkumar@btm-financial.com'; // the preview's owner account; shown under an invented name
  const DAY = 86400000;
  const ist = new Date(Date.now() + 5.5 * 3600000);
  const today = ist.toISOString().slice(0, 10);
  const add = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
  const dow = (d) => new Date(Date.parse(d + 'T00:00:00Z')).getUTCDay(); // 0 Sun
  const weekday = (d) => dow(d) >= 1 && dow(d) <= 5;
  const monday = add(today, -((dow(today) + 6) % 7));
  const month1 = today.slice(0, 8) + '01';
  const at = (d, h, m) => Date.parse(d + 'T00:00:00Z') + (h * 60 + m) * 60000 - 5.5 * 3600000;
  let seed = 20261217;
  const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const created = Date.now() - 90 * DAY;
  const led = Date.now() - 60 * DAY;

  const P = (email, name, title, department, lead, leadName) => ({
    email, name, admin: email === OWNER, director: false, active: true, addedAt: created, addedBy: OWNER, invitedAt: null,
    lastSignInAt: Date.now() - 3600000, hasHistory: true, lead: lead || null, leadName: leadName || null, leadSince: lead ? led : null,
    title, phone: null, photo: null, inboxSeenAt: null, department,
  });
  const people = [
    P(OWNER, 'Sam Carter', 'Managing Director', null),
    P('arao.demo@btm-financial.com', 'Asha Rao', 'Operations Lead', 'Operations'),
    P('bortiz.demo@btm-financial.com', 'Ben Ortiz', 'Operations Analyst', 'Operations', 'arao.demo@btm-financial.com', 'Asha Rao'),
    P('cnguyen.demo@btm-financial.com', 'Chloe Nguyen', 'Operations Associate', 'Operations', 'arao.demo@btm-financial.com', 'Asha Rao'),
    P('dmalhotra.demo@btm-financial.com', 'Dev Malhotra', 'Client Services Manager', 'Client Services'),
    P('ewright.demo@btm-financial.com', 'Emma Wright', 'Client Services Associate', 'Client Services', 'dmalhotra.demo@btm-financial.com', 'Dev Malhotra'),
    P('fkhan.demo@btm-financial.com', 'Farah Khan', 'Senior Accountant', 'Finance'),
    P('gsilva.demo@btm-financial.com', 'Gabriel Silva', 'Finance Analyst', 'Finance', 'fkhan.demo@btm-financial.com', 'Farah Khan'),
    P('hito.demo@btm-financial.com', 'Hana Ito', 'Compliance Associate', 'Finance', 'fkhan.demo@btm-financial.com', 'Farah Khan'),
  ];

  // Each person's own projects (names, descriptions and links are invented).
  const proj = {};
  const projects = [];
  const mk = (email, key, name, description, links) => {
    const id = `p-${key}`;
    projects.push({ id, name, active: true, order: projects.filter((p) => p.owner === email).length, owner: email, description: description || null, links: links || [] });
    (proj[email] ||= {})[name] = id;
  };
  const L = (label, path) => ({ label, url: 'https://example.com/' + path });
  mk('arao.demo@btm-financial.com', 'asha-close', 'Year-end close', 'Close the books for the year: reconciliations, accruals and sign-off.', [L('Close checklist', 'close-checklist'), L('Team folder', 'operations')]);
  mk('arao.demo@btm-financial.com', 'asha-process', 'Process improvement', 'Remove repeat steps from daily operations and write down what works.', [L('Ideas backlog', 'ops-ideas')]);
  mk('arao.demo@btm-financial.com', 'asha-vendor', 'Vendor reviews', 'Yearly check of our main suppliers: cost, service and renewal terms.', []);
  mk('bortiz.demo@btm-financial.com', 'ben-onboard', 'Client onboarding', 'A clear, same-every-time checklist for new clients.', [L('Onboarding pack', 'onboarding')]);
  mk('bortiz.demo@btm-financial.com', 'ben-reports', 'Month-end reports', 'The reports leadership reads each month.', []);
  mk('cnguyen.demo@btm-financial.com', 'chloe-data', 'Data clean-up', 'Fix duplicates and gaps in the client list.', []);
  mk('cnguyen.demo@btm-financial.com', 'chloe-onboard', 'Client onboarding', null, []);
  mk('dmalhotra.demo@btm-financial.com', 'dev-reviews', 'Client reviews', 'Quarterly review meetings with our larger clients.', [L('Review template', 'review-template')]);
  mk('dmalhotra.demo@btm-financial.com', 'dev-renew', 'Renewals', 'Keep every renewal on track, 60 days ahead.', []);
  mk('ewright.demo@btm-financial.com', 'emma-help', 'Help desk', 'Answer client questions the same day.', []);
  mk('ewright.demo@btm-financial.com', 'emma-reviews', 'Client reviews', null, []);
  mk('fkhan.demo@btm-financial.com', 'farah-close', 'Year-end close', 'Finance side of the close: bank, accruals and audit schedules.', [L('Audit schedules', 'audit-schedules')]);
  mk('fkhan.demo@btm-financial.com', 'farah-audit', 'Audit support', 'Answer the auditors and keep schedules ready.', []);
  mk('gsilva.demo@btm-financial.com', 'gabriel-budget', 'Budget 2027', 'Build and test next year’s budget model.', [L('Budget model', 'budget-2027')]);
  mk('gsilva.demo@btm-financial.com', 'gabriel-audit', 'Audit support', null, []);
  mk('hito.demo@btm-financial.com', 'hana-comp', 'Compliance checks', 'Quarterly checklist and policy sign-offs.', [L('Policy library', 'policies')]);
  mk(OWNER, 'sam-board', 'Board reporting', 'The monthly pack for the board.', [L('Board folder', 'board')]);
  mk(OWNER, 'sam-growth', 'Growth plan', null, []);

  const pool = {
    'arao.demo@btm-financial.com': ['Review the year-end close checklist', 'Approve the November reconciliations', 'Meet vendors about renewal terms', 'Update the operations playbook', 'Plan next week’s coverage', 'Sign off the month-end report'],
    'bortiz.demo@btm-financial.com': ['Prepare the client onboarding pack', 'Check the new account documents', 'Build the month-end summary', 'Fix the report totals mismatch', 'Send reminders for missing forms'],
    'cnguyen.demo@btm-financial.com': ['Remove duplicate client records', 'Fill the missing phone numbers', 'Check the onboarding forms', 'Update the contact list'],
    'dmalhotra.demo@btm-financial.com': ['Prepare the quarterly client review deck', 'Call three clients about renewals', 'Update the client contact list', 'Plan the year-end thank-you notes'],
    'ewright.demo@btm-financial.com': ['Answer open client questions', 'Log this week’s support requests', 'Draft the welcome email for new clients', 'Tidy the help desk answers'],
    'fkhan.demo@btm-financial.com': ['Prepare the audit schedules', 'Review accruals for December', 'Reconcile the bank accounts', 'Answer the auditors’ questions'],
    'gsilva.demo@btm-financial.com': ['Build the 2027 budget model', 'Check the cost centre totals', 'Update the forecast tab', 'Send the budget draft to Farah'],
    'hito.demo@btm-financial.com': ['Complete the quarterly compliance checklist', 'File the policy acknowledgements', 'Review the new vendor forms'],
    [OWNER]: ['Read the weekly team log', 'Prepare the board pack', 'Review the growth plan'],
  };
  const projOf = {
    'arao.demo@btm-financial.com': ['Year-end close', 'Process improvement', 'Vendor reviews'], 'bortiz.demo@btm-financial.com': ['Client onboarding', 'Month-end reports'],
    'cnguyen.demo@btm-financial.com': ['Data clean-up', 'Client onboarding'], 'dmalhotra.demo@btm-financial.com': ['Client reviews', 'Renewals'],
    'ewright.demo@btm-financial.com': ['Help desk', 'Client reviews'], 'fkhan.demo@btm-financial.com': ['Year-end close', 'Audit support'],
    'gsilva.demo@btm-financial.com': ['Budget 2027', 'Audit support'], 'hito.demo@btm-financial.com': ['Compliance checks'], [OWNER]: ['Board reporting', 'Growth plan'],
  };
  // How often each person skips a weekday, and whether they have logged today.
  const skip = { 'arao.demo@btm-financial.com': 0.03, 'bortiz.demo@btm-financial.com': 0.2, 'cnguyen.demo@btm-financial.com': 0.3, 'dmalhotra.demo@btm-financial.com': 0.08, 'ewright.demo@btm-financial.com': 0.25, 'fkhan.demo@btm-financial.com': 0.05, 'gsilva.demo@btm-financial.com': 0.15, 'hito.demo@btm-financial.com': 0.1, [OWNER]: 0.5 };
  const notToday = new Set(['bortiz.demo@btm-financial.com', 'ewright.demo@btm-financial.com', OWNER]);
  const forceThisWeek = { 'arao.demo@btm-financial.com': [1, 1, 1, 1], 'fkhan.demo@btm-financial.com': [1, 1, 1, 1], 'dmalhotra.demo@btm-financial.com': [1, 1, 0, 1], 'gsilva.demo@btm-financial.com': [1, 1, 1, 1], 'hito.demo@btm-financial.com': [1, 0, 1, 1], 'cnguyen.demo@btm-financial.com': [0, 1, 1, 1], 'bortiz.demo@btm-financial.com': [1, 1, 1, 0], 'ewright.demo@btm-financial.com': [1, 0, 1, 0], [OWNER]: [1, 0, 0, 0] };
  const details = { 'Prepare the audit schedules': 'Bank, accruals and fixed assets.\nAuditors want them by Monday.', 'Prepare the client onboarding pack': 'Checklist v3, welcome letter and the data form.', 'Build the 2027 budget model': 'Draft ready for Farah’s review.\nNext: test the revenue cases.' };

  const items = [];
  let n = 0;
  const addItem = (owner, text, status, date, target) => {
    const done = status === 'done';
    const project = proj[owner]?.[projOf[owner][Math.floor(rnd() * projOf[owner].length)]] || null;
    items.push({ id: `s${++n}`, owner, text, status, project, date, target: target || null, doneDate: done ? date : null, createdAt: at(date, 9, 30 + (n % 20)), updatedAt: at(date, 17, 10), assignedBy: null, assignedByName: null, commentCount: 0, details: details[text] || null });
  };
  for (const p of people) {
    const o = p.email;
    const texts = pool[o];
    let ti = 0;
    for (let d = month1; d <= today; d = add(d, 1)) {
      if (!weekday(d)) continue;
      const idx = Math.round((Date.parse(d) - Date.parse(monday)) / DAY);
      let logs = rnd() >= skip[o];
      if (d >= monday && d < today) logs = !!forceThisWeek[o][idx] ;
      if (d === today) logs = !notToday.has(o);
      if (!logs) continue;
      const count = d === today ? 2 : 1 + (rnd() < 0.5 ? 1 : 0);
      for (let k = 0; k < count; k++) {
        const text = texts[ti++ % texts.length];
        let status = 'done';
        if (d === today) status = k === 0 ? (rnd() < 0.65 ? 'done' : 'progress') : (rnd() < 0.5 ? 'progress' : 'planned');
        else if (d === add(today, -1) && k === count - 1 && rnd() < 0.4) status = 'progress';
        addItem(o, text, status, d, d === today && k === 1 ? add(today, 1) : null);
      }
    }
  }
  // Late work (shows in the Overdue chip) and a waiting line.
  addItem('gsilva.demo@btm-financial.com', 'Send the budget draft to Farah', 'planned', add(today, -3), add(today, -1));
  addItem('cnguyen.demo@btm-financial.com', 'Check the onboarding forms', 'progress', add(today, -4), add(today, -2));
  addItem('ewright.demo@btm-financial.com', 'Draft the welcome email for new clients', 'waiting', add(today, -2), null);

  return { people, items, projects, comments: [], viewing };
}
