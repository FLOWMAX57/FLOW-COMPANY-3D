// منطق الشركة: اجتماعات، قرارات، مالية، تواصل. يستخدم AgentSystem من الخارج فقط.
import { PERSONAS, IDS } from './personas.js';

const KEY = 'flow_company_game_v1';
const SALARY = 120, RENT = 200, BASE_INCOME = 500, KEEP_TASKS = 80;
const PROPOSALS = [
  { re: /حمل[ةه]|تسويق|إعلان|اعلان/, title: 'حملة تسويقية', cost: 1500, income: 220 },
  { re: /طور|تطوير|تطبيق|موقع|نظام|منتج/, title: 'مشروع تطوير', cost: 2000, income: 260 },
  { re: /شراء|اشتر|سيرفر|خادم|أجهزة|اجهزة/, title: 'شراء تجهيزات', cost: 1200, income: 90 },
  { re: /وظف|توظيف/, title: 'توسيع الفريق', cost: 900, income: 110 }
];
const fresh = () => ({ version: 1, meta: {}, decisions: [], meetings: [], projects: [], ledger: [], messages: [], seq: 1 });

export class Company {
  constructor(agents, storage = globalThis.localStorage) {
    this.agents = agents;
    this.storage = storage;
    this.listeners = new Set();
    this.data = fresh();
    try {
      const d = JSON.parse(storage?.getItem(KEY) || 'null');
      if (d?.version === 1) this.data = { ...fresh(), ...d };
    } catch {}
    agents.on('task-completed', e => this.onDone(e.task, true));
    agents.on('task-failed', e => this.onDone(e.task, false));
    this.recover();
  }
  // مهمة انقطعت بإغلاق الصفحة تبقى working للأبد؛ نعيدها للطابور قبل start().
  recover() {
    let changed = false;
    for (const t of this.agents.state.tasks) if (t.status === 'working') { t.status = 'queued'; changed = true; }
    for (const a of this.agents.state.agents) if (a.status === 'working') { a.status = 'idle'; a.currentTaskId = null; changed = true; }
    if (changed) this.agents.save();
  }
  onChange(fn) { this.listeners.add(fn); }
  changed() {
    try { this.storage?.setItem(KEY, JSON.stringify(this.data)); } catch (e) { console.warn(e); }
    this.listeners.forEach(fn => fn());
  }
  id() { return this.data.seq++; }
  get balance() { return this.agents.state.company.balance; }
  get day() { return this.agents.state.company.day; }
  finance() {
    return {
      dailyCost: IDS.length * SALARY + RENT,
      dailyIncome: BASE_INCOME + this.data.projects.reduce((s, p) => s + p.income, 0)
    };
  }
  message(from, to, text) {
    this.data.messages.push({ from, to, text: String(text).slice(0, 600), day: this.day });
    this.data.messages.splice(0, this.data.messages.length - 60);
  }
  order(agentId, text, { priority = 'normal', kind = 'order', ...extra } = {}) {
    const id = this.agents.assignTask(agentId, text, { priority });
    this.data.meta[id] = { kind, ...extra };
    this.changed();
    return id;
  }
  // سؤال عن بيانات موجودة يُجاب فوراً من الحالة الحقيقية؛ غيره يصبح مهمة.
  talk(agentId, text) {
    text = String(text).trim();
    if (!text) return;
    const a = this.agents.getAgent(agentId);
    this.message('you', agentId, text);
    let reply;
    if (/^(كيف حالك|حالتك|وين وصلت|شنو شغال|ماذا تعمل|الحالة)/.test(text)) {
      const cur = a.currentTaskId && this.agents.state.tasks.find(t => t.id === a.currentTaskId);
      const q = this.agents.getTasks({ agentId, status: 'queued' }).length;
      reply = cur ? `أعمل الآن على: ${cur.description}. في الانتظار: ${q}.` : `لا أنفذ مهمة الآن. في الانتظار: ${q}، المنجز: ${a.stats.completed}.`;
    } else if (/^(ذاكرتك|ماذا تتذكر|بتتذكر)/.test(text)) {
      reply = a.memory.slice(-3).map(m => '• ' + m.text.slice(0, 120)).join('\n') || 'لا توجد ذكريات بعد.';
    } else if (/^(الرصيد|الميزانية|كم الرصيد)/.test(text)) {
      const f = this.finance();
      reply = `الرصيد ${this.balance}$، الدخل اليومي ${f.dailyIncome}$، المصروف ${f.dailyCost}$.`;
    } else {
      this.order(agentId, text, { kind: 'chat' });
      reply = 'استلمت طلبك وأضفته لمهامي. سأرد بعد التنفيذ.';
    }
    this.message(agentId, 'you', reply);
    this.agents.addMemory(agentId, 'المدير قال: ' + text, 'chat');
    this.changed();
  }
  meeting(topic, ids) {
    topic = String(topic).trim().slice(0, 200);
    if (!topic || ids.length < 2) throw new Error('حدد موضوعاً ومشاركين اثنين على الأقل');
    if (this.activeMeeting()) throw new Error('يوجد اجتماع جارٍ الآن');
    const m = { id: this.id(), topic, ids, day: this.day, status: 'active', notes: {}, tasks: [] };
    this.data.meetings.push(m);
    this.data.meetings.splice(0, this.data.meetings.length - 20);
    for (const a of ids) m.tasks.push(this.order(a, 'اجتماع: ' + topic, { priority: 'high', kind: 'meeting', meetingId: m.id }));
    return m.id;
  }
  activeMeeting() { return this.data.meetings.find(m => m.status === 'active') || null; }
  propose(agentId, p, about) {
    if (this.data.decisions.some(d => d.status === 'pending' && d.title === p.title)) return;
    const d = { id: this.id(), by: agentId, title: p.title, about, cost: p.cost, income: p.income, status: 'pending', opinion: '', day: this.day };
    this.data.decisions.push(d);
    this.data.decisions.splice(0, this.data.decisions.length - 40);
    if (agentId !== 'finance') {
      const ask = `مراجعة مالية: ${p.title} بتكلفة ${p.cost}$`;
      this.message(agentId, 'finance', ask);
      this.agents.addMemory('finance', `${PERSONAS[agentId].name} طلب: ${ask}`, 'colleague');
      this.order('finance', ask, { priority: 'high', kind: 'review', decisionId: d.id });
    } else d.opinion = this.opinion(d);
    this.message(agentId, 'you', `أحتاج موافقتك: ${p.title} (${p.cost}$)`);
  }
  opinion(d) {
    const left = this.balance - d.cost, need = this.finance().dailyCost * 10;
    const back = Math.ceil(d.cost / d.income);
    return left < 0 ? `أرفض: الرصيد لا يكفي.` : left < need
      ? `تحفظ: يبقى ${left}$ وهو أقل من احتياطي 10 أيام (${need}$). استرداد خلال ${back} يوم.`
      : `أوافق: يبقى ${left}$، واسترداد متوقع خلال ${back} يوم.`;
  }
  decide(id, approve) {
    const d = this.data.decisions.find(x => x.id === id);
    if (!d || d.status !== 'pending') return;
    if (approve && this.balance < d.cost) throw new Error('الرصيد لا يكفي');
    d.status = approve ? 'approved' : 'rejected';
    this.agents.addMemory(d.by, `قرار المدير: ${approve ? 'وافق' : 'رفض'} على ${d.title}`, 'decision');
    this.message('you', d.by, `${approve ? 'موافق' : 'مرفوض'}: ${d.title}`);
    if (approve) {
      this.book('expense', d.cost, d.title);
      this.agents.updateCompany({ balance: this.balance - d.cost });
      this.data.projects.push({ title: d.title, income: d.income });
      this.order(d.by, 'تنفيذ القرار المعتمد: ' + d.title, { priority: 'high', kind: 'execute' });
    }
    this.changed();
  }
  book(type, amount, label) {
    this.data.ledger.push({ type, amount, label, day: this.day });
    this.data.ledger.splice(0, this.data.ledger.length - 100);
  }
  totals() {
    const sum = t => this.data.ledger.filter(l => l.type === t).reduce((s, l) => s + l.amount, 0);
    return { income: sum('income'), expense: sum('expense') };
  }
  endDay() {
    const f = this.finance();
    this.book('income', f.dailyIncome, 'إيرادات اليوم');
    this.book('expense', f.dailyCost, 'رواتب وإيجار');
    this.agents.updateCompany({ balance: this.balance + f.dailyIncome - f.dailyCost, day: this.day + 1 });
    this.order('finance', `تقرير مالي لليوم ${this.day}`, { kind: 'daily' });
    this.order('ceo', `خطة أولويات اليوم ${this.day}`, { kind: 'daily' });
  }
  onDone(task, ok) {
    const meta = this.data.meta[task.id] || { kind: 'order' };
    const who = task.agentId, p = PERSONAS[who];
    this.message(who, 'you', ok ? `أنجزت: ${task.description}` : `فشلت: ${task.description} (${task.error})`);
    if (ok && (meta.kind === 'order' || meta.kind === 'chat')) {
      const hit = PROPOSALS.find(x => x.re.test(task.description));
      if (hit) this.propose(who, hit, task.description);
    }
    if (meta.kind === 'review') {
      const d = this.data.decisions.find(x => x.id === meta.decisionId);
      if (d) {
        d.opinion = ok ? this.opinion(d) : 'تعذرت المراجعة المالية.';
        this.message('finance', d.by, d.opinion);
        this.agents.addMemory(d.by, `رأي ${p.name}: ${d.opinion}`, 'colleague');
      }
    }
    if (meta.kind === 'meeting') this.closeMeeting(meta.meetingId, who, ok ? task.result : 'لم يقدم مساهمة');
    this.prune();
    this.changed();
  }
  closeMeeting(id, who, text) {
    const m = this.data.meetings.find(x => x.id === id);
    if (!m) return;
    m.notes[who] = String(text).slice(0, 700);
    if (!m.ids.every(i => i in m.notes)) return;
    m.status = 'done';
    for (const me of m.ids) for (const other of m.ids) if (me !== other)
      this.agents.addMemory(me, `من اجتماع "${m.topic}" — ${PERSONAS[other].name}: ${m.notes[other].split('\n').slice(1, 3).join(' ')}`, 'colleague');
    const hit = PROPOSALS.find(x => x.re.test(m.topic));
    if (hit) this.propose(m.ids.includes('ceo') ? 'ceo' : m.ids[0], hit, 'ناتج اجتماع: ' + m.topic);
  }
  // يحدّ عدد المهام القديمة (طلب عقد التكامل).
  prune() {
    const tasks = this.agents.state.tasks;
    const done = tasks.filter(t => t.status === 'completed' || t.status === 'failed');
    if (done.length <= KEEP_TASKS) return;
    const drop = new Set(done.slice(0, done.length - KEEP_TASKS).map(t => t.id));
    this.agents.state.tasks = tasks.filter(t => !drop.has(t.id));
    drop.forEach(id => delete this.data.meta[id]);
    this.agents.save();
  }
  // الحالة المعروضة: مشتقة من المهام الحقيقية، لا من حركة الشخصية.
  status(agentId) {
    const a = this.agents.getAgent(agentId);
    const cur = a.status === 'working' && this.agents.state.tasks.find(t => t.id === a.currentTaskId);
    const meet = this.activeMeeting();
    const q = this.agents.getTasks({ agentId, status: 'queued' }).length;
    let code = 'idle', label = 'متفرغ';
    if (meet?.ids.includes(agentId)) { code = 'meeting'; label = cur ? 'يعمل في الاجتماع' : 'في اجتماع'; }
    else if (cur) { code = 'working'; label = 'ينفذ مهمة'; }
    else if (q) { code = 'queued'; label = `بانتظار التنفيذ (${q})`; }
    else if (this.data.decisions.some(d => d.status === 'pending' && d.by === agentId)) { code = 'approval'; label = 'ينتظر موافقتك'; }
    return { code, label, working: !!cur, task: cur || null, queued: q };
  }
  reset() { this.storage?.removeItem(KEY); this.agents.reset(); }
}
