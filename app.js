/* ============================================================
   Avnee EOS — functional demo (CA firm)
   Vanilla JS · no build · single state object · click dispatcher
   ============================================================ */
'use strict';

const KEY = 'avnee_eos_v1';
const OTP = '1234';
const app = document.getElementById('app');

/* ---------- tiny helpers ---------- */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
const byId = id => document.getElementById(id);
const COLORS = ['#0052CC','#1DA1F2','#6739B7','#25D366','#FF5F00','#E5484D','#F5A623','#2c3e5d'];
function hashColor(str) { let h = 0; for (let i = 0; i < str.length; i++) h = str.charCodeAt(i) + ((h << 5) - h); return COLORS[Math.abs(h) % COLORS.length]; }
function initials(name) { const p = String(name||'?').trim().split(/\s+/); return ((p[0]?.[0]||'') + (p.length>1 ? p[p.length-1][0] : '')).toUpperCase() || '?'; }
function avatar(name, sq) {
  const bg = hashColor(name||'x'); const ini = initials(name);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='96' height='96'><rect width='96' height='96' rx='${sq?22:48}' fill='${bg}'/><text x='50%' y='52%' dy='.35em' text-anchor='middle' font-family='Outfit,sans-serif' font-size='38' font-weight='700' fill='white'>${ini}</text></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}
const todayISO = () => new Date().toISOString().slice(0,10);
function relTime(ts) {
  const d = (Date.now() - ts) / 1000;
  if (d < 60) return 'just now';
  if (d < 3600) return Math.floor(d/60) + 'm ago';
  if (d < 86400) return Math.floor(d/3600) + 'h ago';
  if (d < 604800) return Math.floor(d/86400) + 'd ago';
  return new Date(ts).toLocaleDateString('en-IN', { day:'numeric', month:'short' });
}
function fmtINR(n) { return '₹' + Number(n).toLocaleString('en-IN'); }
function clockTime(ts) { return new Date(ts).toLocaleTimeString('en-IN', { hour:'numeric', minute:'2-digit', hour12:true }); }
function dueLabel(iso) {
  const d = new Date(iso + 'T00:00:00'), t = new Date(todayISO() + 'T00:00:00');
  const diff = Math.round((d - t) / 86400000);
  if (diff < 0) return { txt: Math.abs(diff)+'d overdue', cls:'red' };
  if (diff === 0) return { txt: 'Due today', cls:'orange' };
  if (diff === 1) return { txt: 'Due tomorrow', cls:'amber' };
  if (diff <= 7) return { txt: 'Due in '+diff+'d', cls:'amber' };
  return { txt: new Date(iso).toLocaleDateString('en-IN',{day:'numeric',month:'short'}), cls:'gray' };
}

/* ---------- toast (on body, survives re-render) ---------- */
let toastEl, toastTimer;
function toast(msg, isErr) {
  if (!toastEl) { toastEl = document.createElement('div'); toastEl.id = 'toast'; document.body.appendChild(toastEl); }
  toastEl.className = isErr ? 'err' : '';
  toastEl.innerHTML = `<i class="ph-fill ph-${isErr?'warning-circle':'check-circle'}"></i><span>${esc(msg)}</span>`;
  void toastEl.offsetWidth; toastEl.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
}

/* ============================================================
   STATE
   ============================================================ */
let S;
function defaults() {
  const now = Date.now(), H = 3600000, D = 86400000;
  const d = off => { const x = new Date(); x.setDate(x.getDate()+off); return x.toISOString().slice(0,10); };
  return {
    v: 1,
    account: { // pre-seeded demo CA firm so Login works out of the box
      name: 'CA Rajesh Sharma', mobile: '9876543210', email: 'rajesh@sharma-ca.in',
      businessName: 'Sharma & Associates', firmType: 'Chartered Accountants', password: 'demo',
    },
    auth: false,
    tab: 'home',
    stack: [],
    seg: {},
    prefs: { dark:false, push:true, email:true, taskAlerts:true, biometric:true, lang:'English', twofa:true },
    tasks: [
      { id:'t1', title:'File GSTR-3B — Krishna Traders', client:'Krishna Traders', type:'GST', due:d(0), priority:'High', status:'todo' },
      { id:'t2', title:'TDS Return 26Q (Q1) — Gupta Textiles', client:'Gupta Textiles', type:'TDS', due:d(1), priority:'High', status:'todo' },
      { id:'t3', title:'Bank reconciliation — Meera Foods', client:'Meera Foods Pvt Ltd', type:'Accounts', due:d(2), priority:'Medium', status:'inprogress' },
      { id:'t4', title:'Prepare ITR-3 computation — Anand Mehta', client:'Anand Mehta', type:'ITR', due:d(4), priority:'Medium', status:'todo' },
      { id:'t5', title:'Statutory audit fieldwork — Sunrise Pharma', client:'Sunrise Pharma Ltd', type:'Audit', due:d(9), priority:'Medium', status:'inprogress' },
      { id:'t6', title:'ROC annual filing AOC-4 — Vertex Infra', client:'Vertex Infra LLP', type:'ROC', due:d(13), priority:'Low', status:'todo' },
      { id:'t7', title:'Finalise Sept GSTR-1 — Krishna Traders', client:'Krishna Traders', type:'GST', due:d(-2), priority:'High', status:'todo' },
      { id:'t8', title:'Issue invoice for Q2 retainer — Gupta Textiles', client:'Gupta Textiles', type:'Billing', due:d(-1), priority:'Low', status:'done' },
      { id:'t9', title:'Advance tax working — Sunrise Pharma', client:'Sunrise Pharma Ltd', type:'ITR', due:d(-3), priority:'Medium', status:'done' },
    ],
    pending: [
      { id:'p1', title:'Approve GSTR-3B filing', client:'Krishna Traders', kind:'Approval', detail:'Net tax payable ₹1,84,250 for Sep 2026. Verify ITC of ₹62,400 before filing.', amount:184250, due:d(0), icon:'ph-receipt', tone:'blue' },
      { id:'p2', title:'Sign audit report', client:'Sunrise Pharma Ltd', kind:'Signature', detail:'FY 2025-26 statutory audit report ready for digital signature (DSC).', due:d(1), icon:'ph-seal-check', tone:'purple' },
      { id:'p3', title:'Review bank reconciliation', client:'Meera Foods Pvt Ltd', kind:'Review', detail:'8 unreconciled entries worth ₹3,24,000 need your confirmation.', amount:324000, due:d(2), icon:'ph-bank', tone:'ink' },
      { id:'p4', title:'Approve outgoing payment', client:'Sharma & Associates', kind:'Payment', detail:'Vendor payment to LegalEdge Software ₹42,000 awaiting maker-checker approval.', amount:42000, due:d(0), icon:'ph-arrow-circle-up', tone:'blue' },
      { id:'p5', title:'Confirm KYC documents', client:'Vertex Infra LLP', kind:'KYC', detail:'New client onboarding — PAN & GSTIN verified, awaiting your final confirmation.', due:d(3), icon:'ph-identification-card', tone:'purple' },
    ],
    network: [
      { id:'n1', name:'Krishna Traders', type:'Client', sub:'Wholesale · GST', id2:'GSTIN 27AABCK1234M1Z5', status:'connected', via:'GSTIN' },
      { id:'n2', name:'Gupta Textiles', type:'Client', sub:'Manufacturing', id2:'GSTIN 27AAACG5678P1Z2', status:'connected', via:'Avnee ID' },
      { id:'n3', name:'Meera Foods Pvt Ltd', type:'Client', sub:'FMCG · Pvt Ltd', id2:'CIN U15490MH2019PTC...', status:'connected', via:'PAN' },
      { id:'n4', name:'Sunrise Pharma Ltd', type:'Client', sub:'Pharma · Listed', id2:'GSTIN 27AAFCS9012Q1Z8', status:'connected', via:'Avnee ID' },
      { id:'n5', name:'Anand Mehta', type:'Individual', sub:'Proprietor', id2:'PAN AFZPM4567K', status:'connected', via:'PAN' },
      { id:'n6', name:'Vertex Infra LLP', type:'Client', sub:'Infrastructure', id2:'GSTIN 27AALFV3456R1Z9', status:'pending', via:'GSTIN' },
      { id:'n7', name:'HDFC Bank — Andheri', type:'Bank', sub:'Banking partner', id2:'IFSC HDFC0001234', status:'connected', via:'Avnee ID' },
      { id:'n8', name:'LegalEdge Software', type:'Vendor', sub:'SaaS supplier', id2:'GSTIN 29AANCL7788T1Z3', status:'pending', via:'Invite' },
    ],
    notifications: [
      { id:'no1', icon:'ph-receipt', tone:'blue', title:'GSTR-3B due today', body:'Krishna Traders return for Sep 2026 must be filed before 11:59 PM.', ts: now - 0.5*H, read:false },
      { id:'no2', icon:'ph-user-plus', tone:'green', title:'Connection accepted', body:'Sunrise Pharma Ltd accepted your connection request on Avnee Network.', ts: now - 2*H, read:false },
      { id:'no3', icon:'ph-chat-circle', tone:'purple', title:'New message from Gupta Textiles', body:'“Please share the Q1 TDS challan once filed.”', ts: now - 5*H, read:false },
      { id:'no4', icon:'ph-seal-check', tone:'amber', title:'Audit report awaiting signature', body:'Sunrise Pharma FY25-26 statutory audit is ready for your DSC.', ts: now - 9*H, read:true },
      { id:'no5', icon:'ph-bank', tone:'ink', title:'Bank statement imported', body:'42 transactions auto-fetched for Meera Foods current account.', ts: now - 26*H, read:true },
      { id:'no6', icon:'ph-shield-check', tone:'green', title:'Avnee Score updated', body:'Sharma & Associates compliance score improved to 92 / 100.', ts: now - 2*D, read:true },
      { id:'no7', icon:'ph-warning', tone:'red', title:'Overdue: GSTR-1', body:'Krishna Traders Sep GSTR-1 is 2 days overdue. File to avoid late fee.', ts: now - 2*D - 3*H, read:true },
    ],
    chats: [
      { id:'c1', name:'Gupta Textiles', type:'client', online:true, msgs:[
        { f:'them', t:'Good morning sir, did the Q1 TDS return get filed?', ts: now - 6*H },
        { f:'me', t:'Good morning! Yes, 26Q is filed. Sharing the challan & acknowledgement now.', ts: now - 5.6*H },
        { f:'them', t:'Perfect, thank you. Please also share the TDS certificate timeline.', ts: now - 5*H },
        { f:'them', t:'Please share the Q1 TDS challan once filed.', ts: now - 4.9*H },
      ]},
      { id:'c2', name:'Internal — Audit Team', type:'group', members:['Priya','Karan','You'], msgs:[
        { f:'Priya', t:'Sunrise Pharma fieldwork is 80% done. Inventory count pending.', ts: now - 3*H },
        { f:'Karan', t:'I’ll cover the inventory count tomorrow morning.', ts: now - 2.7*H },
        { f:'me', t:'Great. Keep the working papers updated on the Library module.', ts: now - 2.5*H },
      ]},
      { id:'c3', name:'Krishna Traders', type:'client', online:false, msgs:[
        { f:'them', t:'Sir, our September sales data is uploaded on the portal.', ts: now - 28*H },
        { f:'me', t:'Received. We’ll finalise GSTR-1 and 3B by today.', ts: now - 27*H },
      ]},
      { id:'c4', name:'Meera Foods Pvt Ltd', type:'client', online:false, msgs:[
        { f:'them', t:'Can you confirm the reconciliation status?', ts: now - 2*D },
      ]},
    ],
    ai: [],
  };
}

