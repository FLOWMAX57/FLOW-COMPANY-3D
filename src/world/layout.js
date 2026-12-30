// مخطط المبنى: أبعاد وغرف. x من -20 إلى 20، z من -12 إلى 12، الممر في المنتصف.
export const FH = 4.4, HALF_W = 20, HALF_D = 12, CORR = 2.2, DOOR = 2.4, LIFT_X = -17.6;
// side: -1 شمال، +1 جنوب
export const FLOORS = [
  { name: 'الاستقبال', rooms: [
    { id: 'reception', label: 'الاستقبال', x0: -14, x1: 6, side: -1, type: 'lobby' },
    { id: 'lounge', label: 'استراحة الموظفين', x0: -14, x1: 6, side: 1, type: 'lounge' },
    { id: 'cafe', label: 'الكافتيريا', x0: 6, x1: 20, side: 1, type: 'cafe' } ] },
  { name: 'قسم التقنية', rooms: [
    { id: 'o-tech', label: 'مكتب CTO', x0: -14, x1: -4, side: -1, type: 'office', owner: 'tech' },
    { id: 'devs', label: 'قسم التقنية', x0: -4, x1: 20, side: -1, type: 'open' },
    { id: 'servers', label: 'غرفة الخوادم', x0: -4, x1: 10, side: 1, type: 'servers' } ] },
  { name: 'التسويق والمالية', rooms: [
    { id: 'o-mkt', label: 'مكتب CMO', x0: -14, x1: -4, side: -1, type: 'office', owner: 'marketing' },
    { id: 'mkt', label: 'قسم التسويق', x0: -4, x1: 20, side: -1, type: 'open' },
    { id: 'o-fin', label: 'مكتب CFO', x0: -14, x1: -4, side: 1, type: 'office', owner: 'finance' },
    { id: 'fin', label: 'القسم المالي', x0: -4, x1: 20, side: 1, type: 'open' } ] },
  { name: 'الإدارة التنفيذية', rooms: [
    { id: 'o-ceo', label: 'مكتب CEO', x0: -14, x1: -3, side: -1, type: 'office', owner: 'ceo' },
    { id: 'boss', label: 'مكتبك (المدير)', x0: -3, x1: 12, side: -1, type: 'boss' },
    { id: 'meet', label: 'قاعة الاجتماعات', x0: -8, x1: 10, side: 1, type: 'meeting' } ] }
];
export const room = id => {
  for (let f = 0; f < FLOORS.length; f++) { const r = FLOORS[f].rooms.find(r => r.id === id); if (r) return { ...r, floor: f }; }
};
export const doorX = r => (r.x0 + r.x1) / 2;
const at = (roomId, x, z, face = 0) => ({ roomId, floor: room(roomId).floor, x, z, face });
export const desk = id => {
  const r = room({ ceo: 'o-ceo', tech: 'o-tech', marketing: 'o-mkt', finance: 'o-fin' }[id]);
  // face: اتجاه الموظف وهو جالس (ينظر نحو الباب).
  return at(r.id, doorX(r), r.side * 9.2, r.side < 0 ? 0 : Math.PI);
};
export const seat = i => at('meet', [-2, 4, -2, 4][i], [5.3, 5.3, 8.7, 8.7][i], i < 2 ? 0 : Math.PI);
export const visitSpot = i => at('boss', 2 + i * 1.6, -5.2, Math.PI);
