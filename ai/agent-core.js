/**
 * FLOW COMPANY 3D — AI Agent Foundation
 * Lightweight browser module; independent from the Three.js scene.
 */
const DEFAULT_AGENTS = [
  { id: "ceo", name: "المدير التنفيذي", role: "CEO", goal: "تنسيق عمل الشركة", skills: ["planning", "management"] },
  { id: "tech", name: "مدير التقنية", role: "CTO", goal: "تطوير الأنظمة", skills: ["technology", "debugging"] },
  { id: "marketing", name: "مدير التسويق", role: "CMO", goal: "جذب العملاء والتسويق", skills: ["marketing", "content"] },
  { id: "finance", name: "المدير المالي", role: "CFO", goal: "متابعة الميزانية", skills: ["finance", "analysis"] }
];
const timestamp = () => new Date().toISOString();
const makeId = () => "task_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);

export class AgentSystem {
  constructor(options = {}) {
    this.storageKey = options.storageKey || "flow_company_agents_v1";
    this.intervalMs = Math.max(3000, Number(options.intervalMs) || 12000);
    this.model = typeof options.model === "function" ? options.model : null;
    this.listeners = new Map();
    this.timer = null;
    this.running = false;
    this.state = this.load();
  }
  initialState() {
    return {
      version: 1,
      company: { name: "FLOW COMPANY", balance: 10000, day: 1 },
      agents: DEFAULT_AGENTS.map(a => ({ ...a, status: "idle", memory: [], currentTaskId: null, stats: { completed: 0, failed: 0 } })),
      tasks: []
    };
  }
  load() {
    if (typeof localStorage === "undefined") return this.initialState();
    try {
      const data = JSON.parse(localStorage.getItem(this.storageKey) || "null");
      if (data && data.version === 1 && Array.isArray(data.agents) && Array.isArray(data.tasks)) return data;
    } catch {}
    return this.initialState();
  }
  save() {
    if (typeof localStorage === "undefined") return;
    try { localStorage.setItem(this.storageKey, JSON.stringify(this.state)); }
    catch (error) { this.emit("storage-warning", { message: String(error) }); }
  }
  on(name, callback) {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name).add(callback);
    return () => this.listeners.get(name)?.delete(callback);
  }
  emit(type, data = {}) {
    const event = { type, at: timestamp(), ...data };
    for (const fn of this.listeners.get(type) || []) { try { fn(event); } catch (e) { console.error(e); } }
    for (const fn of this.listeners.get("*") || []) { try { fn(event); } catch (e) { console.error(e); } }
  }
  getState() { return JSON.parse(JSON.stringify(this.state)); }
  getAgent(agentId) { return this.state.agents.find(a => a.id === agentId) || null; }
  getTasks(filter = {}) {
    return this.state.tasks.filter(t => (!filter.agentId || t.agentId === filter.agentId) && (!filter.status || t.status === filter.status));
  }
  addMemory(agentId, text, type = "note") {
    const agent = this.getAgent(agentId);
    if (!agent || !String(text).trim()) return false;
    agent.memory.push({ id: makeId(), type, text: String(text).slice(0, 1200), at: timestamp() });
    if (agent.memory.length > 60) agent.memory.splice(0, agent.memory.length - 60);
    this.save();
    this.emit("memory-updated", { agentId, count: agent.memory.length });
    return true;
  }
  assignTask(agentId, description, options = {}) {
    if (!this.getAgent(agentId)) throw new Error("Unknown agent: " + agentId);
    const task = {
      id: makeId(), agentId, description: String(description).trim().slice(0, 500),
      priority: ["low", "normal", "high"].includes(options.priority) ? options.priority : "normal",
      status: "queued", createdAt: timestamp(), updatedAt: timestamp(), result: null, error: null
    };
    if (!task.description) throw new Error("Task description is required");
    this.state.tasks.push(task);
    this.save();
    this.emit("task-created", { task });
    return task.id;
  }
  start() {
    if (this.running) return;
    this.running = true;
    this.emit("system-started");
    this.tick();
    this.timer = setInterval(() => this.tick(), this.intervalMs);
  }
  stop() {
    this.running = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.emit("system-stopped");
  }
  async tick() {
    if (!this.running) return;
    const rank = { high: 0, normal: 1, low: 2 };
    const task = this.state.tasks.filter(t => t.status === "queued")
      .sort((a, b) => rank[a.priority] - rank[b.priority])
      .find(t => this.getAgent(t.agentId)?.status !== "working");
    if (task) await this.execute(task);
  }
  async execute(task) {
    const agent = this.getAgent(task.agentId);
    if (!agent || task.status !== "queued") return;
    task.status = "working";
    task.updatedAt = timestamp();
    agent.status = "working";
    agent.currentTaskId = task.id;
    this.save();
    this.emit("task-started", { task, agentId: agent.id });
    try {
      const context = {
        agent: { id: agent.id, name: agent.name, role: agent.role, goal: agent.goal, skills: agent.skills },
        recentMemory: agent.memory.slice(-12),
        task: { id: task.id, description: task.description, priority: task.priority },
        company: { ...this.state.company }
      };
      const result = this.model ? await this.model(context) : this.localDecision(context);
      task.status = "completed";
      task.result = typeof result === "string" ? result : JSON.stringify(result);
      task.updatedAt = timestamp();
      agent.stats.completed++;
      this.addMemory(agent.id, "المهمة: " + task.description + " | النتيجة: " + task.result, "task-result");
      this.emit("task-completed", { task, agentId: agent.id });
    } catch (error) {
      task.status = "failed";
      task.error = String(error?.message || error);
      task.updatedAt = timestamp();
      agent.stats.failed++;
      this.emit("task-failed", { task, error: task.error });
    } finally {
      agent.status = "idle";
      agent.currentTaskId = null;
      this.save();
    }
  }
  localDecision(context) {
    return context.agent.name + " استلم المهمة: " + context.task.description +
      ". الخطوة المقترحة: تقسيم العمل إلى خطوات صغيرة، جمع المعلومات، ثم رفع تقرير للمدير التنفيذي." +
      " هذه نتيجة محلية تجريبية؛ اربط مزود نموذج لغوي للحصول على تحليل متقدم.";
  }
  setModelProvider(provider) {
    if (provider !== null && typeof provider !== "function") throw new TypeError("Provider must be a function or null");
    this.model = provider;
    this.emit("model-provider-changed", { connected: Boolean(provider) });
  }
  updateCompany(patch = {}) {
    if (Number.isFinite(patch.balance)) this.state.company.balance = patch.balance;
    if (Number.isFinite(patch.day)) this.state.company.day = patch.day;
    this.save();
    this.emit("company-updated", { company: { ...this.state.company } });
  }
  reset() {
    this.stop();
    this.state = this.initialState();
    this.save();
    this.emit("system-reset");
  }
}
export const FLOW_AGENT_IDS = Object.freeze(["ceo", "tech", "marketing", "finance"]);