function migrate(s) {
  const d = defaults();
  for (const k of Object.keys(d)) if (!(k in s)) s[k] = d[k];
  if (!Array.isArray(s.stack)) s.stack = [];
  if (!s.seg) s.seg = {};
  return s;
}
function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) { S = migrate(JSON.parse(raw)); return; } } catch (e) {}
  S = defaults();
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

/* ============================================================
   ROUTER
   ============================================================ */
function pushView(view) { S.stack.push(view); save(); renderApp(); }
function back() { S.stack.pop(); save(); renderApp(); scrollTop(); }
function setTab(tab) { S.tab = tab; S.stack = []; save(); renderApp(); scrollTop(); }
function scrollTop() { const sc = app.querySelector('.scroll, .chat-scroll'); if (sc) sc.scrollTop = (sc.classList.contains('chat-scroll')) ? sc.scrollHeight : 0; }

function renderApp() {
  try {
    if (!S.auth) { app.innerHTML = renderAuth(); afterRender(); return; }
    if (S.stack.length) { app.innerHTML = renderView(S.stack[S.stack.length - 1]); afterRender(); return; }
    app.innerHTML = renderShell();
    afterRender();
  } catch (err) {
    console.error(err);
    app.innerHTML = `<div class="crash"><i class="ph ph-warning-octagon"></i><h2>Something went wrong</h2>
      <p>The demo hit an unexpected state.</p>
      <button class="btn btn-primary btn-sm" data-act="hard-reset" style="margin-top:14px">Reset & restart</button></div>`;
  }
}
function afterRender() {
  const sc = app.querySelector('.chat-scroll');
  if (sc) sc.scrollTop = sc.scrollHeight;
}

/* ============================================================
   AUTH
   ============================================================ */
function renderAuth() {
  const m = S.authMode || 'login';
  if (m === 'register') return authRegister();
  if (m === 'otp') return authOtp();
  return authLogin();
}
const brandLockup = `<div class="brand-lockup"><div class="brand-mark">
  <svg viewBox="0 0 100 100"><path d="M50 20 L78 80 L62 80 L50 52 L38 80 L22 80 Z" fill="white"/></svg></div>
  <div class="brand-name">Avnee<small>Enterprise OS</small></div></div>`;

function authLogin() {
  return `<div class="auth"><div class="auth-bg"></div><div class="auth-inner">
    ${brandLockup}
    <div class="auth-hero">
      <h1>Run your firm,<br><span>10× simpler.</span></h1>
      <p>One secure operating system for your practice — clients, compliance, accounts and chat in a single app.</p>
    </div>
    <div class="auth-card">
      <h2>Welcome back</h2>
      <div class="sub">Login to Sharma &amp; Associates</div>
      <div class="field">
        <label>Mobile number</label>
        <div class="input-wrap tel"><span class="prefix">🇮🇳 +91</span>
          <input id="f-mobile" type="tel" inputmode="numeric" maxlength="10" placeholder="98765 43210" value="9876543210" /></div>
      </div>
      <button class="btn btn-primary btn-block" data-act="login-otp"><i class="ph ph-paper-plane-tilt"></i> Send OTP</button>
      <div class="auth-foot">New to Avnee? <b data-act="go-register">Create an account</b></div>
    </div>
    <div class="trust-row">
      <div class="ti"><i class="ph-fill ph-shield-check"></i> Bank-grade security</div>
      <div class="ti"><i class="ph-fill ph-lock-key"></i> Privacy by design</div>
    </div>
    <div class="auth-legal dark">Demo build · OTP is <b style="color:#7ec8ff">${OTP}</b> · By continuing you agree to Avnee's Terms &amp; Privacy Policy.</div>
  </div></div>`;
}

function authRegister() {
  return `<div class="auth"><div class="auth-bg"></div><div class="auth-inner">
    ${brandLockup}
    <div class="auth-card" style="margin-top:30px">
      <h2>Create your account</h2>
      <div class="sub">Set up your firm on Avnee EOS in under a minute.</div>
      <div class="field"><label>Full name</label>
        <div class="input-wrap"><i class="ph ph-user"></i><input id="r-name" placeholder="CA Rajesh Sharma" /></div></div>
      <div class="field"><label>Mobile number</label>
        <div class="input-wrap tel"><span class="prefix">🇮🇳 +91</span><input id="r-mobile" type="tel" inputmode="numeric" maxlength="10" placeholder="98765 43210" /></div></div>
      <div class="field"><label>Email address</label>
        <div class="input-wrap"><i class="ph ph-envelope-simple"></i><input id="r-email" type="email" placeholder="you@firm.in" /></div></div>
      <div class="field"><label>Business / firm name</label>
        <div class="input-wrap"><i class="ph ph-buildings"></i><input id="r-biz" placeholder="Sharma & Associates" /></div></div>
      <div class="field"><label>Password</label>
        <div class="input-wrap"><i class="ph ph-lock-simple"></i><input id="r-pass" type="password" placeholder="Create a password" />
          <i class="ph ph-eye eye" data-act="toggle-eye"></i></div></div>
      <button class="btn btn-primary btn-block" data-act="do-register"><i class="ph ph-check-circle"></i> Create account</button>
      <div class="auth-foot">Already registered? <b data-act="go-login">Login</b></div>
    </div>
    <div class="auth-legal dark">Your data is encrypted and never shared without consent.</div>
  </div></div>`;
}

function authOtp() {
  const mob = S.pendingMobile || '';
  return `<div class="auth"><div class="auth-bg"></div><div class="auth-inner">
    ${brandLockup}
    <div class="auth-card" style="margin-top:42px">
      <button class="btn-sm btn-ghost" data-act="go-login" style="width:auto;margin-bottom:16px"><i class="ph ph-arrow-left"></i> Back</button>
      <h2>Verify your number</h2>
      <div class="sub">Enter the 6-digit code sent to <b>+91 ${esc(mob)}</b></div>
      <div class="otp-box">
        ${[0,1,2,3,4,5].map(i => `<input class="otp-d" data-i="${i}" type="tel" inputmode="numeric" maxlength="1" />`).join('')}
      </div>
      <div class="otp-hint">Demo code is <b>${OTP}</b> — auto-filled for you.</div>
      <button class="btn btn-primary btn-block" data-act="verify-otp"><i class="ph ph-check-circle"></i> Verify &amp; continue</button>
      <div class="resend">Didn't get it? <b style="color:var(--blue);cursor:pointer" data-act="resend-otp">Resend code</b></div>
    </div>
  </div></div>`;
}

/* ============================================================
   APP SHELL  (top bar + tab body + bottom nav)
   ============================================================ */
function renderShell() {
  const body = ({ home:viewHome, tasks:viewTasks, chat:viewChatList, apps:viewApps, ai:viewAI }[S.tab] || viewHome)();
  return `<div class="screen">${body}${bottomNav()}</div>`;
}

function topBar() {
  const a = S.account, unread = S.notifications.filter(n => !n.read).length;
  return `<div class="topbar grad">
    <div class="biz-switch">
      <div class="biz-logo" style="background:${hashColor(a.businessName)}">${initials(a.businessName)}</div>
      <div class="biz-meta">
        <div class="nm">${esc(a.businessName)}</div>
        <div class="rl">${esc(a.firmType || 'Business')} · ${esc(a.name)}</div>
      </div>
    </div>
    <div class="top-icons">
      <button class="ic-btn" data-act="open-notifications"><i class="ph ph-bell"></i>${unread?`<span class="dot">${unread}</span>`:''}</button>
      <button class="ic-btn" data-act="open-settings"><i class="ph ph-gear-six"></i></button>
    </div>
  </div>`;
}

