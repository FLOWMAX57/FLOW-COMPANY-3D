import { AgentSystem } from '../ai/agent-core.js';
import { Company } from './game/company.js';
import { createLocalBrain } from './game/brain.js';
import { createUI, $ } from './ui/ui.js';

const step = (p, text) => { $('#bar').style.width = p + '%'; $('#loadtext').textContent = text; };

async function boot() {
  step(20, 'تشغيل نظام الموظفين…');
  const agents = new AgentSystem({ intervalMs: 3000 });
  const company = new Company(agents);
  const localBrain = createLocalBrain(() => company.finance());
  agents.setModelProvider(localBrain);
  let world = null;
  const ui = createUI({ agents, company, localBrain, getWorld: () => world });

  step(55, 'بناء المقر ثلاثي الأبعاد…');
  try {
    const { createWorld } = await import('./world/world.js');
    world = createWorld({
      canvas: $('#scene'), joy: $('#joy'), knob: $('#knob'), company,
      onPrompt: label => { $('#act').hidden = !label; $('#act').textContent = label || ''; },
      onFloor: (f, name) => $('#floor').textContent = `ط${f} · ${name}`,
      onInteract: it => {
        if (it.type === 'lift') ui.lift();
        else if (it.type === 'meeting') ui.show('meet');
        else if (it.type === 'boss') ui.show('team');
        else ui.show('team', it.agent);
      }
    });
    $('#act').onclick = () => world.act();
    $('#view').onclick = () => { const o = world.toggleOverview(); $('#view').textContent = o ? 'ادخل المبنى' : 'المبنى من الخارج'; };
    window.FLOW = { agents, company, world, ui };
  } catch (error) {
    console.error(error);
    $('#view').hidden = $('#joy').hidden = true;
    ui.toast('تعذر تشغيل العرض ثلاثي الأبعاد (WebGL). لوحة الإدارة تعمل.');
    ui.show('team');
  }
  agents.start();
  step(100, 'جاهز');
  $('#loading').hidden = true;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(e => console.warn(e));
}

boot().catch(error => {
  console.error(error);
  $('#loadtext').textContent = 'فشل التحميل: ' + error.message;
  $('#retry').hidden = false;
});
