// مزود النموذج: يُمرَّر إلى AgentSystem.setModelProvider. لا يعتمد على Three.js.
// المحلي = قواعد محددة (ليس ذكاءً اصطناعياً حقيقياً). البعيد = Backend خاص بك.
import { PERSONAS } from './personas.js';

const PLAYBOOK = {
  ceo: ['أحدد الأولوية وأربطها بهدف الشركة', 'أوزع المسؤوليات على الأقسام', 'أتابع التنفيذ وأرفع لك الخلاصة'],
  tech: ['أراجع المتطلبات والمخاطر التقنية', 'أقسم التنفيذ إلى مراحل صغيرة قابلة للاختبار', 'أختبر ثم أسلّم النسخة الأولى'],
  marketing: ['أحدد الجمهور المستهدف والرسالة', 'أجهز المحتوى وقنوات النشر', 'أقيس التفاعل والعائد أسبوعياً'],
  finance: ['أحسب التكلفة مقابل الرصيد المتاح', 'أقارن بالمصروف اليومي الثابت', 'أوصي بحد أقصى للصرف']
};

export function createLocalBrain(getFinance, { minMs = 5000, maxMs = 9000 } = {}) {
  return async context => {
    const { agent, task, company, recentMemory } = context;
    // مدة عمل محاكاة: المهمة تبقى بحالة working فعلياً داخل AgentSystem خلالها.
    const ms = task.priority === 'high' ? minMs : maxMs;
    await new Promise(r => setTimeout(r, ms));
    const f = getFinance();
    const lines = [`تقرير ${PERSONAS[agent.id].name} — ${task.description}`];
    PLAYBOOK[agent.id].forEach((s, i) => lines.push(`${i + 1}) ${s}.`));
    if (agent.id === 'finance') {
      const days = Math.floor(company.balance / f.dailyCost);
      lines.push(`الرصيد ${company.balance}$، المصروف اليومي ${f.dailyCost}$، الدخل اليومي ${f.dailyIncome}$. التغطية ${days} يوماً.`);
    }
    const past = recentMemory.filter(m => m.type === 'task-result').length;
    const colleague = [...recentMemory].reverse().find(m => m.type === 'colleague');
    lines.push(`راجعت ذاكرتي: ${past} نتيجة سابقة.`);
    if (colleague) lines.push(`آخر ما وصلني من الزملاء: ${colleague.text.slice(0, 140)}`);
    lines.push('(محرك محلي بقواعد ثابتة، دون نموذج لغوي.)');
    return lines.join('\n');
  };
}

// العقد: POST {context} -> {result: "نص"}. المفاتيح تبقى في الخادم فقط.
export function createRemoteBrain(url) {
  return async context => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 45000);
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ context }), signal: ctrl.signal });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (typeof data.result !== 'string' || !data.result.trim()) throw new Error('رد غير صالح من الخادم');
      return data.result.slice(0, 4000);
    } finally { clearTimeout(timer); }
  };
}