function bottomNav() {
  const pendingN = S.pending.length;
  const chatUnread = S.chats.reduce((a,c)=> a + (c.unread||0), 0);
  const item = (tab, icon, label, badge) => `<button class="nb ${S.tab===tab?'on':''}" data-act="tab" data-tab="${tab}">
      <i class="ph${S.tab===tab?'-fill':''} ${icon}"></i><span>${label}</span>${badge?`<span class="ndot">${badge}</span>`:''}</button>`;
  return `<div class="bnav">
    ${item('tasks','ph-check-square','Tasks', S.tasks.filter(t=>t.status!=='done').length)}
    ${item('chat','ph-chat-circle-dots','Chat', chatUnread||'')}
    <button class="nb center ${S.tab==='home'?'on':''}" data-act="tab" data-tab="home">
      <div class="home-fab"><i class="ph-fill ph-house"></i></div><span>Home</span></button>
    ${item('apps','ph-squares-four','All Apps','')}
    ${item('ai','ph-sparkle','Avnee AI','')}
  </div>`;
}

/* ============================================================
   HOME
   ============================================================ */
function viewHome() {
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const first = (S.account.name||'').replace(/^CA\s+/i,'').split(' ')[0];
  const tones = { blue:'blue', purple:'purple', ink:'ink' };

  const paCards = S.pending.slice(0,3).map(p => {
    const due = dueLabel(p.due);
    return `<div class="pa-card ${tones[p.tone]||'blue'}" data-act="open-pending-item" data-id="${p.id}">
      <i class="ph ${p.icon} pa-ico"></i>
      <span class="tag"><i class="ph ph-circle-half"></i> ${esc(p.kind)} · ${esc(p.client)}</span>
      <h3>${esc(p.title)}</h3>
      <div class="meta"><i class="ph ph-clock"></i> ${due.txt}${p.amount?` · ${fmtINR(p.amount)}`:''}</div>
      <div class="pa-cta">
        <button class="mini solid" data-act="approve-pending" data-id="${p.id}">Approve</button>
        <button class="mini line" data-act="open-pending-item" data-id="${p.id}">Details</button>
      </div></div>`;
  }).join('') || `<div class="pa-card ink" style="flex-basis:100%"><h3>All caught up 🎉</h3><div class="meta">No pending actions right now.</div></div>`;

  const quick = [
    { ic:'ph-plus-circle', c:'#0052CC', l:'New Task', act:'new-task' },
    { ic:'ph-user-plus', c:'#25D366', l:'Add Client', act:'add-connection' },
    { ic:'ph-receipt', c:'#6739B7', l:'New Invoice', act:'soon' },
    { ic:'ph-users-three', c:'#1DA1F2', l:'Network', act:'open-network' },
  ].map(q => `<button class="qa" data-act="${q.act}">
      <div class="qa-ic" style="background:${q.c}1f;color:${q.c}"><i class="ph ${q.ic}"></i></div>
      <span>${q.l}</span></button>`).join('');

  const done = S.tasks.filter(t=>t.status==='done').length, total = S.tasks.length;
  const pct = Math.round(done/total*100);
  const spark = [40,55,48,70,62,85,78].map(h=>`<span style="height:${h}%"></span>`).join('');

  return `<div class="scroll">
    ${topBar()}
    <div class="home-greet">
      <div class="hi">${greet},</div>
      <div class="ttl">${esc(first || 'there')} 👋</div>
    </div>

    <div class="section-h"><h2>Pending actions</h2>
      <span class="more" data-act="open-pending">See all <i class="ph ph-caret-right"></i></span></div>
    <div class="pa-rail">${paCards}</div>

    <div class="section-h"><h2>Quick actions</h2></div>
    <div class="qa-grid">${quick}</div>

    <div class="section-h"><h2>Your firm at a glance</h2></div>
    <div class="wgrid">
      <div class="widget" data-act="open-network">
        <div class="wh"><i class="ph ph-users-three" style="color:var(--blue)"></i> Active clients</div>
        <div class="big">${S.network.filter(n=>n.status==='connected'&&n.type!=='Bank'&&n.type!=='Vendor').length}</div>
        <div class="delta up"><i class="ph ph-trend-up"></i> +2 this month</div>
      </div>
      <div class="widget">
        <div class="wh"><i class="ph ph-currency-inr" style="color:var(--green)"></i> Billing (Oct)</div>
        <div class="big">₹4.8L</div>
        <div class="spark">${spark}</div>
      </div>
      <div class="widget">
        <div class="wh"><i class="ph ph-wallet" style="color:var(--red)"></i> Expenses (Oct)</div>
        <div class="big">₹2.3L</div>
        <div class="delta down"><i class="ph ph-trend-up"></i> +8% vs last month</div>
      </div>
      <div class="widget">
        <div class="wh"><i class="ph ph-star" style="color:var(--orange)"></i> Cash Onn rating</div>
        <div style="display:flex;align-items:baseline;gap:7px">
          <div class="big">4.8</div>
          <div style="color:var(--orange);font-size:14px;letter-spacing:1px;white-space:nowrap">
            <i class="ph-fill ph-star"></i><i class="ph-fill ph-star"></i><i class="ph-fill ph-star"></i><i class="ph-fill ph-star"></i><i class="ph-fill ph-star-half"></i></div>
        </div>
        <div style="font-size:12px;color:var(--txt-2);margin-top:4px;display:flex;align-items:center;gap:4px"><i class="ph ph-users"></i> 318 reviews · Top rated</div>
      </div>
      <div class="widget" data-act="tab" data-tab="tasks">
        <div class="wh"><i class="ph ph-check-circle" style="color:var(--green)"></i> Task progress</div>
        <div class="progress-ring">
          <div class="donut" style="--p:${pct}; position:relative"><span>${pct}%</span></div>
          <div class="legend">
            <div class="lr"><span class="swatch" style="background:var(--green)"></span> Done <b>${done}</b></div>
            <div class="lr"><span class="swatch" style="background:var(--line)"></span> Open <b>${total-done}</b></div>
          </div>
        </div>
      </div>
      <div class="widget">
        <div class="wh"><i class="ph ph-shield-star" style="color:var(--orange)"></i> Avnee Score</div>
        <div class="big">92<span style="font-size:14px;color:var(--txt-3)">/100</span></div>
        <div class="delta up"><i class="ph ph-trend-up"></i> Excellent standing</div>
      </div>
    </div>
    <div class="spacer"></div><div class="spacer"></div>
  </div>`;
}

/* ============================================================
   TASKS
   ============================================================ */
function viewTasks() {
  const seg = S.seg.tasks || 'all';
  const filt = t => seg==='all' ? true : seg==='open' ? t.status!=='done' : seg==='today' ? (t.due===todayISO()||t.status!=='done'&&new Date(t.due)<new Date(todayISO())) : seg==='done' ? t.status==='done' : true;
  let list = S.tasks.filter(filt);
  if (seg==='today') list = S.tasks.filter(t => t.status!=='done' && t.due <= todayISO());
  // sort: overdue/today first, then by due
  list = list.slice().sort((a,b) => (a.status==='done')-(b.status==='done') || a.due.localeCompare(b.due));

  const prioColor = { High:'var(--red)', Medium:'var(--orange)', Low:'var(--green)' };
  const typeTone = { GST:'blue', TDS:'purple', ITR:'amber', Audit:'red', ROC:'gray', Accounts:'green', Billing:'orange' };

  const cards = list.map(t => {
    const due = dueLabel(t.due), done = t.status==='done';
    return `<div class="card task-card tap" data-act="open-task" data-id="${t.id}">
      <div class="tc-bar" style="background:${done?'var(--green)':prioColor[t.priority]}"></div>
      <div class="tc-body">
        <div class="task-top">
          <div class="tt ${done?'done-txt':''}">${esc(t.title)}</div>
          <div class="chk ${done?'done':''}" data-act="toggle-task" data-id="${t.id}"><i class="ph ph-check"></i></div>
        </div>
        <div class="task-sub">
          <span class="pill ${typeTone[t.type]||'gray'}">${esc(t.type)}</span>
          ${t.status==='inprogress'?'<span class="pill blue"><i class="ph ph-spinner-gap"></i> In progress</span>':''}
          ${!done?`<span class="pill ${due.cls}"><i class="ph ph-clock"></i> ${due.txt}</span>`:'<span class="pill green"><i class="ph ph-check"></i> Completed</span>'}
          <span class="pill gray"><i class="ph ph-user"></i> ${esc(t.client)}</span>
        </div>
      </div>
    </div>`;
  }).join('') || emptyState('ph-check-circle','No tasks here','You\'re all caught up in this view.');

  return `<div class="screen-inner" style="flex:1;display:flex;flex-direction:column;overflow:hidden">
    <div class="phead"><h1>Tasks</h1><div class="act">
      <button class="back-btn" data-act="new-task" style="width:auto;padding:0 12px;gap:6px;display:flex;align-items:center;color:var(--blue);font-weight:600;font-size:13px"><i class="ph ph-plus"></i> New</button></div></div>
    <div class="seg">
      ${segBtn('tasks','all','All')}${segBtn('tasks','open','Open')}${segBtn('tasks','today','Due')}${segBtn('tasks','done','Done')}
    </div>
    <div class="scroll"><div class="list">${cards}</div><div class="spacer"></div></div>
    <button class="fab" data-act="new-task"><i class="ph ph-plus"></i></button>
  </div>`;
}
function segBtn(group, val, label) { const on = (S.seg[group]||'all')===val; return `<button class="${on?'on':''}" data-act="seg" data-group="${group}" data-val="${val}">${label}</button>`; }

