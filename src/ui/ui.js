// الواجهة: HTML فقط. كل النصوص تُدرج عبر textContent (دون innerHTML).
import { PERSONAS, IDS } from '../game/personas.js';
import { createRemoteBrain } from '../game/brain.js';

export const $ = s => document.querySelector(s);
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  Object.assign(el, props);
  el.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
  return el;
}
const who = id => id === 'you' ? 'أنت' : PERSONAS[id].name;
const STATUS = { queued: 'في الانتظار', working: 'قيد التنفيذ', completed: 'مكتملة', failed: 'فشلت' };
const TABS = { team: 'الموظفون', tasks: 'المهام', meet: 'الاجتماعات', decide: 'القرارات', money: 'المالية', log: 'المراسلات', set: 'الإعدادات' };

export function createUI({ agents, company, localBrain, getWorld }) {
  let tab = 'team', selected = null, open = false;
  const panel = $('#panel'), body = $('#body'), tabs = $('#tabs');
  const drafts = {};

  function toast(text) {
    const el = h('div', { className: 'toast', textContent: text });
    $('#toasts').append(el);
    while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove();
    setTimeout(() => el.remove(), 4500);
  }
  const attempt = fn => { try { fn(); } catch (e) { toast(e.message); } render(); };
  const field = (key, tag, props) => {
    const el = h(tag, props);
    el.dataset.key = key;
    if (drafts[key] !== undefined) el.value = drafts[key];
    el.oninput = () => drafts[key] = el.value;
    return el;
  };
  const clearDraft = key => delete drafts[key];
  const button = (text, onclick, className = '') => h('button', { textContent: text, onclick, className });
  const card = (...k) => h('div', { className: 'card' }, ...k);
  const muted = t => h('div', { className: 'muted', textContent: t });
  const report = (title, text) => h('details', {}, h('summary', { textContent: title }), h('pre', { textContent: text }));

  function orderForm(id) {
    const key = 'order-' + id;
    const input = field(key, 'textarea', { rows: 2, placeholder: 'اكتب المهمة… مثال: جهز حملة تسويقية للمنتج' });
    const pr = field(key + 'p', 'select');
    pr.append(...[['normal', 'أولوية عادية'], ['high', 'أولوية عالية'], ['low', 'أولوية منخفضة']].map(([v, t]) => h('option', { value: v, textContent: t })));
    pr.value = drafts[key + 'p'] || 'normal';
    const send = kind => attempt(() => {
      const text = input.value.trim();
      if (!text) throw new Error('اكتب النص أولاً');
      clearDraft(key); input.value = '';
      if (kind === 'talk') company.talk(id, text); else company.order(id, text, { priority: pr.value });
    });
    return h('div', { className: 'form' }, input, h('div', { className: 'row' }, pr, button('إسناد مهمة', () => send('order'), 'primary'), button('تحدّث', () => send('talk'))));
  }

  function agentCard(id) {
    const p = PERSONAS[id], a = agents.getAgent(id), s = company.status(id);
    const mine = agents.getTasks({ agentId: id });
    const done = mine.filter(t => t.status === 'completed').slice(-5).reverse();
    const chat = company.data.messages.filter(m => (m.from === id && m.to === 'you') || (m.from === 'you' && m.to === id)).slice(-6);
    return [
      button('→ كل الموظفين', () => { selected = null; render(); }),
      card(h('h3', { textContent: `${p.name} — ${p.title}` }), muted(p.trait), h('span', { className: 'badge ' + s.code, textContent: s.label }),
        s.task && h('div', { textContent: 'الآن: ' + s.task.description }),
        muted(`منجزة ${a.stats.completed} • فاشلة ${a.stats.failed}`),
        h('ul', {}, p.goals.map(g => h('li', { textContent: g })))),
      card(orderForm(id), muted('للاستعلام الفوري اكتب: الحالة / ذاكرتك / الرصيد ثم اضغط تحدّث.'),
        chat.map(m => h('div', { className: 'msg ' + (m.from === 'you' ? 'me' : ''), textContent: `${who(m.from)}: ${m.text}` }))),
      card(h('h4', { textContent: 'التقارير' }), done.length ? done.map(t => report(t.description, t.result)) : muted('لا توجد تقارير بعد.')),
      card(h('h4', { textContent: `الذاكرة (${a.memory.length}/60)` }), a.memory.slice(-8).reverse().map(m => h('div', { className: 'mem', textContent: m.text.slice(0, 220) })))
    ];
  }

  const views = {
    team: () => selected ? agentCard(selected) : IDS.map(id => {
      const p = PERSONAS[id], s = company.status(id);
      return card(h('h3', { textContent: p.name }), muted(p.title), h('span', { className: 'badge ' + s.code, textContent: s.label }),
        s.task && h('div', { textContent: s.task.description }), button('فتح البطاقة', () => { selected = id; render(); }, 'primary'));
    }),
    tasks: () => {
      const list = [...agents.getState().tasks].reverse().slice(0, 40);
      return list.length ? list.map(t => card(h('div', { textContent: t.description }),
        muted(`${who(t.agentId)} • أولوية ${{ high: 'عالية', normal: 'عادية', low: 'منخفضة' }[t.priority]}`),
        h('span', { className: 'badge ' + t.status, textContent: STATUS[t.status] }),
        t.result && report('التقرير', t.result), t.error && muted('الخطأ: ' + t.error),
        t.status === 'failed' && button('إعادة المحاولة', () => attempt(() => company.order(t.agentId, t.description, { priority: t.priority })))))
        : muted('لا توجد مهام. أسند مهمة من بطاقة أي موظف.');
    },
    meet: () => {
      const input = field('topic', 'input', { placeholder: 'موضوع الاجتماع' });
      const checks = IDS.map(id => {
        const c = h('input', { type: 'checkbox', value: id, checked: drafts['m' + id] !== false });
        c.onchange = () => drafts['m' + id] = c.checked;
        return h('label', {}, c, ' ' + PERSONAS[id].name);
      });
      return [card(input, h('div', { className: 'row' }, checks), button('عقد الاجتماع', () => attempt(() => {
        company.meeting(input.value, IDS.filter(id => drafts['m' + id] !== false));
        clearDraft('topic'); input.value = ''; toast('بدأ الاجتماع — القاعة في الطابق الثالث');
      }), 'primary')),
      ...[...company.data.meetings].reverse().map(m => card(h('h4', { textContent: m.topic }),
        h('span', { className: 'badge ' + (m.status === 'done' ? 'completed' : 'working'), textContent: m.status === 'done' ? 'انتهى' : 'جارٍ' }),
        Object.entries(m.notes).map(([id, n]) => report('مساهمة ' + who(id), n))))];
    },
    decide: () => company.data.decisions.length ? [...company.data.decisions].reverse().map(d => card(
      h('h4', { textContent: `${d.title} — ${d.cost}$` }), muted(`اقتراح ${who(d.by)} • دخل متوقع ${d.income}$ يومياً`), muted(d.about),
      h('div', { textContent: 'رأي المالية: ' + (d.opinion || 'قيد المراجعة…') }),
      d.status === 'pending'
        ? h('div', { className: 'row' }, button('موافقة', () => attempt(() => company.decide(d.id, true)), 'primary'), button('رفض', () => attempt(() => company.decide(d.id, false)), 'danger'))
        : h('span', { className: 'badge ' + (d.status === 'approved' ? 'completed' : 'failed'), textContent: d.status === 'approved' ? 'معتمد' : 'مرفوض' })))
      : muted('لا توجد قرارات. اطلب مثلاً: "جهز حملة تسويقية" أو "طور تطبيق الشركة".'),
    money: () => {
      const f = company.finance(), t = company.totals();
      const stat = (k, v) => h('div', { className: 'stat' }, muted(k), h('b', { textContent: v + '$' }));
      return [h('div', { className: 'stats' }, stat('الرصيد', company.balance), stat('إجمالي الإيرادات', t.income), stat('إجمالي المصروفات', t.expense), stat('صافي الربح', t.income - t.expense), stat('دخل يومي', f.dailyIncome), stat('مصروف يومي', f.dailyCost)),
        button(`إنهاء اليوم ${company.day}`, () => attempt(() => company.endDay()), 'primary'),
        card(company.data.ledger.length ? [...company.data.ledger].reverse().slice(0, 25).map(l => h('div', { className: 'line ' + l.type, textContent: `يوم ${l.day} • ${l.label}: ${l.type === 'income' ? '+' : '−'}${l.amount}$` })) : muted('لا توجد حركات بعد.'))];
    },
    log: () => company.data.messages.length ? card([...company.data.messages].reverse().map(m => h('div', { className: 'mem', textContent: `يوم ${m.day} • ${who(m.from)} ← ${who(m.to)}: ${m.text}` }))) : muted('لا توجد مراسلات بعد.'),
    set: () => {
      const url = field('url', 'input', { type: 'url', placeholder: 'https://your-backend.example/agent', dir: 'ltr' });
      if (drafts.url === undefined) url.value = localStorage.getItem('flow_backend_url') || '';
      return [card(h('h4', { textContent: 'مزود الذكاء الاصطناعي' }), muted(agents.model === localBrain ? 'الحالي: محرك محلي بقواعد ثابتة' : 'الحالي: الخادم الخارجي'), url,
        h('div', { className: 'row' }, button('ربط الخادم', () => attempt(() => {
          const u = new URL(url.value);
          if (u.protocol !== 'https:' && u.hostname !== 'localhost') throw new Error('استخدم رابط https');
          localStorage.setItem('flow_backend_url', u.href); agents.setModelProvider(createRemoteBrain(u.href)); toast('تم ربط الخادم');
        }), 'primary'), button('المحرك المحلي', () => attempt(() => agents.setModelProvider(localBrain)))),
        muted('لا تضع مفتاح API هنا. المفتاح يبقى داخل الخادم.')),
      card(button('تصفير الشركة', () => { if (confirm('حذف كل المهام والذاكرة والأموال؟')) { company.reset(); location.reload(); } }, 'danger'))];
    }
  };

  function render() {
    const s = company.finance();
    $('#money').textContent = `${company.balance}$`;
    $('#day').textContent = `اليوم ${company.day}`;
    const pending = company.data.decisions.filter(d => d.status === 'pending').length;
    $('#pending').textContent = pending || '';
    $('#pending').hidden = !pending;
    if (!open) return;
    tabs.replaceChildren(...Object.entries(TABS).map(([k, t]) => button(k === 'decide' && pending ? `${t} (${pending})` : t, () => { tab = k; selected = null; body.scrollTop = 0; render(); }, k === tab ? 'on' : '')));
    // لا نعيد البناء أثناء الكتابة حتى لا تُغلق لوحة المفاتيح في الجوال.
    if (/TEXTAREA|SELECT|INPUT/.test(document.activeElement?.tagName) && body.contains(document.activeElement) && document.activeElement.type !== 'checkbox') return;
    const top = body.scrollTop;
    const opened = new Set([...body.querySelectorAll('details[open] summary')].map(e => e.textContent));
    body.replaceChildren(...[views[tab]()].flat());
    body.querySelectorAll('details').forEach(d => d.open = opened.has(d.firstChild.textContent));
    body.scrollTop = top;
  }

  function show(nextTab = tab, agent = null) {
    tab = nextTab; selected = agent; open = true; panel.hidden = false;
    if (getWorld()) getWorld().paused = true;
    document.activeElement?.blur(); body.scrollTop = 0; render();
  }
  function hide() {
    open = false; panel.hidden = true; document.activeElement?.blur();
    if (getWorld()) getWorld().paused = false;
  }
  function lift() {
    const box = $('#lift');
    box.replaceChildren(h('h3', { textContent: 'المصعد' }), ...['الاستقبال', 'التقنية', 'التسويق والمالية', 'الإدارة والاجتماعات'].map((n, i) =>
      button(`${i} — ${n}`, () => { getWorld().setFloor(i); box.hidden = true; getWorld().paused = false; }, i === getWorld().floor ? 'on' : '')).reverse(),
      button('إغلاق', () => { box.hidden = true; getWorld().paused = false; }));
    box.hidden = false; getWorld().paused = true;
  }
  $('#open').onclick = () => show('team');
  $('#close').onclick = hide;
  addEventListener('keydown', e => { if (e.code === 'Escape') { hide(); $('#lift').hidden = true; if (getWorld()) getWorld().paused = false; } });

  let queued = false;
  const schedule = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; render(); getWorld()?.refresh(); }, 30); };
  // نؤجل التحديث: AgentSystem يعيد حالة الموظف إلى idle بعد إطلاق task-completed.
  agents.on('*', schedule);
  company.onChange(schedule);
  agents.on('task-started', e => toast(`▶ ${who(e.agentId)} بدأ: ${e.task.description}`));
  agents.on('task-completed', e => { toast(`✔ ${who(e.agentId)} أنجز: ${e.task.description}`); getWorld()?.reportDone(e.agentId); });
  agents.on('task-failed', e => toast(`✖ ${who(e.task.agentId)} تعذر عليه: ${e.task.description}`));
  agents.on('storage-warning', () => toast('تعذر حفظ البيانات على الجهاز'));
  render();
  return { show, hide, lift, toast };
}
