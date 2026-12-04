# Vyapari

**A unified ERP platform for retail and wholesale businesses.**

Vyapari brings billing, inventory, invoicing, finance, customers, staff, payroll, analytics and messaging into one web app. Its guiding idea is *one business, one system*: everything runs on one shared data model, so a single sale at the counter updates stock, the invoice, the ledger, the customer's history, the dashboards and the notifications at once.

It is built around the workflow of an Indian shop: GST invoices with GSTIN and HSN codes, Cash / UPI / Card / Credit payments, amounts in rupees with Indian digit grouping, multiple outlets, and separate roles for owners, managers, cashiers and accountants.

> Vyapari is a front-end prototype built for the UCS503P Software Engineering course at Thapar Institute of Engineering and Technology. There is no server or database: a mock service layer simulates the backend, and messaging is simulated.

---

## Features

| Area | What it does |
|---|---|
| **Overview** | Today's revenue, orders, gross profit, low-stock items and outstanding payments, with a sales trend, inventory health, an action centre and recent activity. |
| **Sales / POS** | Search, category filters and barcode scanning; cart with customer selection; a payment step for Cash (with change due), UPI (QR code and reference), Card and Credit. Prices are GST-inclusive. One sale creates the order, invoice, stock movement, payment and ledger entry. |
| **Inventory** | Stock per product and outlet, with Out of Stock / Critical / Low / Healthy / Overstock status, confirmed stock adjustments, transfers between outlets, movement history and per-product demand forecasts. |
| **Orders** | Manual and POS orders through Pending → Confirmed → Processing → Ready → Completed, with cancellation, returns and a status timeline. |
| **Invoices** | GST invoices with a CGST/SGST breakdown, filters, print, preview and PDF download, and full or partial settlement. |
| **Customers & Churn Insights** | Customer profiles, spend, outstanding balance, follow-ups and message opt-in, plus an explainable RFM-based churn-risk score per customer and product. |
| **Finance** | Revenue, expenses, profit, payables and cash position, with charts, a ledger with running balance, expense and income entry, and CSV export. |
| **Employees & Payroll** | Employee records, attendance (check-in/out and bulk marking), leave, salary structures, and payroll runs from Draft → Calculated → Approved → Paid that post salaries to Finance; printable payslips. |
| **Analytics & Forecasting** | Sales, product, customer and financial analytics; demand forecasts with reorder suggestions; cash-flow projections; forecast-vs-actual tracking. |
| **Reports** | Sales, Inventory, Profit & Loss, Customer, Outstanding Payments, Attendance, Payroll and Tax/GST reports, with CSV export and print. |
| **AI Assistant** | Answers fixed business questions (today's sales, low stock, unpaid invoices, at-risk customers, and so on) from live data. No external AI service is used. |
| **Notifications** | Notification centre and bell menu, automation rules (low stock, order ready, customer retention) and a log of simulated WhatsApp/SMS messages that respects customer opt-in. |
| **Settings** | Business profile, outlets, users and roles, GST defaults, invoice prefix and due days, notification and barcode settings, and demo data. |

The app works on desktop, tablet and phone, with a slide-in menu and a bottom cart sheet on small screens.

---

## Roles

| Role | Can use |
|---|---|
| **Owner** | Everything, including payroll approval, settings and the evaluation panel. |
| **Manager** | Sales, inventory, orders, invoices, customers, insights, finance, analytics, forecasting, the assistant, notifications, employees, reports and settings. No payroll. |
| **Cashier** | Overview, POS, orders, inventory, invoices and customers. Cost prices and stock value are hidden. |
| **Accountant** | Invoices, finance, payroll, employees and reports. No POS. |

Opening a page outside your role, even by typing its URL, shows a "Not authorized" page.

---

## Getting started

You need [Node.js](https://nodejs.org/) 20 or later.

```bash
cd code/vyapari
npm install
npm run dev
```

Then open the address Vite prints (usually http://localhost:5173).

On the login screen, click **Continue with demo account** to sign in as the Owner. To try other roles, sign in with one of these emails (any password works):

| Email | Role |
|---|---|
| `admin@vyapari.com` | Owner |
| `bob@test.com` | Manager |
| `charlie@test.com` | Cashier |
| `eve@test.com` | Accountant |

### Demo data

On first launch the app generates a sample business, **Vyapari Superstore**, with 3 outlets, 60 products, 50 customers, 32 employees and around 280 orders, plus their invoices, payments, expenses, attendance and payroll.

Data is saved in your browser's local storage, so it survives a page reload. To start again from fresh demo data, clear the site's storage in your browser (or remove the `vyapari_store` key) and reload.

### Scripts

Run these inside `code/vyapari`:

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Type-check and build for production into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run oxlint |

---

## Tech stack

- **React 19**, **TypeScript** and **Vite**
- **React Router v7** for routing
- A custom central store (`useStore`) saved to local storage, a mock async service layer, and an internal event bus
- **Recharts** for charts and **Lucide** for icons
- A custom design system with shared tokens and UI components
- **oxlint** and **Prettier** for code quality

---

## Project structure

```
SE-Project/
├── code/vyapari/              # the application
│   ├── src/
│   │   ├── app-shell/         # login, onboarding, layout, sidebar, top bar, permissions
│   │   ├── components/ui/     # shared UI components (Button, Input, Card, Table, Modal…)
│   │   ├── modules/           # one folder per feature (pos, inventory, finance, payroll…)
│   │   ├── pages/             # notifications, message logs, automation rules, evaluation
│   │   ├── services/          # store, mock API, business logic, selectors, event bus
│   │   ├── seed/              # demo data generator
│   │   ├── styles/            # shared component styles
│   │   ├── types/             # shared data types
│   │   └── utils/             # formatting, GST, barcodes, invoice PDFs
│   ├── ARCHITECTURE.md        # module boundaries and change-isolation rules
│   └── README-data-model.md   # data model notes
├── Project-Proposal/          # project proposal (PDF and LaTeX)
├── project-report-prototype-stage/
└── project-report-final/
```

Each module keeps its own components and styles and exposes them through its `index.ts`. Business rules that affect more than one module (recording a sale, churn scoring, forecasting, payroll) live only in `src/services/`. See [ARCHITECTURE.md](code/vyapari/ARCHITECTURE.md) for details.

---

## Limitations

- There is no backend: all data lives in the browser, and each browser has its own copy.
- WhatsApp/SMS delivery and payment gateways are simulated.
- Camera scanning needs camera permission; a **Simulate scan** option is available without one.
- Forecasts, churn scores and assistant answers use simple, explainable rules and are shown as suggestions.

---

## Team

Group 3C16, BE Third Year (COE), Computer Science and Engineering Department, Thapar Institute of Engineering and Technology, Patiala.

| Roll number | Name |
|---|---|
| 1024030169 | Nandini Garg |
| 1024030166 | Vanshika |
| 1024030163 | Vanshika |

Faculty advisor: Miss Paramveer Kaur

---

## License

Released under the [MIT License](LICENSE).