/* ============================================================
   CHAT
   ============================================================ */
function viewChatList() {
  const rows = S.chats.map(c => {
    const last = c.msgs[c.msgs.length-1];
    const preview = last ? (last.f==='me'?'You: ':(c.type==='group'?last.f+': ':'')) + last.t : 'No messages yet';
    return `<div class="card tap lrow" data-act="open-chat" data-id="${c.id}" style="margin-bottom:0;border-radius:0;border-left:0;border-right:0;border-top:0;box-shadow:none;background:transparent;padding:13px 16px">
      <div style="position:relative">
        <img class="av" src="${avatar(c.name, c.type==='group')}" width="50" height="50" />
        ${c.online?'<span style="position:absolute;bottom:1px;right:1px;width:13px;height:13px;border-radius:50%;background:var(--green);border:2.5px solid #fff"></span>':''}
      </div>
      <div class="lr-body">
        <div class="lr-t">${esc(c.name)} ${c.type==='group'?'<i class="ph ph-users-three" style="font-size:14px;color:var(--txt-3)"></i>':''}</div>
        <div class="lr-s">${esc(preview)}</div>
      </div>
      <div class="lr-r">
        <div class="lr-time">${last?relTime(last.ts):''}</div>
        ${c.unread?`<span class="pill blue" style="margin-top:5px;padding:2px 7px">${c.unread}</span>`:''}
      </div>
    </div>`;
  }).join('');

  return `<div class="screen-inner" style="flex:1;display:flex;flex-direction:column;overflow:hidden">
    <div class="phead"><h1>Chat</h1><div class="act">
      <button class="back-btn" data-act="soon"><i class="ph ph-magnifying-glass"></i></button>
      <button class="back-btn" data-act="soon"><i class="ph ph-plus"></i></button></div></div>
    <div class="scroll">${rows}<div class="spacer"></div></div>
  </div>`;
}

function viewChatThread(id) {
  const c = S.chats.find(x => x.id === id);
  if (!c) return `<div class="screen"><div class="phead"><button class="back-btn" data-act="back"><i class="ph ph-arrow-left"></i></button><h1>Chat</h1></div>${emptyState('ph-chat-circle','Conversation not found','It may have been removed.')}</div>`;
  c.unread = 0;
  let html = '', lastDay = '';
  c.msgs.forEach(m => {
    const day = new Date(m.ts).toDateString();
    if (day !== lastDay) { lastDay = day; html += `<div class="chat-date">${dayChip(m.ts)}</div>`; }
    const mine = m.f === 'me';
    html += `<div class="msg ${mine?'me':'them'}">
      ${(!mine && c.type==='group')?`<div class="sender-name">${esc(m.f)}</div>`:''}
      ${esc(m.t)}<div class="mt">${clockTime(m.ts)}${mine?' <i class="ph ph-checks" style="font-size:12px;vertical-align:-1px"></i>':''}</div></div>`;
  });
  if (c.typing) html += `<div class="typing"><span></span><span></span><span></span></div>`;

  return `<div class="screen">
    <div class="phead">
      <button class="back-btn" data-act="back"><i class="ph ph-arrow-left"></i></button>
      <img class="av" src="${avatar(c.name, c.type==='group')}" width="40" height="40" />
      <div style="flex:1;min-width:0">
        <h1 style="font-size:16px">${esc(c.name)}</h1>
        <div style="font-size:11.5px;color:${c.online?'var(--green-d)':'var(--txt-2)'}">${c.type==='group'?(c.members||[]).join(', '):(c.online?'online':'last seen recently')}</div>
      </div>
      <button class="back-btn" data-act="soon"><i class="ph ph-phone"></i></button>
    </div>
    <div class="chat-wrap">
      <div class="chat-scroll" id="chatScroll">${html}</div>
      <div class="composer">
        <div class="ci" data-act="soon"><i class="ph ph-paperclip"></i></div>
        <input id="chatInput" placeholder="Type a message…" autocomplete="off" />
        <button class="send" data-act="send-chat" data-id="${id}"><i class="ph ph-paper-plane-right"></i></button>
      </div>
    </div>
  </div>`;
}
function dayChip(ts) {
  const d = new Date(ts).toDateString(), t = new Date().toDateString();
  const y = new Date(Date.now()-86400000).toDateString();
  if (d===t) return 'Today'; if (d===y) return 'Yesterday';
  return new Date(ts).toLocaleDateString('en-IN',{day:'numeric',month:'short'});
}

/* ============================================================
   AVNEE AI ASSISTANT
   ============================================================ */
function viewAI() {
  const has = S.ai.length > 0;
  let body;
  if (!has) {
    const sugg = [
      { i:'ph-receipt', t:'Which GST returns are due this week?' },
      { i:'ph-users-three', t:'Show overdue tasks for Krishna Traders' },
      { i:'ph-chart-line-up', t:'Summarise this month\'s billing' },
      { i:'ph-magnifying-glass', t:'What is the due date for tax audit?' },
    ].map(s => `<div class="s" data-act="ai-suggest" data-q="${esc(s.t)}"><i class="ph ${s.i}"></i><span>${esc(s.t)}</span></div>`).join('');
    body = `<div class="scroll">
      <div class="ai-hero">
        <div class="ai-orb"><i class="ph-fill ph-sparkle"></i></div>
        <h2>Avnee AI Assistant</h2>
        <p>Ask anything about your clients, compliance,<br>tasks or accounts.</p>
      </div>
      <div class="section-h"><h2 style="font-size:14px">Try asking</h2></div>
      <div class="ai-sugg">${sugg}</div>
    </div>`;
  } else {
    let html = '';
    S.ai.forEach(m => {
      if (m.f === 'me') html += `<div class="msg me">${esc(m.t)}<div class="mt">${clockTime(m.ts)}</div></div>`;
      else html += `<div class="msg ai">${m.t}<div class="mt" style="text-align:left">Avnee AI · ${clockTime(m.ts)}</div></div>`;
    });
    if (S.aiTyping) html += `<div class="typing"><span></span><span></span><span></span></div>`;
    body = `<div class="chat-wrap" style="background:#eef1f7">
      <div class="chat-scroll">${html}</div>
    </div>`;
  }
  return `<div class="screen-inner" style="flex:1;display:flex;flex-direction:column;overflow:hidden">
    <div class="phead">
      <div class="back-btn" style="background:var(--grad-purple);border:0"><i class="ph-fill ph-sparkle" style="color:#fff"></i></div>
      <div style="flex:1"><h1 style="font-size:16px">Avnee AI</h1><div style="font-size:11.5px;color:var(--txt-2)">Your firm's intelligent assistant</div></div>
      ${has?`<button class="back-btn" data-act="ai-clear"><i class="ph ph-trash"></i></button>`:''}
    </div>
    ${body}
    <div class="composer">
      <input id="aiInput" placeholder="Message Avnee AI…" autocomplete="off" />
      <button class="send" style="background:var(--grad-purple)" data-act="ai-send"><i class="ph ph-paper-plane-right"></i></button>
    </div>
  </div>`;
}

function aiAnswer(q) {
  const s = q.toLowerCase();
  if (/due|week|gst|return/.test(s))
    return `Here are the <b>GST returns due this week</b>:<br>• <b>GSTR-1</b> — Krishna Traders (overdue by 2 days ⚠️)<br>• <b>GSTR-3B</b> — Krishna Traders, due <b>today</b><br>• <b>GSTR-3B</b> — 4 other clients, due 20 Oct<br><br>Net payable across clients: <b>₹6.4L</b>. Want me to open the GST filing queue?`;
  if (/overdue|task|krishna/.test(s))
    return `<b>Krishna Traders</b> has <b>2 open tasks</b>:<br>• File GSTR-3B — due today (High)<br>• Finalise Sept GSTR-1 — <b>2 days overdue</b> (High)<br><br>I can assign these to a team member or set a reminder.`;
  if (/billing|revenue|month|summar/.test(s))
    return `<b>October billing summary</b> for Sharma &amp; Associates:<br>• Invoiced: <b>₹4.8L</b> (+12% vs Sep)<br>• Collected: <b>₹3.6L</b><br>• Outstanding: <b>₹1.2L</b> across 3 clients<br><br>Largest pending: Gupta Textiles (₹65,000).`;
  if (/audit|due date|tax audit/.test(s))
    return `The <b>Tax Audit (Form 3CD)</b> due date for AY 2026-27 is <b>31 Oct 2026</b>. Currently <b>Sunrise Pharma Ltd</b> audit is at 80% — inventory count pending. Shall I notify the audit team?`;
  if (/hello|hi|hey/.test(s))
    return `Hello! 👋 I'm Avnee AI. I can pull up client info, compliance deadlines, tasks and account summaries. What would you like to know?`;
  return `I've noted: “${esc(q)}”. In the full version I can fetch records, create entries and update data across all Avnee modules. For this demo, try asking about <b>GST due dates</b>, <b>overdue tasks</b> or <b>billing summary</b>.`;
}

/* ============================================================
   ALL APPS  (static) — smartphone-style app drawer
   ============================================================ */
