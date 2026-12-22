const express = require('express');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 1. Business summary KPIs
app.get('/api/summary', (req, res) => {
  const totals = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN type = 'sale' THEN amount ELSE 0 END), 0) AS total_revenue,
      COALESCE(SUM(CASE WHEN type IN ('expense', 'restock') THEN amount ELSE 0 END), 0) AS total_expenses
    FROM transactions
  `).get();

  const inventory = db.prepare(`
    SELECT
      COUNT(*) AS total_products,
      COALESCE(SUM(CASE WHEN stock_qty <= reorder_level THEN 1 ELSE 0 END), 0) AS low_stock_count
    FROM products
  `).get();

  res.json({
    total_revenue: totals.total_revenue,
    total_expenses: totals.total_expenses,
    net_profit: totals.total_revenue - totals.total_expenses,
    total_products: inventory.total_products,
    low_stock_count: inventory.low_stock_count
  });
});

// 2. List all products
app.get('/api/products', (req, res) => {
  const products = db.prepare(`
    SELECT *, (stock_qty <= reorder_level) AS is_low_stock
    FROM products
    ORDER BY is_low_stock DESC, created_at DESC
  `).all();
  res.json(products);
});

// 3. Add a product
app.post('/api/products', (req, res) => {
  const { name, category, cost_price, selling_price, stock_qty, reorder_level } = req.body;
  if (!name || !category || cost_price == null || selling_price == null) {
    return res.status(400).json({ error: 'Name, category, cost price, and selling price are required.' });
  }

  const info = db.prepare(`
    INSERT INTO products (name, category, cost_price, selling_price, stock_qty, reorder_level)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    name.trim(),
    category.trim(),
    Number(cost_price),
    Number(selling_price),
    Number(stock_qty) || 0,
    Number(reorder_level) || 5
  );

  const created = db.prepare('SELECT * FROM products WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(created);
});

// 4. Delete a product
app.delete('/api/products/:id', (req, res) => {
  const info = db.prepare('DELETE FROM products WHERE id = ?').run(Number(req.params.id));
  if (info.changes === 0) return res.status(404).json({ error: 'Product not found.' });
  res.json({ deleted: true });
});

// 5. List recent transactions
app.get('/api/transactions', (req, res) => {
  const rows = db.prepare(`
    SELECT t.*, p.name AS product_name
    FROM transactions t
    LEFT JOIN products p ON t.product_id = p.id
    ORDER BY t.created_at DESC, t.id DESC
    LIMIT 100
  `).all();
  res.json(rows);
});

// 6. Record a sale, restock, or general expense atomically
app.post('/api/transactions', (req, res) => {
  const { type, product_id, quantity, amount, description } = req.body;
  if (!['sale', 'expense', 'restock'].includes(type)) {
    return res.status(400).json({ error: 'Type must be sale, expense, or restock.' });
  }

  const recordTx = db.transaction(() => {
    const qty = Math.max(Number(quantity) || 1, 1);

    if (type === 'expense') {
      const amt = Number(amount);
      if (!description || isNaN(amt) || amt <= 0) {
        throw new Error('Expense requires a description and a positive amount.');
      }
      const info = db.prepare(`
        INSERT INTO transactions (type, product_id, quantity, amount, description)
        VALUES ('expense', NULL, 1, ?, ?)
      `).run(amt, description.trim());
      return info.lastInsertRowid;
    }

    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(product_id));
    if (!product) throw new Error('Please select a valid product.');

    if (type === 'sale') {
      if (product.stock_qty < qty) {
        throw new Error(`Not enough stock for ${product.name} (available: ${product.stock_qty}).`);
      }
      db.prepare('UPDATE products SET stock_qty = stock_qty - ? WHERE id = ?').run(qty, product.id);
      const total = amount ? Number(amount) : product.selling_price * qty;
      const desc = description?.trim() || `Sold ${qty} × ${product.name}`;
      const info = db.prepare(`
        INSERT INTO transactions (type, product_id, quantity, amount, description)
        VALUES ('sale', ?, ?, ?, ?)
      `).run(product.id, qty, total, desc);
      return info.lastInsertRowid;
    }

    // type === 'restock'
    db.prepare('UPDATE products SET stock_qty = stock_qty + ? WHERE id = ?').run(qty, product.id);
    const total = amount ? Number(amount) : product.cost_price * qty;
    const desc = description?.trim() || `Restocked ${qty} × ${product.name}`;
    const info = db.prepare(`
      INSERT INTO transactions (type, product_id, quantity, amount, description)
      VALUES ('restock', ?, ?, ?, ?)
    `).run(product.id, qty, total, desc);
    return info.lastInsertRowid;
  });

  try {
    const id = recordTx();
    res.status(201).json({ id });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 7. Export transactions to CSV (opens in Excel)
app.get('/api/transactions/export', (req, res) => {
  const rows = db.prepare(`
    SELECT t.id, t.type, COALESCE(p.name, '-') AS product_name, t.quantity, t.amount, t.description, t.created_at
    FROM transactions t
    LEFT JOIN products p ON t.product_id = p.id
    ORDER BY t.created_at DESC
  `).all();

  const escapeCsv = (val) => `"${String(val).replace(/"/g, '""')}"`;
  const lines = ['ID,Type,Product,Quantity,Amount,Description,Date'];
  for (const r of rows) {
    lines.push([r.id, r.type, escapeCsv(r.product_name), r.quantity, r.amount, escapeCsv(r.description), escapeCsv(r.created_at)].join(','));
  }

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="business-transactions.csv"');
  res.send(lines.join('\n'));
});

app.listen(PORT, () => {
  console.log(`Inventory & Expense Tracker running at http://localhost:${PORT}`);
});