const fmt = (n) => '₦' + Number(n || 0).toLocaleString();
const escapeHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const txTypeEl = document.getElementById('tx-type');
const txProductFields = document.getElementById('tx-product-fields');

txTypeEl.addEventListener('change', () => {
  txProductFields.classList.toggle('hidden', txTypeEl.value === 'expense');
});

async function refreshAll() {
  const [sumRes, prodRes, txRes] = await Promise.all([
    fetch('/api/summary'),
    fetch('/api/products'),
    fetch('/api/transactions')
  ]);

  const summary = await sumRes.json();
  const products = await prodRes.json();
  const txs = await txRes.json();

  document.getElementById('kpi-rev').textContent = fmt(summary.total_revenue);
  document.getElementById('kpi-exp').textContent = fmt(summary.total_expenses);
  document.getElementById('kpi-profit').textContent = fmt(summary.net_profit);
  document.getElementById('kpi-low').textContent = summary.low_stock_count;

  const selectEl = document.getElementById('tx-product');
  selectEl.innerHTML = products.length
    ? products.map((p) => `<option value="${p.id}">${escapeHtml(p.name)} (Stock: ${p.stock_qty})</option>`).join('')
    : '<option value="">No products yet</option>';

  document.getElementById('products-body').innerHTML = products.length
    ? products.map((p) => `
      <tr>
        <td><strong>${escapeHtml(p.name)}</strong></td>
        <td>${escapeHtml(p.category)}</td>
        <td>${fmt(p.cost_price)}</td>
        <td>${fmt(p.selling_price)}</td>
        <td>${p.stock_qty}</td>
        <td><span class="badge ${p.is_low_stock ? 'low' : 'ok'}">${p.is_low_stock ? 'Low Stock' : 'In Stock'}</span></td>
        <td><button type="button" class="danger" onclick="deleteProduct(${p.id})">Delete</button></td>
      </tr>
    `).join('')
    : '<tr><td colspan="7" class="msg">No products added yet.</td></tr>';

  document.getElementById('tx-body').innerHTML = txs.length
    ? txs.map((t) => `
      <tr>
        <td><span class="badge ${escapeHtml(t.type)}">${escapeHtml(t.type)}</span></td>
        <td>${escapeHtml(t.product_name || '-')}</td>
        <td>${t.quantity}</td>
        <td>${fmt(t.amount)}</td>
        <td>${escapeHtml(t.description)}</td>
        <td>${escapeHtml(t.created_at)}</td>
      </tr>
    `).join('')
    : '<tr><td colspan="6" class="msg">No transactions recorded yet.</td></tr>';
}

document.getElementById('product-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    name: document.getElementById('p-name').value,
    category: document.getElementById('p-cat').value,
    cost_price: document.getElementById('p-cost').value,
    selling_price: document.getElementById('p-sell').value,
    stock_qty: document.getElementById('p-stock').value,
    reorder_level: document.getElementById('p-reorder').value
  };

  const res = await fetch('/api/products', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (res.ok) {
    e.target.reset();
    document.getElementById('p-stock').value = 10;
    document.getElementById('p-reorder').value = 5;
    document.getElementById('p-msg').textContent = 'Product added!';
    refreshAll();
  }
});

document.getElementById('tx-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msgEl = document.getElementById('tx-msg');
  const payload = {
    type: txTypeEl.value,
    product_id: document.getElementById('tx-product').value,
    quantity: document.getElementById('tx-qty').value,
    amount: document.getElementById('tx-amount').value || null,
    description: document.getElementById('tx-desc').value
  };

  const res = await fetch('/api/transactions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();

  if (res.ok) {
    e.target.reset();
    txTypeEl.dispatchEvent(new Event('change'));
    msgEl.textContent = 'Transaction recorded!';
    refreshAll();
  } else {
    msgEl.textContent = data.error || 'Failed to record transaction.';
  }
});

window.deleteProduct = async function (id) {
  if (!confirm('Delete this product?')) return;
  const res = await fetch(`/api/products/${id}`, { method: 'DELETE' });
  if (res.ok) refreshAll();
};

refreshAll();