const APP_SECTIONS = [
  { name:'Communication', icon:'ph-chats-circle', c:'#0052CC', apps:[
    { ic:'ph-chat-circle-dots', c:'#0052CC', l:'Chat', badge:3 },
    { ic:'ph-check-square', c:'#25D366', l:'Tasks', badge:8 },
    { ic:'ph-kanban', c:'#6739B7', l:'Projects' },
    { ic:'ph-headset', c:'#FF5F00', l:'Support' },
    { ic:'ph-envelope-simple', c:'#1DA1F2', l:'Mailroom' },
    { ic:'ph-chart-bar-horizontal', c:'#E5484D', l:'Polls' },
    { ic:'ph-presentation-chart', c:'#172B4D', l:'Reports' },
    { ic:'ph-books', c:'#F5A623', l:'Library' },
  ]},
  { name:'Resource', icon:'ph-stack', c:'#6739B7', apps:[
    { ic:'ph-map-pin-area', c:'#0052CC', l:'Places of Business' },
    { ic:'ph-cube', c:'#172B4D', l:'Assets' },
    { ic:'ph-package', c:'#FF5F00', l:'Inventory' },
    { ic:'ph-scroll', c:'#6739B7', l:'Legal Documents' },
    { ic:'ph-umbrella', c:'#1DA1F2', l:'Insurance' },
    { ic:'ph-certificate', c:'#25D366', l:'Licenses & Reg.' },
    { ic:'ph-handshake', c:'#E5484D', l:'CRM' },
    { ic:'ph-truck', c:'#F5A623', l:'SRM' },
    { ic:'ph-users-three', c:'#0052CC', l:'HRM' },
    { ic:'ph-trend-up', c:'#25D366', l:'Investors' },
    { ic:'ph-tree-structure', c:'#6739B7', l:'Business Units' },
    { ic:'ph-share-network', c:'#1DA1F2', l:'Social Media' },
    { ic:'ph-briefcase', c:'#172B4D', l:'Portfolio' },
    { ic:'ph-user-gear', c:'#FF5F00', l:'User Mgmt' },
  ]},
  { name:'Finance', icon:'ph-currency-inr', c:'#25D366', apps:[
    { ic:'ph-arrows-left-right', c:'#0052CC', l:'Transactions' },
    { ic:'ph-book-open-text', c:'#6739B7', l:'Accounting' },
    { ic:'ph-arrow-circle-down', c:'#25D366', l:'Receivables' },
    { ic:'ph-arrow-circle-up', c:'#E5484D', l:'Payables' },
    { ic:'ph-receipt', c:'#FF5F00', l:'Tax Mgmt' },
    { ic:'ph-calculator', c:'#172B4D', l:'Costing' },
    { ic:'ph-chart-donut', c:'#1DA1F2', l:'Budgeting' },
    { ic:'ph-bank', c:'#0052CC', l:'Banking' },
    { ic:'ph-chart-pie-slice', c:'#6739B7', l:'Equity' },
    { ic:'ph-hand-coins', c:'#F5A623', l:'Borrowings' },
    { ic:'ph-coins', c:'#25D366', l:'Financial Assets' },
    { ic:'ph-file-text', c:'#172B4D', l:'Fin. Reporting' },
  ]},
  { name:'Administration', icon:'ph-gear-six', c:'#FF5F00', apps:[
    { ic:'ph-broom', c:'#1DA1F2', l:'Housekeeping' },
    { ic:'ph-shield-check', c:'#25D366', l:'Security & Safety' },
    { ic:'ph-airplane-tilt', c:'#FF5F00', l:'Travel & Logistics' },
    { ic:'ph-desktop', c:'#0052CC', l:'IT' },
    { ic:'ph-clipboard-text', c:'#6739B7', l:'Audit & Compliance' },
    { ic:'ph-gavel', c:'#E5484D', l:'Legal Mgmt' },
  ]},
];

function viewApps() {
  const sections = APP_SECTIONS.map(sec => {
    const tiles = sec.apps.map(a => `<button class="app-ico" data-act="soon" data-name="${esc(a.l)}">
        <div class="tile" style="background:${a.c}"><i class="ph ${a.ic}"></i>${a.badge?`<span class="badge">${a.badge}</span>`:''}</div>
        <span>${esc(a.l)}</span></button>`).join('');
    return `<div class="drawer-sec" data-sec="${esc(sec.name)}">
      <div class="drawer-sec-h">
        <div class="si" style="background:${sec.c}"><i class="ph ${sec.icon}"></i></div>
        <h2>${esc(sec.name)}</h2><span class="ct">${sec.apps.length} apps</span>
      </div>
      <div class="app-grid">${tiles}</div>
    </div>`;
  }).join('');

  return `<div class="screen-inner" style="flex:1;display:flex;flex-direction:column;overflow:hidden">
    <div class="phead"><h1>All Applications</h1></div>
    <div class="scroll" id="drawerScroll">
      <div class="drawer-search"><div class="input-wrap"><i class="ph ph-magnifying-glass"></i>
        <input id="appSearch" placeholder="Search apps" autocomplete="off" /></div></div>
      ${sections}
      <div class="drawer-empty" id="drawerEmpty" style="display:none">No apps match your search.</div>
      <div class="spacer"></div>
    </div>
  </div>`;
}

/* ============================================================
   SUB-VIEWS (pushed onto stack)
   ============================================================ */
function renderView(v) {
  if (v.type === 'chat') return viewChatThread(v.id); // already wraps in .screen
  if (v.type === 'notifications') return viewNotifications();
  if (v.type === 'settings') return viewSettings();
  if (v.type === 'network') return viewNetwork();
  if (v.type === 'pending') return viewPending();
  return viewHome();
}

/* ---- Notifications ---- */
function viewNotifications() {
  const groups = { Today:[], Earlier:[] };
  const t0 = new Date(todayISO()).getTime();
  S.notifications.slice().sort((a,b)=>b.ts-a.ts).forEach(n => (n.ts>=t0?groups.Today:groups.Earlier).push(n));
  const toneBg = { blue:'rgba(0,82,204,.12);color:var(--blue)', green:'rgba(37,211,102,.16);color:var(--green-d)', purple:'rgba(103,57,183,.14);color:var(--purple)', amber:'rgba(245,166,35,.18);color:#b9810f', ink:'rgba(23,43,77,.1);color:var(--ink)', red:'rgba(229,72,77,.14);color:var(--red)' };
  const render = arr => arr.map(n => `<div class="notif ${n.read?'':'unread'}" data-act="read-notif" data-id="${n.id}">
      <div class="n-ic" style="background:${toneBg[n.tone]||toneBg.blue}"><i class="ph ${n.icon}"></i></div>
      <div class="n-body"><div class="n-t">${esc(n.title)}</div><div class="n-x">${esc(n.body)}</div><div class="n-time">${relTime(n.ts)}</div></div>
    </div>`).join('');
  const sections = Object.entries(groups).filter(([,a])=>a.length).map(([label,arr]) =>
    `<div class="day-label">${label}</div>${render(arr)}`).join('') || emptyState('ph-bell-slash','No notifications','You\'re all caught up.');

  return `<div class="screen">
    <div class="phead"><button class="back-btn" data-act="back"><i class="ph ph-arrow-left"></i></button>
      <h1>Notifications</h1><div class="act">
      <button class="back-btn" data-act="read-all" style="width:auto;padding:0 12px;font-size:12.5px;font-weight:600;color:var(--blue);gap:5px"><i class="ph ph-checks"></i> Read all</button></div></div>
    <div class="scroll">${sections}<div class="spacer"></div></div>
  </div>`;
}

/* ---- Settings ---- */
function viewSettings() {
  const a = S.account, p = S.prefs;
  const tog = (key, on) => `<div class="toggle ${on?'on':''}" data-act="toggle-pref" data-key="${key}"></div>`;
  const row = (ic, c, t, sub, right, act) => `<div class="set-row" ${act?`data-act="${act}"`:''}>
    <div class="si" style="background:${c}1f;color:${c}"><i class="ph ${ic}"></i></div>
    <div class="sl"><div class="t">${t}</div>${sub?`<div class="s">${sub}</div>`:''}</div>${right||'<i class="ph ph-caret-right chev"></i>'}</div>`;

  return `<div class="screen">
    <div class="phead"><button class="back-btn" data-act="back"><i class="ph ph-arrow-left"></i></button><h1>Settings</h1></div>
    <div class="scroll">
      <div class="prof-head">
        <img class="pa" src="${avatar(a.name)}" />
        <div style="flex:1;min-width:0">
          <div class="pn">${esc(a.name)}</div>
          <div class="pe">${esc(a.email)}</div>
          <div class="pe">+91 ${esc(a.mobile)}</div>
          <span class="pill green pverify"><i class="ph ph-seal-check"></i> KYC Verified</span>
        </div>
      </div>

      <div class="set-cat">Profile</div>
      <div class="set-group">
        ${row('ph-user','#0052CC','Personal details','Name, email, mobile','','edit-profile')}
        ${row('ph-buildings','#1DA1F2','Firm profile', esc(a.businessName),'','edit-firm')}
        ${row('ph-identification-badge','#6739B7','KYC & documents','Individual & business KYC','','soon')}
        ${row('ph-users','#25D366','Team & roles','Manage users and permissions','','soon')}
      </div>

      <div class="set-cat">Preferences</div>
      <div class="set-group">
        ${row('ph-bell','#FF5F00','Push notifications','', tog('push', p.push))}
        ${row('ph-envelope-simple','#0052CC','Email alerts','', tog('email', p.email))}
        ${row('ph-check-square','#25D366','Task reminders','', tog('taskAlerts', p.taskAlerts))}
        ${row('ph-translate','#6739B7','Language', p.lang,'<i class="ph ph-caret-right chev"></i>','cycle-lang')}
        ${row('ph-moon','#172B4D','Dark mode','', tog('dark', p.dark))}
      </div>

      <div class="set-cat">Security</div>
      <div class="set-group">
        ${row('ph-fingerprint','#25D366','Biometric login','', tog('biometric', p.biometric))}
        ${row('ph-shield-check','#0052CC','Two-factor authentication','', tog('twofa', p.twofa))}
        ${row('ph-lock-key','#6739B7','Change password','', '<i class="ph ph-caret-right chev"></i>','soon')}
        ${row('ph-devices','#FF5F00','Active sessions','2 devices','<i class="ph ph-caret-right chev"></i>','soon')}
      </div>

      <div class="set-cat">Support</div>
      <div class="set-group">
        ${row('ph-question','#1DA1F2','Help center','', '<i class="ph ph-caret-right chev"></i>','soon')}
        ${row('ph-headset','#25D366','Contact support','', '<i class="ph ph-caret-right chev"></i>','soon')}
        ${row('ph-info','#6739B7','About Avnee','Version 1.0 (demo)','<i class="ph ph-caret-right chev"></i>','about')}
      </div>

      <div style="padding:4px 16px 8px">
        <button class="btn btn-ghost" data-act="logout" style="color:var(--red)"><i class="ph ph-sign-out"></i> Log out</button>
      </div>
      <div class="center-txt muted" style="font-size:11.5px;padding:4px 0 24px">Avnee Finverse · Made in India 🇮🇳</div>
    </div>
  </div>`;
}

