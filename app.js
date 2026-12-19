const icons = {
  wallet: '<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 9h18M16 14h5v3h-5z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  receipt: '<path d="M5 3l2 2 2-2 3 2 3-2 2 2 2-2v18l-2-2-2 2-3-2-3 2-2-2-2 2zM9 9h6M9 13h6"/>',
  device: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 18h4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4M17 3v4M3 10h18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chart: '<path d="M4 20h16M7 16v-5M12 16V5M17 16V8"/>',
  day: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  week: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4M17 3v4M3 10h18M8 15h2M14 15h2"/>',
  month: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4M17 3v4M3 10h18M8 14h1M12 14h1M16 14h1M8 17h1M12 17h1"/>',
  arrow: '<path d="M5 12h14M14 7l5 5-5 5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8" cy="9" r="1.5"/><path d="M4 17l5-5 4 4 3-4 5 5"/>'
};
function icon(name) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (icons[name] || '') + '</svg>';
}
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
const $ = id => document.getElementById(id);
class ExpenseRepository {
  async open() {
    this.db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('cuenta-clara', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('expenses', {keyPath:'id'});
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async run(mode, action) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction('expenses', mode);
      const req = action(tx.objectStore('expenses'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error || req.error);
      tx.onabort = () => reject(tx.error || new Error('Operación cancelada'));
    });
  }
  all() { return this.run('readonly', s => s.getAll()); }
  save(row) { return this.run('readwrite', s => s.put(row)); }
  remove(id) { return this.run('readwrite', s => s.delete(id)); }
}
class PlannerApp {
  constructor(repository) {
    this.repository = repository;
    this.rows = [];
    this.view = 'overview';
    this.urls = [];
    this.previewUrl = null;
    this.detailUrl = null;
    this.bind();
  }
  bind() {
    document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => this.navigate(b.dataset.view));
    $('see-all').onclick = () => this.navigate('receipts');
    $('add').onclick = () => this.openEditor();
    $('close-editor').onclick = () => $('editor').close();
    $('editor').addEventListener('close', () => this.clearPreview());
    $('photo').onchange = () => this.showPreview($('photo').files[0]);
    $('expense-form').onsubmit = e => { e.preventDefault(); this.save(); };
    $('close-detail').onclick = () => $('detail').close();
    $('detail').addEventListener('close', () => { if (this.detailUrl) URL.revokeObjectURL(this.detailUrl); this.detailUrl = null; });
    $('month-filter').onchange = () => this.renderList();
    $('clear-filter').onclick = () => { $('month-filter').value = ''; this.renderList(); };
    $('edit').onclick = () => { const row = this.selected; $('detail').close(); this.openEditor(row); };
    $('delete').onclick = () => { $('confirm-delete').hidden = false; };
    $('cancel-delete').onclick = () => { $('confirm-delete').hidden = true; };
    $('confirm').onclick = () => this.remove();
  }
  async init() {
    try {
      await this.repository.open();
      await this.refresh();
    } catch (err) {
      this.notify('No se pudo abrir el almacenamiento local.');
      $('add').disabled = true;
      $('receipt-list').textContent = 'El navegador no permite acceder al almacenamiento local.';
    }
  }
  async refresh() {
    this.rows = (await this.repository.all()).sort((a,b) => b.date.localeCompare(a.date) || b.updated - a.updated);
    this.render();
  }
  navigate(view) {
    this.view = view;
    document.querySelectorAll('[data-view]').forEach(b => {
      const active = b.dataset.view === view;
      b.classList.toggle('active', active);
      if (active) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current');
    });
    const overview = view === 'overview';
    $('overview').hidden = !overview;
    $('filters').hidden = overview;
    $('see-all').hidden = !overview;
    $('crumb').textContent = overview ? 'Resumen' : 'Facturas';
    $('page-title').textContent = overview ? 'Resumen de gastos' : 'Mis facturas';
    $('page-subtitle').textContent = overview ? 'Consulta tus gastos y organiza tus facturas.' : 'Consulta y administra las facturas guardadas.';
    $('list-title').textContent = overview ? 'Facturas recientes' : 'Archivo de facturas';
    $('list-subtitle').textContent = overview ? 'Tus últimos gastos registrados.' : 'Selecciona una factura para ver su detalle.';
    this.renderList();
    window.scrollTo(0,0);
  }
  render() {
    const now = new Date(), today = dateKey(now);
    $('today').textContent = now.toLocaleDateString('es-CO', {weekday:'long', day:'numeric', month:'long'});
    const days = weekDays(now);
    const totals = [
      ['Hoy', sum(this.rows.filter(r => r.date === today)), 'Gasto diario', 'day'],
      ['Esta semana', sum(this.rows.filter(r => days.includes(r.date))), 'De lunes a domingo', 'week'],
      ['Este mes', sum(this.rows.filter(r => r.date.slice(0,7) === today.slice(0,7))), 'Mes actual', 'month']
    ];
    $('summaries').innerHTML = totals.map(([label, value, caption, symbol]) =>
      '<article class="summary"><div class="summary-top"><span>' + label + '</span><span class="summary-icon">' + icon(symbol) + '</span></div><div class="summary-value">' + money(value) + '</div><div class="summary-caption">' + caption + '</div></article>'
    ).join('');
    $('week-label').textContent = dateLabel(days[0]) + ' – ' + dateLabel(days[6]);
    const values = days.map(d => sum(this.rows.filter(r => r.date === d)));
    const max = Math.max(...values, 1);
    const names = ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
    $('chart').innerHTML = days.map((d,i) =>
      '<div class="chart-column ' + (d === today ? 'current' : '') + '" title="' + dateLabel(d) + ': ' + money(values[i]) + '"><div class="bar-track"><div class="bar" style="height:' + (values[i] ? Math.max(3, values[i] / max * 100) : 0) + '%"></div></div><span class="chart-day">' + names[i] + '</span><span class="sr-only">' + money(values[i]) + '</span></div>'
    ).join('');
    this.renderList();
  }
  renderList() {
    this.urls.forEach(u => URL.revokeObjectURL(u)); this.urls = [];
    const month = $('month-filter').value;
    const filtered = this.rows.filter(r => this.view === 'overview' || !month || r.date.startsWith(month));
    const rows = this.view === 'overview' ? filtered.slice(0,5) : filtered;
    const list = $('receipt-list'); list.replaceChildren();
    if (!rows.length) {
      list.innerHTML = '<div class="empty"><span class="empty-icon">' + icon('receipt') + '</span><div><strong>No hay facturas para mostrar</strong><p>Registra un gasto para comenzar a llevar tu cuenta.</p></div></div>';
      return;
    }
    rows.forEach(row => {
      const button = document.createElement('button'); button.className = 'receipt-row';
      let thumb;
      if (row.photo) {
        thumb = document.createElement('img'); thumb.src = URL.createObjectURL(row.photo);
        this.urls.push(thumb.src); thumb.alt = '';
      } else {
        thumb = document.createElement('span'); thumb.innerHTML = icon('receipt');
      }
      thumb.className = 'thumb';
      const info = document.createElement('span'); info.className = 'receipt-info';
      const title = document.createElement('strong'); title.textContent = row.description;
      const date = document.createElement('small'); date.textContent = dateLabel(row.date);
      info.append(title,date);
      const value = document.createElement('span'); value.className = 'receipt-value'; value.textContent = money(row.cents);
      button.append(thumb,info,value); button.onclick = () => this.openDetail(row);
      list.append(button);
    });
  }
  clearPreview() {
    if (this.previewUrl) URL.revokeObjectURL(this.previewUrl);
    this.previewUrl = null; $('preview').removeAttribute('src'); $('preview').hidden = true;
  }
  showPreview(file) {
    this.clearPreview();
    if (file) {
      this.previewUrl = URL.createObjectURL(file);
      $('preview').src = this.previewUrl; $('preview').hidden = false;
    }
  }
  openEditor(row = null) {
    this.editing = row;
    $('expense-form').reset(); this.clearPreview();
    $('editor-title').textContent = row ? 'Editar gasto' : 'Registrar gasto';
    $('description').value = row ? row.description : '';
    $('amount').value = row ? row.cents / 100 : '';
    $('date').value = row ? row.date : dateKey(new Date());
    $('form-error').textContent = '';
    if (row?.photo) this.showPreview(row.photo);
    $('editor').showModal();
  }
  async preparePhoto(file) {
    if (!file.type.startsWith('image/')) throw new Error('Selecciona un archivo de imagen.');
    if (file.size > 25 * 1024 * 1024) throw new Error('La foto supera los 25 MB.');
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height); bitmap.close();
    return new Promise((resolve,reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('No se pudo procesar la foto.')), 'image/jpeg', 0.85));
  }
  async save() {
    const description = $('description').value.trim();
    const cents = Math.round(Number($('amount').value) * 100);
    const date = $('date').value;
    if (!description || !Number.isSafeInteger(cents) || cents <= 0 || !date) {
      $('form-error').textContent = 'Revisa la descripción, el valor y la fecha.'; return;
    }
    const saveButton = document.querySelector('.save'); saveButton.disabled = true;
    try {
      const file = $('photo').files[0];
      const photo = file ? await this.preparePhoto(file) : this.editing?.photo || null;
      const row = new Expense(description, cents, date, photo, this.editing?.id);
      await this.repository.save(row);
      $('editor').close(); await this.refresh(); this.notify('Gasto guardado.');
    } catch (err) {
      $('form-error').textContent = err.message || 'No se pudo guardar el gasto.';
    } finally { saveButton.disabled = false; }
  }
  openDetail(row) {
    this.selected = row;
    $('confirm-delete').hidden = true;
    const content = $('detail-content'); content.replaceChildren();
    const title = document.createElement('h2'); title.textContent = row.description;
    const value = document.createElement('p'); value.textContent = money(row.cents) + ' · ' + dateLabel(row.date);
    content.append(title,value);
    if (row.photo) {
      const img = document.createElement('img'); this.detailUrl = URL.createObjectURL(row.photo);
      img.src = this.detailUrl; img.alt = 'Foto de la factura'; content.append(img);
    }
    $('detail').showModal();
  }
  async remove() {
    try {
      await this.repository.remove(this.selected.id); $('detail').close();
      await this.refresh(); this.notify('Factura eliminada.');
    } catch { this.notify('No se pudo eliminar la factura.'); }
  }
  notify(message) {
    $('toast').textContent = message; $('toast').classList.add('show');
    clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3200);
  }
}
new PlannerApp(new ExpenseRepository()).init();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
