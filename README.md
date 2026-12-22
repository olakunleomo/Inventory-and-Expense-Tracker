# Small Business Inventory & Expense Tracker

A full-stack business operations app built with **Node.js**, **Express**, and **SQLite** for tracking product stock, sales, restocks, general expenses, and profitability.

**Live Demo:** https://inventorytracker-d6ea.onrender.com

## Features
- **Live Business KPIs:** Tracks Total Revenue, Total Expenses, Net Profit, and Low-Stock Alerts in real time.
- **Atomic Stock Transactions:** Uses SQLite transactions (`db.transaction`) so recording a sale or restock updates product stock and logs the financial record atomically, preventing negative stock.
- **General Expense Logging:** Record operational costs (rent, transport, utilities) alongside inventory restocks.
- **Low-Stock Warnings & CSV Export:** Highlights products at or below their reorder threshold and exports transaction history to `.csv` for Excel.

## Tech Stack
- **Backend:** Node.js, Express, `better-sqlite3`
- **Frontend:** HTML, CSS, Vanilla JavaScript

## Run Locally
```bash
npm install
npm start
```
Open `http://localhost:3000` in your browser.