/* ---- Network ---- */
function viewNetwork() {
  const seg = S.seg.network || 'all';
  const map = { all:()=>true, Client:n=>n.type==='Client', Individual:n=>n.type==='Individual', other:n=>['Bank','Vendor'].includes(n.type) };
  const list = S.network.filter(map[seg]||(()=>true));
  const typeIcon = { Client:'ph-buildings', Individual:'ph-user', Bank:'ph-bank', Vendor:'ph-package' };

  const cards = list.map(n => `<div class="card lrow tap" data-act="open-network-item" data-id="${n.id}">
    <img class="av sq" src="${avatar(n.name, true)}" width="48" height="48" />
    <div class="lr-body">
      <div class="lr-t">${esc(n.name)}</div>
      <div class="lr-s"><i class="ph ${typeIcon[n.type]||'ph-buildings'}" style="font-size:13px"></i> ${esc(n.type)} · ${esc(n.sub)}</div>
      <div class="lr-s" style="font-size:11px;color:var(--txt-3)">${esc(n.id2)}</div>
    </div>
    <div class="lr-r">${n.status==='connected'
      ? '<span class="pill green"><i class="ph ph-link"></i> Connected</span>'
      : '<span class="pill amber"><i class="ph ph-clock"></i> Pending</span>'}</div>
  </div>`).join('') || emptyState('ph-users-three','No entities','Add a connection to get started.');

  const connected = S.network.filter(n=>n.status==='connected').length;
  return `<div class="screen-inner" style="flex:1;display:flex;flex-direction:column;overflow:hidden">
    <div class="phead"><button class="back-btn" data-act="back"><i class="ph ph-arrow-left"></i></button>
      <h1>Network</h1><div class="act">
      <button class="back-btn" data-act="add-connection" style="background:var(--blue);border:0;color:#fff"><i class="ph ph-plus"></i></button></div></div>
    <div style="padding:12px 16px 0"><div class="card" style="background:var(--grad);color:#fff;border:0;display:flex;align-items:center;gap:14px">
      <i class="ph ph-graph" style="font-size:34px;opacity:.9"></i>
      <div><div style="font-size:22px;font-weight:800">${connected}</div><div style="font-size:12.5px;opacity:.85">Connected entities on Avnee Network</div></div>
    </div></div>
    <div class="seg">
      ${segBtn('network','all','All')}${segBtn('network','Client','Clients')}${segBtn('network','Individual','Individuals')}${segBtn('network','other','Banks & Vendors')}
    </div>
    <div class="scroll"><div class="list">${cards}</div><div class="spacer"></div></div>
  </div>`;
}

/* ---- Pending Actions ---- */
function viewPending() {
  const toneBg = { blue:'rgba(0,82,204,.12);color:var(--blue)', purple:'rgba(103,57,183,.14);color:var(--purple)', ink:'rgba(23,43,77,.1);color:var(--ink)' };
  const cards = S.pending.map(p => {
    const due = dueLabel(p.due);
    return `<div class="card">
      <div class="lrow" style="align-items:flex-start">
        <div class="n-ic" style="width:44px;height:44px;border-radius:13px;display:grid;place-items:center;flex-shrink:0;background:${toneBg[p.tone]||toneBg.blue}"><i class="ph ${p.icon}" style="font-size:22px"></i></div>
        <div class="lr-body">
          <div class="lr-t">${esc(p.title)}</div>
          <div class="lr-s"><i class="ph ph-buildings" style="font-size:13px"></i> ${esc(p.client)}</div>
        </div>
        <span class="pill ${due.cls}">${due.txt}</span>
      </div>
      <div class="muted" style="font-size:13px;line-height:1.45;margin:11px 2px 13px">${esc(p.detail)}</div>
      <div style="display:flex;gap:9px">
        <button class="btn btn-primary btn-sm" style="flex:1" data-act="approve-pending" data-id="${p.id}"><i class="ph ph-check"></i> Approve</button>
        <button class="btn btn-ghost btn-sm" style="flex:1" data-act="reject-pending" data-id="${p.id}"><i class="ph ph-x"></i> Decline</button>
      </div>
    </div>`;
  }).join('') || emptyState('ph-check-circle','All caught up','No pending actions need your attention.');

  return `<div class="screen">
    <div class="phead"><button class="back-btn" data-act="back"><i class="ph ph-arrow-left"></i></button>
      <h1>Pending Actions</h1>${S.pending.length?`<span class="pill red" style="margin-left:auto">${S.pending.length} pending</span>`:''}</div>
    <div class="scroll"><div class="list" style="padding-top:14px">${cards}</div><div class="spacer"></div></div>
  </div>`;
}

/* ---- shared empty ---- */
function emptyState(ic, h, p) { return `<div class="empty"><i class="ph ${ic}"></i><h3>${h}</h3><p>${p}</p></div>`; }

/* ============================================================
   SHEETS / MODALS  (rendered on body, outside #app re-render)
   ============================================================ */
let sheetEl;
function openSheet(html) {
  closeSheet();
  sheetEl = document.createElement('div');
  sheetEl.className = 'scrim';
  sheetEl.innerHTML = html;
  sheetEl.addEventListener('click', e => { if (e.target === sheetEl) closeSheet(); });
  document.body.appendChild(sheetEl);
}
function openDialog(html) {
  closeSheet();
  sheetEl = document.createElement('div');
  sheetEl.className = 'scrim center';
  sheetEl.innerHTML = html;
  sheetEl.addEventListener('click', e => { if (e.target === sheetEl) closeSheet(); });
  document.body.appendChild(sheetEl);
}
function closeSheet() { if (sheetEl) { sheetEl.remove(); sheetEl = null; } }

function sheetTaskDetail(id) {
  const t = S.tasks.find(x=>x.id===id); if (!t) return;
  const due = dueLabel(t.due), done = t.status==='done';
  const statusLabel = { todo:'To do', inprogress:'In progress', done:'Completed' }[t.status];
  openSheet(`<div class="sheet"><div class="sheet-grab"></div>
    <div class="sheet-h"><h3>Task details</h3><button class="x" data-act="close-sheet"><i class="ph ph-x"></i></button></div>
    <div class="sheet-body">
      <div style="display:flex;gap:10px;margin-bottom:6px">
        <span class="pill ${t.type==='GST'?'blue':'purple'}">${esc(t.type)}</span>
        <span class="pill ${done?'green':due.cls}">${done?'Completed':due.txt}</span>
        <span class="pill gray">${esc(t.priority)} priority</span>
      </div>
      <h2 style="font-size:18px;font-weight:700;margin:10px 0 14px;line-height:1.3">${esc(t.title)}</h2>
      <div class="kv"><span class="k">Client</span><span class="v">${esc(t.client)}</span></div>
      <div class="kv"><span class="k">Due date</span><span class="v">${new Date(t.due).toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short',year:'numeric'})}</span></div>
      <div class="kv"><span class="k">Status</span><span class="v">${statusLabel}</span></div>
      <div class="kv"><span class="k">Assigned to</span><span class="v">${esc(S.account.name)}</span></div>
      <div style="display:flex;gap:9px;margin-top:18px">
        ${done
          ? `<button class="btn btn-ghost" data-act="reopen-task" data-id="${t.id}"><i class="ph ph-arrow-counter-clockwise"></i> Reopen</button>`
          : `<button class="btn btn-primary" data-act="complete-task" data-id="${t.id}"><i class="ph ph-check-circle"></i> Mark complete</button>`}
      </div>
    </div></div>`);
}

function sheetNewTask() {
  const clients = S.network.filter(n=>n.type==='Client'||n.type==='Individual');
  openSheet(`<div class="sheet"><div class="sheet-grab"></div>
    <div class="sheet-h"><h3>New task</h3><button class="x" data-act="close-sheet"><i class="ph ph-x"></i></button></div>
    <div class="sheet-body">
      <div class="field"><label>Task title</label>
        <div class="input-wrap plain"><input id="nt-title" placeholder="e.g. File GSTR-3B for September" /></div></div>
      <div class="field"><label>Client</label>
        <div class="input-wrap plain"><select id="nt-client">${clients.map(c=>`<option>${esc(c.name)}</option>`).join('')}<option>Internal</option></select></div></div>
      <div class="field"><label>Category</label>
        <div class="input-wrap plain"><select id="nt-type">${['GST','TDS','ITR','Audit','ROC','Accounts','Billing'].map(t=>`<option>${t}</option>`).join('')}</select></div></div>
      <div style="display:flex;gap:12px">
        <div class="field" style="flex:1"><label>Priority</label>
          <div class="input-wrap plain"><select id="nt-prio"><option>High</option><option selected>Medium</option><option>Low</option></select></div></div>
        <div class="field" style="flex:1"><label>Due date</label>
          <div class="input-wrap plain"><input id="nt-due" type="date" value="${todayISO()}" /></div></div>
      </div>
      <button class="btn btn-primary btn-block" data-act="create-task" style="margin-top:8px"><i class="ph ph-plus-circle"></i> Create task</button>
    </div></div>`);
}

