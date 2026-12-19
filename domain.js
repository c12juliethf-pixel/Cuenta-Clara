const dateKey = d => {
  const pad = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
};
const parseDate = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y,m-1,d); };
const dateLabel = s => parseDate(s).toLocaleDateString('es-CO', {day:'numeric', month:'short', year:'numeric'});
const money = cents => new Intl.NumberFormat('es-CO', {style:'currency', currency:'COP', minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: cents % 100 ? 2 : 0}).format(cents / 100);
const sum = rows => rows.reduce((n, r) => n + r.cents, 0);
function weekDays(now) {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
  return Array.from({length:7}, (_, i) => {
    const d = new Date(monday); d.setDate(d.getDate() + i); return dateKey(d);
  });
}
class Expense {
  constructor(description, cents, date, photo, id = crypto.randomUUID()) {
    Object.assign(this, {id, description, cents, date, photo, updated: Date.now()});
  }
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {dateKey, parseDate, dateLabel, money, sum, weekDays, Expense};
}