function sheetAddConnection() {
  openSheet(`<div class="sheet"><div class="sheet-grab"></div>
    <div class="sheet-h"><h3>Add to network</h3><button class="x" data-act="close-sheet"><i class="ph ph-x"></i></button></div>
    <div class="sheet-body">
      <div class="muted" style="font-size:13px;margin-bottom:16px">Connect with a client, supplier or partner using their Avnee ID, PAN or GSTIN.</div>
      <div class="field"><label>Entity name</label>
        <div class="input-wrap plain"><input id="ac-name" placeholder="e.g. Patel Enterprises" /></div></div>
      <div class="field"><label>Connect via</label>
        <div class="input-wrap plain"><select id="ac-via"><option>Avnee ID</option><option>PAN</option><option>GSTIN</option><option>Mobile / Invite</option></select></div></div>
      <div class="field"><label>Identifier</label>
        <div class="input-wrap plain"><input id="ac-id" placeholder="Avnee ID / PAN / GSTIN" /></div></div>
      <div class="field"><label>Entity type</label>
        <div class="input-wrap plain"><select id="ac-type"><option>Client</option><option>Individual</option><option>Vendor</option><option>Bank</option></select></div></div>
      <button class="btn btn-primary btn-block" data-act="create-connection" style="margin-top:6px"><i class="ph ph-paper-plane-tilt"></i> Send connection request</button>
    </div></div>`);
}

function sheetNetworkItem(id) {
  const n = S.network.find(x=>x.id===id); if (!n) return;
  openSheet(`<div class="sheet"><div class="sheet-grab"></div>
    <div class="sheet-h"><h3>Entity details</h3><button class="x" data-act="close-sheet"><i class="ph ph-x"></i></button></div>
    <div class="sheet-body">
      <div style="display:flex;flex-direction:column;align-items:center;text-align:center;padding:6px 0 16px">
        <img class="av sq" src="${avatar(n.name,true)}" width="72" height="72" />
        <div style="font-size:18px;font-weight:700;margin-top:12px">${esc(n.name)}</div>
        <div class="muted" style="font-size:13px;margin-top:3px">${esc(n.type)} · ${esc(n.sub)}</div>
        ${n.status==='connected'?'<span class="pill green" style="margin-top:9px"><i class="ph ph-link"></i> Connected</span>':'<span class="pill amber" style="margin-top:9px"><i class="ph ph-clock"></i> Request pending</span>'}
      </div>
      <div class="kv"><span class="k">Identifier</span><span class="v">${esc(n.id2)}</span></div>
      <div class="kv"><span class="k">Connected via</span><span class="v">${esc(n.via)}</span></div>
      <div class="kv"><span class="k">Type</span><span class="v">${esc(n.type)}</span></div>
      <div style="display:flex;gap:9px;margin-top:18px">
        <button class="btn btn-primary" data-act="chat-with" data-name="${esc(n.name)}"><i class="ph ph-chat-circle"></i> Message</button>
        <button class="btn btn-ghost" data-act="close-sheet"><i class="ph ph-share-network"></i> Share docs</button>
      </div>
    </div></div>`);
}

function sheetPendingItem(id) {
  const p = S.pending.find(x=>x.id===id); if (!p) return;
  const due = dueLabel(p.due);
  openSheet(`<div class="sheet"><div class="sheet-grab"></div>
    <div class="sheet-h"><h3>${esc(p.kind)}</h3><button class="x" data-act="close-sheet"><i class="ph ph-x"></i></button></div>
    <div class="sheet-body">
      <h2 style="font-size:18px;font-weight:700;line-height:1.3">${esc(p.title)}</h2>
      <div class="muted" style="font-size:13px;margin:6px 0 16px"><i class="ph ph-buildings"></i> ${esc(p.client)}</div>
      <div class="card" style="box-shadow:none;background:var(--surface-2)"><div style="font-size:13.5px;line-height:1.5">${esc(p.detail)}</div></div>
      <div class="kv" style="margin-top:6px"><span class="k">Due</span><span class="v">${due.txt}</span></div>
      ${p.amount?`<div class="kv"><span class="k">Amount</span><span class="v">${fmtINR(p.amount)}</span></div>`:''}
      <div style="display:flex;gap:9px;margin-top:18px">
        <button class="btn btn-primary" data-act="approve-pending" data-id="${p.id}"><i class="ph ph-check"></i> Approve</button>
        <button class="btn btn-ghost" data-act="reject-pending" data-id="${p.id}" style="color:var(--red)"><i class="ph ph-x"></i> Decline</button>
      </div>
    </div></div>`);
}

function sheetEditProfile() {
  const a = S.account;
  openSheet(`<div class="sheet"><div class="sheet-grab"></div>
    <div class="sheet-h"><h3>Personal details</h3><button class="x" data-act="close-sheet"><i class="ph ph-x"></i></button></div>
    <div class="sheet-body">
      <div class="field"><label>Full name</label><div class="input-wrap plain"><input id="ep-name" value="${esc(a.name)}" /></div></div>
      <div class="field"><label>Email</label><div class="input-wrap plain"><input id="ep-email" value="${esc(a.email)}" /></div></div>
      <div class="field"><label>Mobile</label><div class="input-wrap plain"><input id="ep-mobile" value="${esc(a.mobile)}" maxlength="10" /></div></div>
      <button class="btn btn-primary btn-block" data-act="save-profile"><i class="ph ph-check"></i> Save changes</button>
    </div></div>`);
}
function sheetEditFirm() {
  const a = S.account;
  openSheet(`<div class="sheet"><div class="sheet-grab"></div>
    <div class="sheet-h"><h3>Firm profile</h3><button class="x" data-act="close-sheet"><i class="ph ph-x"></i></button></div>
    <div class="sheet-body">
      <div class="field"><label>Firm name</label><div class="input-wrap plain"><input id="ef-name" value="${esc(a.businessName)}" /></div></div>
      <div class="field"><label>Firm type</label><div class="input-wrap plain"><select id="ef-type">
        ${['Chartered Accountants','Tax Consultants','Company Secretaries','Cost Accountants','Advisory Firm'].map(o=>`<option ${o===a.firmType?'selected':''}>${o}</option>`).join('')}</select></div></div>
      <button class="btn btn-primary btn-block" data-act="save-firm"><i class="ph ph-check"></i> Save changes</button>
    </div></div>`);
}

function dialogLogout() {
  openDialog(`<div class="sheet dialog"><div class="dialog-pad">
    <div class="di" style="background:rgba(229,72,77,.12)"><i class="ph ph-sign-out" style="color:var(--red)"></i></div>
    <h3>Log out?</h3><p>You'll need to verify your mobile number again to log back in.</p>
    <div class="dialog-acts">
      <button class="btn btn-ghost" data-act="close-sheet">Cancel</button>
      <button class="btn btn-primary" style="background:var(--red);box-shadow:none" data-act="confirm-logout">Log out</button>
    </div></div></div>`);
}
function dialogAbout() {
  openDialog(`<div class="sheet dialog"><div class="dialog-pad">
    <div class="di" style="background:var(--grad)"><svg viewBox="0 0 100 100" width="30" height="30"><path d="M50 20 L78 80 L62 80 L50 52 L38 80 L22 80 Z" fill="white"/></svg></div>
    <h3>Avnee Finverse</h3>
    <p>A mobile-first Enterprise Operating System for India's businesses.<br><br><b>Run your business 10× faster, safer and simpler.</b><br><br>Version 1.0 · Demo build</p>
    <div class="dialog-acts"><button class="btn btn-primary" data-act="close-sheet">Got it</button></div>
  </div></div>`);
}

/* ============================================================
   ACTION DISPATCHER
   ============================================================ */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]'); if (!t) return;
  const act = t.dataset.act, id = t.dataset.id;

  switch (act) {
    /* ---- auth ---- */
    case 'go-register': S.authMode = 'register'; renderApp(); break;
    case 'go-login': S.authMode = 'login'; renderApp(); break;
    case 'toggle-eye': { const inp = byId('r-pass'); if (inp) { inp.type = inp.type==='password'?'text':'password'; t.className = inp.type==='password'?'ph ph-eye eye':'ph ph-eye-slash eye'; } break; }
    case 'login-otp': {
      const mob = (byId('f-mobile')?.value||'').replace(/\D/g,'');
      if (mob.length !== 10) return toast('Enter a valid 10-digit mobile', true);
      if (mob !== S.account.mobile) return toast('No account found. Please register.', true);
      S.pendingMobile = mob; S.authMode = 'otp'; renderApp();
      setTimeout(()=>{ document.querySelectorAll('.otp-d').forEach((d,i)=> d.value = OTP[i]||''); }, 350);
      break;
    }
    case 'resend-otp': toast('OTP resent: ' + OTP); setTimeout(()=>{ document.querySelectorAll('.otp-d').forEach((d,i)=> d.value = OTP[i]||''); }, 100); break;
    case 'verify-otp': {
      const code = [...document.querySelectorAll('.otp-d')].map(d=>d.value).join('');
      if (code !== OTP) return toast('Invalid OTP. Try ' + OTP, true);
      S.auth = true; S.tab = 'home'; S.stack = []; delete S.authMode; save(); renderApp();
      toast('Welcome back, ' + S.account.name.replace(/^CA\s+/i,'') + '!');
      break;
    }
    case 'do-register': {
      const name = byId('r-name').value.trim(), mobile = byId('r-mobile').value.replace(/\D/g,''),
            email = byId('r-email').value.trim(), biz = byId('r-biz').value.trim(), pass = byId('r-pass').value;
      if (!name) return toast('Enter your name', true);
      if (mobile.length !== 10) return toast('Enter a valid 10-digit mobile', true);
      if (!/^\S+@\S+\.\S+$/.test(email)) return toast('Enter a valid email', true);
      if (!biz) return toast('Enter your business name', true);
      if (pass.length < 4) return toast('Password too short', true);
      S.account = { name, mobile, email, businessName: biz, firmType:'Chartered Accountants', password: pass };
      S.pendingMobile = mobile; S.authMode = 'otp'; save(); renderApp();
      setTimeout(()=>{ document.querySelectorAll('.otp-d').forEach((d,i)=> d.value = OTP[i]||''); }, 350);
      break;
    }

    /* ---- nav ---- */
    case 'tab': setTab(t.dataset.tab); break;
    case 'back': back(); break;
    case 'seg': S.seg[t.dataset.group] = t.dataset.val; save(); renderApp(); break;
    case 'open-notifications': pushView({ type:'notifications' }); break;
    case 'open-settings': pushView({ type:'settings' }); break;
    case 'open-network': pushView({ type:'network' }); break;
    case 'open-pending': pushView({ type:'pending' }); break;
    case 'open-chat': pushView({ type:'chat', id }); break;

    /* ---- tasks ---- */
    case 'open-task': sheetTaskDetail(id); break;
    case 'new-task': sheetNewTask(); break;
    case 'toggle-task': {
      e.stopPropagation();
      const tk = S.tasks.find(x=>x.id===id);
      tk.status = tk.status==='done' ? 'todo' : 'done';
      save(); renderApp(); toast(tk.status==='done'?'Task completed ✓':'Task reopened');
      break;
    }
    case 'complete-task': { const tk=S.tasks.find(x=>x.id===id); tk.status='done'; save(); closeSheet(); renderApp(); toast('Task completed ✓'); break; }
    case 'reopen-task': { const tk=S.tasks.find(x=>x.id===id); tk.status='todo'; save(); closeSheet(); renderApp(); toast('Task reopened'); break; }
    case 'create-task': {
      const title = byId('nt-title').value.trim();
      if (!title) return toast('Enter a task title', true);
      S.tasks.unshift({ id:'t'+Date.now(), title, client: byId('nt-client').value, type: byId('nt-type').value,
        due: byId('nt-due').value || todayISO(), priority: byId('nt-prio').value, status:'todo' });
      save(); closeSheet(); renderApp(); toast('Task created');
      break;
    }

    /* ---- chat ---- */
    case 'send-chat': {
      const inp = byId('chatInput'); const txt = inp.value.trim(); if (!txt) break;
      const c = S.chats.find(x=>x.id===id);
      c.msgs.push({ f:'me', t:txt, ts: Date.now() }); inp.value=''; save(); renderApp();
      // simulated reply for client chats
      if (c.type !== 'group') {
        c.typing = true; save();
        setTimeout(()=>{ renderApp(); }, 120);
        setTimeout(()=>{
          c.typing = false;
          const replies = ['Noted, thank you sir. 🙏','Sure, I\'ll arrange that.','Understood. Please proceed.','Great, that works for us.','Thanks for the quick update!'];
          c.msgs.push({ f:'them', t: replies[c.msgs.length % replies.length], ts: Date.now() });
          save(); if (S.stack[S.stack.length-1]?.id===id) renderApp();
        }, 1500);
      }
      break;
    }
    case 'chat-with': {
      const nm = t.dataset.name;
      let c = S.chats.find(x=>x.name===nm);
      if (!c) { c = { id:'c'+Date.now(), name:nm, type:'client', online:false, msgs:[] }; S.chats.unshift(c); }
      closeSheet(); S.tab='chat'; S.stack=[{ type:'chat', id:c.id }]; save(); renderApp();
      break;
    }

    /* ---- AI ---- */
    case 'ai-suggest': sendAI(t.dataset.q); break;
    case 'ai-send': { const inp=byId('aiInput'); const q=inp.value.trim(); if(q){ inp.value=''; sendAI(q);} break; }
    case 'ai-clear': S.ai = []; save(); renderApp(); break;

    /* ---- notifications ---- */
    case 'read-notif': { const n=S.notifications.find(x=>x.id===id); if(n)n.read=true; save(); renderApp(); break; }
    case 'read-all': S.notifications.forEach(n=>n.read=true); save(); renderApp(); toast('All marked as read'); break;

    /* ---- network ---- */
    case 'add-connection': sheetAddConnection(); break;
    case 'open-network-item': sheetNetworkItem(id); break;
    case 'create-connection': {
      const nm = byId('ac-name').value.trim();
      if (!nm) return toast('Enter an entity name', true);
      S.network.unshift({ id:'n'+Date.now(), name:nm, type:byId('ac-type').value, sub:'Newly added',
        id2: byId('ac-id').value.trim() || '—', status:'pending', via: byId('ac-via').value });
      save(); closeSheet(); renderApp(); toast('Connection request sent');
      break;
    }

    /* ---- pending ---- */
    case 'open-pending-item': sheetPendingItem(id); break;
    case 'approve-pending': {
      e.stopPropagation();
      const idx = S.pending.findIndex(x=>x.id===id); if(idx<0)break;
      const p = S.pending[idx]; S.pending.splice(idx,1);
      closeSheet(); save(); renderApp(); toast(p.title + ' — approved ✓');
      break;
    }
    case 'reject-pending': {
      const idx = S.pending.findIndex(x=>x.id===id); if(idx<0)break;
      S.pending.splice(idx,1); closeSheet(); save(); renderApp(); toast('Action declined');
      break;
    }

    /* ---- settings ---- */
    case 'toggle-pref': {
      const k=t.dataset.key; S.prefs[k]=!S.prefs[k]; save(); renderApp();
      if (k==='dark') toast('Dark mode is on the roadmap 🌙');
      break;
    }
    case 'cycle-lang': {
      const langs=['English','हिंदी','मराठी','ગુજરાતી','தமிழ்','বাংলা'];
      const i=langs.indexOf(S.prefs.lang); S.prefs.lang=langs[(i+1)%langs.length]; save(); renderApp();
      break;
    }
    case 'edit-profile': sheetEditProfile(); break;
    case 'edit-firm': sheetEditFirm(); break;
    case 'save-profile': {
      const nm=byId('ep-name').value.trim(), em=byId('ep-email').value.trim(), mo=byId('ep-mobile').value.replace(/\D/g,'');
      if(!nm) return toast('Name required', true);
      S.account.name=nm; S.account.email=em; S.account.mobile=mo; save(); closeSheet(); renderApp(); toast('Profile updated');
      break;
    }
    case 'save-firm': {
      S.account.businessName=byId('ef-name').value.trim()||S.account.businessName; S.account.firmType=byId('ef-type').value;
      save(); closeSheet(); renderApp(); toast('Firm profile updated');
      break;
    }
    case 'about': dialogAbout(); break;
    case 'logout': dialogLogout(); break;
    case 'confirm-logout': S.auth=false; S.authMode='login'; S.stack=[]; closeSheet(); save(); renderApp(); break;

    /* ---- misc ---- */
    case 'close-sheet': closeSheet(); break;
    case 'soon': toast('Available in the full version 🚀'); break;
    case 'hard-reset': localStorage.removeItem(KEY); load(); renderApp(); break;
  }
});

/* AI send helper (with typing simulation) */
function sendAI(q) {
  if (!q) return;
  S.ai.push({ f:'me', t:q, ts:Date.now() });
  S.aiTyping = true; save();
  if (S.tab !== 'ai') S.tab = 'ai';
  renderApp();
  setTimeout(() => {
    S.aiTyping = false;
    S.ai.push({ f:'ai', t: aiAnswer(q), ts: Date.now() });
    save(); if (S.tab==='ai' && !S.stack.length) renderApp();
  }, 1300);
}

/* OTP auto-advance + Enter-to-send on inputs */
document.addEventListener('input', e => {
  if (e.target.classList.contains('otp-d')) {
    if (e.target.value && e.target.nextElementSibling) e.target.nextElementSibling.focus();
  }
  if (e.target.id === 'appSearch') {
    const q = e.target.value.trim().toLowerCase();
    let anyVisible = false;
    document.querySelectorAll('.drawer-sec').forEach(sec => {
      let secVisible = false;
      sec.querySelectorAll('.app-ico').forEach(ico => {
        const match = ico.dataset.name.toLowerCase().includes(q);
        ico.style.display = match ? '' : 'none';
        if (match) secVisible = true;
      });
      sec.style.display = secVisible ? '' : 'none';
      if (secVisible) anyVisible = true;
    });
    const empty = document.getElementById('drawerEmpty');
    if (empty) empty.style.display = anyVisible ? 'none' : 'block';
  }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'chatInput') { const v=document.querySelector('[data-act="send-chat"]'); v&&v.click(); }
  if (e.target.id === 'aiInput') { document.querySelector('[data-act="ai-send"]')?.click(); }
  if (e.target.id === 'f-mobile') document.querySelector('[data-act="login-otp"]')?.click();
});

/* ============================================================
   BOOT
   ============================================================ */
load();
renderApp();
