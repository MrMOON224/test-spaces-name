/**
 * Dashboard View Module
 * Handles date filtering, data loading from Supabase, and UI updates.
 */

let datePickers = {};
let warehousesData = [];

document.addEventListener('DOMContentLoaded', () => {
    initDateFilters();
    loadWarehouses();
    initDashboard();

    // Listen for postMessage from parent (admin-core.js) to reload dashboard data
    // This avoids cross-origin SecurityError when running on file:// protocol
    window.addEventListener('message', (event) => {
        if (event.data && event.data.type === 'LOAD_DASHBOARD') {
            initDashboard();
        }
    });
});

/**
 * Initialize Flatpickr Date Inputs
 */
function initDateFilters() {
    const config = {
        dateFormat: "d m y",
        disableMobile: "true",
        theme: "dark"
    };

    // Default to this month
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);

    datePickers.from = flatpickr("#date-from", {
        ...config,
        defaultDate: firstDay
    });

    datePickers.to = flatpickr("#date-to", {
        ...config,
        defaultDate: now
    });
}

/**
 * Load Warehouses for Filter
 */
async function loadWarehouses() {
    try {
        const { data, error } = await window.supabase
            .from('warehouses')
            .select('id, name')
            .order('name');

        if (error) throw error;

        warehousesData = data || [];

        const select = document.getElementById('warehouse-filter');
        if (select) {
            warehousesData.forEach(w => {
                const opt = document.createElement('option');
                opt.value = w.id;
                opt.textContent = w.name;
                select.appendChild(opt);
            });
        }
    } catch (e) {
        console.error('Error loading warehouses:', e);
    }
}

/**
 * Get selected warehouse ID
 */
function getSelectedWarehouse() {
    const select = document.getElementById('warehouse-filter');
    return select ? select.value : '';
}

/**
 * Main Initialization
 */
async function initDashboard() {
    console.log('Initializing Dashboard with Filters...');

    // Get dates from pickers
    const fromDate = datePickers.from ? datePickers.from.selectedDates[0] : null;
    const toDate = datePickers.to ? datePickers.to.selectedDates[0] : null;

    if (typeof window.showLoading === 'function') window.showLoading();

    try {
        await Promise.all([
            loadTopRowStats(fromDate, toDate),
            loadOutstandingBalances(),
            loadProfitLossSummary(fromDate, toDate)
        ]);
        updatePeriodLabels(fromDate, toDate);
    } catch (error) {
        console.error('Dashboard init error:', error);
    } finally {
        if (typeof window.hideLoading === 'function') window.hideLoading();
    }
}

/**
 * Apply Filter Button Handler
 */
window.applyDashboardFilter = function () {
    initDashboard();
};

/**
 * Update UI labels to show the active range
 */
function updatePeriodLabels(from, to) {
    if (!from || !to) return;
    const fmt = d => d.toLocaleString('en-GB', { day: '2-digit', month: 'short' });
    const label = `${fmt(from)} - ${fmt(to)}`;

    const elements = ['sale-period', 'pur-period', 'pl-period'];
    elements.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = label;
    });
}

/**
 * Load SALE, PURCHASE, TRANSACTIONS, and ITEM IN STOCK panels
 */
async function loadTopRowStats(start, end) {
    try {
        if (!start || !end) return;

        const warehouseId = getSelectedWarehouse();

        // Prepare date strings
        const config = window.parent?.AppConfig || window.AppConfig;
        const getLocalYMD = (d) => {
            if (config && typeof config.toLocalYMD === 'function') return config.toLocalYMD(d);
            const copy = new Date(d);
            return copy.getFullYear() + '-' + String(copy.getMonth() + 1).padStart(2, '0') + '-' + String(copy.getDate()).padStart(2, '0');
        };

        const startISO = new Date(new Date(start).setHours(0, 0, 0, 0)).toISOString();
        const endISO = new Date(new Date(end).setHours(23, 59, 59, 999)).toISOString();
        const startYMD = getLocalYMD(start);
        const endYMD = getLocalYMD(end);

        // Build query with optional warehouse filter
        let salesQuery = window.supabase.from('transactions')
            .select('total_amount, paid_amount, payment_method, id, status, warehouse_id, customer_id, customer_name, transaction_items(quantity)')
            .gte('created_at', startISO)
            .lte('created_at', endISO)
            .neq('status', 'cancelled');

        if (warehouseId) {
            salesQuery = salesQuery.eq('warehouse_id', warehouseId);
        }

        let purQuery = window.supabase.from('purchases')
            .select('grand_total, paid_amount, payment_type, purchase_items(quantity)')
            .gte('date', startYMD)
            .lte('date', endYMD)
            .neq('status', 'Ordered');

        if (warehouseId) {
            purQuery = purQuery.eq('warehouse_id', warehouseId);
        }

        let transPaymentsQuery = window.supabase.from('transaction_payments')
            .select('amount, payment_method, transactions!inner(warehouse_id)')
            .gte('payment_date', startYMD)
            .lte('payment_date', endYMD);

        if (warehouseId) {
            transPaymentsQuery = transPaymentsQuery.eq('transactions.warehouse_id', warehouseId);
        }

        let purPaymentsQuery = window.supabase.from('purchase_payments')
            .select('amount, payment_method, purchases!inner(warehouse_id)')
            .gte('payment_date', startYMD)
            .lte('payment_date', endYMD);

        if (warehouseId) {
            purPaymentsQuery = purPaymentsQuery.eq('purchases.warehouse_id', warehouseId);
        }

        // Run all queries in parallel for better performance
        const [
            { data: sales },
            { data: purchases },
            { data: transPayments },
            { data: purPayments }
        ] = await Promise.all([
            salesQuery.limit(10000),
            purQuery.limit(10000),
            transPaymentsQuery.limit(10000),
            purPaymentsQuery.limit(10000)
        ]);

        // Compute item counts from nested join data (scoped to warehouse + date)
        let saleItemTotal = 0;
        (sales || []).forEach(s => {
            // Subtract refunded item counts
            const factor = (s.status === 'refunded') ? -1 : 1;
            
            if (Array.isArray(s.transaction_items)) {
                s.transaction_items.forEach(item => { saleItemTotal += (Number(item.quantity) || 0) * factor; });
            }
        });
        let purItemTotal = 0;
        (purchases || []).forEach(p => {
            if (Array.isArray(p.purchase_items)) {
                p.purchase_items.forEach(item => { purItemTotal += Number(item.quantity) || 0; });
            }
        });

        const saleBreakdown = { Cash: 0, Credit: 0, KPay: 0, Wave: 0 };
        
        // 1. Fill liquid buckets from actual payment records
        (transPayments || []).forEach(p => {
            const amount = Number(p.amount) || 0;
            const method = (p.payment_method || '').toLowerCase();
            
            let bucket = 'Cash';
            if (method.includes('k pay') || method.includes('kpay') || method.includes('k-pay') || method.includes('kbz')) {
                bucket = 'KPay';
            } else if (method.includes('wave')) {
                bucket = 'Wave';
            }
            saleBreakdown[bucket] += amount;
        });

        // 2. Add credit portion from sales created in the period
        (sales || []).forEach(s => {
            const total = Number(s.total_amount) || 0;
            const paid = Number(s.paid_amount) || 0;
            const credit = total - paid;
            
            // Subtract refund amounts from totals
            if (s.status === 'refunded') {
                saleBreakdown.Credit -= credit;
                // Cash refunded is already recorded as a payment with a negative impact in the ledger?
                // Wait, if we keep saleBreakdown.Cash based on transPayments, we need to ensure 
                // refunded cash is ALSO in transPayments or we subtract it manually here.
                // Looking at sale_return.html, it doesn't add a record to transaction_payments.
                // So we MUST subtract it here.
                
                // Determine bucket for cash refund subtraction
                const method = (s.payment_method || '').toLowerCase();
                let bucket = 'Cash';
                if (method.includes('k pay') || method.includes('kpay') || method.includes('k-pay') || method.includes('kbz')) bucket = 'KPay';
                else if (method.includes('wave')) bucket = 'Wave';
                
                saleBreakdown[bucket] -= paid;
            } else {
                saleBreakdown.Credit += credit;
            }
        });

        const sTotal = saleBreakdown.Cash + saleBreakdown.Credit + saleBreakdown.KPay + saleBreakdown.Wave;

        const purBreakdown = { Cash: 0, Credit: 0, KPay: 0, Wave: 0 };

        // 1. Fill liquid buckets from actual payment records
        (purPayments || []).forEach(p => {
            const amount = Number(p.amount) || 0;
            const method = (p.payment_method || '').toLowerCase();

            let bucket = 'Cash';
            if (method.includes('k pay') || method.includes('kpay') || method.includes('k-pay') || method.includes('kbz')) {
                bucket = 'KPay';
            } else if (method.includes('wave')) {
                bucket = 'Wave';
            }
            purBreakdown[bucket] += amount;
        });

        // 2. Add credit portion from purchases created in the period
        (purchases || []).forEach(p => {
            const total = Number(p.grand_total) || 0;
            const paid = Number(p.paid_amount) || 0;
            const credit = total - paid;
            purBreakdown.Credit += credit;
        });

        const pTotal = purBreakdown.Cash + purBreakdown.Credit + purBreakdown.KPay + purBreakdown.Wave;

        // 4. Stock Valuation (Paginated to handle 8k+ products)
        let totalQuantity = 0, totalCostVal = 0, totalSaleVal = 0, distinctProductCount = 0;

        if (warehouseId) {
            // Warehouse-specific: paginated product_warehouses
            let allPW = [];
            let pwFrom = 0;
            while (true) {
                const { data: pw, error } = await window.supabase
                    .from('product_warehouses')
                    .select('product_id, stock')
                    .eq('warehouse_id', warehouseId)
                    .range(pwFrom, pwFrom + 999);
                if (error || !pw || pw.length === 0) break;
                allPW = allPW.concat(pw);
                if (pw.length < 1000) break;
                pwFrom += 1000;
            }
            const pwMap = {};
            allPW.forEach(p => pwMap[p.product_id] = p.stock);

            // Paginated products for cost/price
            let pFrom = 0;
            while (true) {
                const { data, error } = await window.supabase
                    .from('products')
                    .select('id, cost, price')
                    .range(pFrom, pFrom + 999);
                if (error || !data || data.length === 0) break;
                data.forEach(p => {
                    const stock = pwMap[p.id] !== undefined ? Number(pwMap[p.id]) : 0;
                    if (stock > 0) {
                        distinctProductCount++;
                        totalQuantity += stock;
                        totalCostVal += stock * (Number(p.cost) || 0);
                        totalSaleVal += stock * (Number(p.price) || 0);
                    }
                });
                if (data.length < 1000) break;
                pFrom += 1000;
            }
        } else {
            // Global: paginated products
            let pFrom = 0;
            while (true) {
                const { data, error } = await window.supabase
                    .from('products')
                    .select('stock, cost, price')
                    .range(pFrom, pFrom + 999);
                if (error || !data || data.length === 0) break;
                data.forEach(p => {
                    const s = Number(p.stock) || 0;
                    if (s > 0) {
                        distinctProductCount++;
                        totalQuantity += s;
                        totalCostVal += s * (Number(p.cost) || 0);
                        totalSaleVal += s * (Number(p.price) || 0);
                    }
                });
                if (data.length < 1000) break;
                pFrom += 1000;
            }
        }

        // Update UI (Round to whole number for clean display)
        const fmt = n => Math.round(Number(n || 0)).toLocaleString();

        document.getElementById('sale-cash').textContent = fmt(saleBreakdown.Cash);
        document.getElementById('sale-credit').textContent = fmt(saleBreakdown.Credit);
        document.getElementById('sale-kpay').textContent = fmt(saleBreakdown.KPay);
        document.getElementById('sale-wave').textContent = fmt(saleBreakdown.Wave);

        document.getElementById('pur-cash').textContent = fmt(purBreakdown.Cash);
        document.getElementById('pur-credit').textContent = fmt(purBreakdown.Credit);
        document.getElementById('pur-kpay').textContent = fmt(purBreakdown.KPay);
        document.getElementById('pur-wave').textContent = fmt(purBreakdown.Wave);

        document.getElementById('sale-grand-total').textContent = fmt(sTotal);
        document.getElementById('pur-grand-total').textContent = fmt(pTotal);

        document.getElementById('trans-sale-count').textContent = fmt(sales?.length || 0);
        document.getElementById('trans-sale-items').textContent = fmt(saleItemTotal);
        document.getElementById('trans-pur-count').textContent = fmt(purchases?.length || 0);
        document.getElementById('trans-pur-items').textContent = fmt(purItemTotal);

        document.getElementById('stock-total').textContent = fmt(distinctProductCount);
        document.getElementById('stock-cost-val').textContent = fmt(totalCostVal);
        document.getElementById('stock-sale-val').textContent = fmt(totalSaleVal);

    } catch (e) {
        console.error('Error loading top row stats:', e);
    }
}

// Skip-list helpers (localStorage persist)
function getSkipped(type) {
    try { return JSON.parse(localStorage.getItem('cb_skip_' + type) || '[]'); } catch { return []; }
}
function setSkipped(type, list) { localStorage.setItem('cb_skip_' + type, JSON.stringify(list)); }
function toggleSkip(type, id) {
    const list = getSkipped(type);
    const idx = list.indexOf(id);
    if (idx > -1) list.splice(idx, 1); else list.push(id);
    setSkipped(type, list);
    loadOutstandingBalances();
}

/**
 * Load Outstanding Balances Panel
 */
async function loadOutstandingBalances() {
    try {
        const body = document.getElementById('cash-body');
        const footer = document.getElementById('cash-footer');
        if (!body || !footer) return;

        body.innerHTML = '<tr><td colspan="5" class="text-center">Loading...</td></tr>';

        const cbFrom = document.getElementById('cb-date-from')?.value;
        const cbTo = document.getElementById('cb-date-to')?.value;
        const warehouseId = getSelectedWarehouse();

        // Fetch ALL transactions up to now for cumulative outstanding
        let tQ = window.supabase.from('transactions')
            .select('id, total_amount, paid_amount, created_at, warehouse_id, customer_id, customer_name, customers(name), status');
        if (warehouseId) tQ = tQ.eq('warehouse_id', warehouseId);

        // Fetch ALL purchases up to now
        let pQ = window.supabase.from('purchases')
            .select('id, grand_total, paid_amount, date, warehouse_id, supplier_id, suppliers(name)')
            .neq('status', 'Ordered');
        if (warehouseId) pQ = pQ.eq('warehouse_id', warehouseId);

        // Payments — only outstanding page entries, not POS auto-payments
        let tPayQ = window.supabase.from('transaction_payments')
            .select('amount, payment_date, transaction_id, payment_method, note');
        if (cbFrom) tPayQ = tPayQ.gte('payment_date', cbFrom);
        if (cbTo) tPayQ = tPayQ.lte('payment_date', cbTo);

        let pPayQ = window.supabase.from('purchase_payments')
            .select('amount, payment_date, purchase_id, payment_method');
        if (cbFrom) pPayQ = pPayQ.gte('payment_date', cbFrom);
        if (cbTo) pPayQ = pPayQ.lte('payment_date', cbTo);

        let [tRes, pRes, tPayRes, pPayRes] = await Promise.all([
            tQ.limit(10000), pQ.limit(10000), tPayQ.limit(10000), pPayQ.limit(10000)
        ]);

        const transactions = tRes.data || [];
        const purchases = pRes.data || [];
        const custPayments = tPayRes.data || [];
        const suppPayments = pPayRes.data || [];

        // Read skip lists
        const skipCust = getSkipped('customers');
        const skipSupp = getSkipped('suppliers');

        // Build invoice date scope from cash book dates
        const invFrom = cbFrom || '2000-01-01';
        const invTo = cbTo || '2100-01-01';

        // Customer outstanding: group by customer, only show where remain > 0
        const custOut = {};
        transactions.forEach(t => {
            if (!t.customer_id && !t.customer_name) return; // skip default
            const cid = t.customer_id || t.customer_name;
            if (skipCust.includes(cid)) return; // user-skipped
            if (t.created_at && (t.created_at.split('T')[0] < invFrom || t.created_at.split('T')[0] > invTo)) return;
            const cname = t.customers?.name || t.customer_name || 'Customer';
            if (!custOut[cid]) custOut[cid] = { name: cname, balance: 0, invoices: [] };
            const total = Number(t.total_amount) || 0;
            const paid = Number(t.paid_amount) || 0;
            const remain = total - paid;
            if (remain > 0 || t.status === 'refunded') {
                custOut[cid].balance += t.status === 'refunded' ? -remain : remain;
                custOut[cid].invoices.push({
                    date: new Date(t.created_at),
                    remain: t.status === 'refunded' ? -remain : remain,
                    isRefund: t.status === 'refunded'
                });
            }
        });

        // Supplier outstanding: group by supplier, only show where remain > 0
        const suppOut = {};
        purchases.forEach(p => {
            if (!p.supplier_id) return;
            if (skipSupp.includes(p.supplier_id)) return; // user-skipped
            if (p.date < invFrom || p.date > invTo) return;
            const sid = p.supplier_id;
            const sname = p.suppliers?.name || 'Supplier';
            if (!suppOut[sid]) suppOut[sid] = { name: sname, balance: 0, purchases: [] };
            const total = Number(p.grand_total) || 0;
            const paid = Number(p.paid_amount) || 0;
            const remain = total - paid;
            if (remain > 0) {
                suppOut[sid].balance += remain;
                suppOut[sid].purchases.push({ date: new Date(p.date), remain });
            }
        });

        let rows = [];
        let totalReceipt = 0, totalPayment = 0;

        // Customer payment rows — grouped per transaction's customer
        const txCustMap = {};
        transactions.forEach(t => { txCustMap[t.id] = t; });
        custPayments.forEach(p => {
            if (p.note && p.note.startsWith('POS ')) return; // skip POS auto-payments
            const tx = txCustMap[p.transaction_id];
            if (!tx) return;
            if (!tx.customer_id && !tx.customer_name) return;
            const cid = tx.customer_id || tx.customer_name;
            if (skipCust.includes(cid)) return;
            const cname = tx.customers?.name || tx.customer_name || 'Customer';
            rows.push({
                date: new Date(p.payment_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
                particulars: `${cname.toUpperCase()} (PAYMENT)`,
                receipt: Number(p.amount) || 0,
                payment: 0,
                rawDate: new Date(p.payment_date).getTime(),
                isPaid: false,
                skipId: cid, skipType: 'customers'
            });
            totalReceipt += Number(p.amount) || 0;
        });

        // Supplier rows: outstanding purchases
        Object.entries(suppOut).forEach(([sid, s]) => {
            s.purchases.forEach(pur => {
                const amt = pur.remain;
                rows.push({
                    date: pur.date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
                    particulars: `${s.name.toUpperCase()} (PUR)`,
                    receipt: 0,
                    payment: amt,
                    rawDate: pur.date.getTime(),
                    isPaid: false,
                    skipId: sid, skipType: 'suppliers'
                });
                totalPayment += amt;
            });
        });

        // Supplier payment rows
        const purSuppMap = {};
        purchases.forEach(p => { purSuppMap[p.id] = p; });
        suppPayments.forEach(p => {
            const pur = purSuppMap[p.purchase_id];
            if (!pur) return;
            if (skipSupp.includes(pur.supplier_id)) return;
            const sname = pur.suppliers?.name || 'Supplier';
            rows.push({
                date: new Date(p.payment_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
                particulars: `${sname.toUpperCase()} (PAYMENT)`,
                receipt: 0,
                payment: Number(p.amount) || 0,
                rawDate: new Date(p.payment_date).getTime(),
                isPaid: false,
                skipId: pur.supplier_id, skipType: 'suppliers'
            });
            totalPayment += Number(p.amount) || 0;
        });

        // Sort by date
        rows.sort((a, b) => a.rawDate - b.rawDate);

        // Running balance
        let runningBalance = 0;
        rows.forEach(r => {
            runningBalance += (r.receipt || 0) - (r.payment || 0);
            r.balance = runningBalance;
        });

        body.innerHTML = '';

        if (rows.length > 0) {
            rows.forEach(row => {
                const balanceStr = row.balance >= 0 ? row.balance.toLocaleString() : `(${Math.abs(row.balance).toLocaleString()})`;
                const balanceColor = row.balance < 0 ? 'text-danger' : '';

                body.innerHTML += `
                    <tr>
                        <td class="text-center">${row.date}</td>
                        <td>${row.particulars} <span onclick="toggleSkip('${row.skipType}', '${(row.skipId||'').replace(/'/g,'')}')" title="Hide this customer/supplier" style="cursor:pointer;color:var(--text-secondary);opacity:0.4;font-size:9px;margin-left:6px;user-select:none">✕</span></td>
                        <td class="text-right text-success">${row.receipt > 0 ? row.receipt.toLocaleString() : ''}</td>
                        <td class="text-right text-danger">${row.payment > 0 ? row.payment.toLocaleString() : ''}</td>
                        <td class="text-right font-bold ${balanceColor}">${balanceStr}</td>
                    </tr>
                `;
            });
        } else {
            body.innerHTML += `<tr><td colspan="5" style="text-align:center;color:var(--text-secondary);padding:20px;">No outstanding entries found</td></tr>`;
        }

        footer.innerHTML = `
            <tr class="total-row">
                <td colspan="2" class="text-right font-bold">TOTAL</td>
                <td class="text-right font-bold">${totalReceipt.toLocaleString()}</td>
                <td class="text-right font-bold">${totalPayment.toLocaleString()}</td>
                <td></td>
            </tr>
            <tr class="closing-row">
                <td colspan="4" class="text-right font-bold">Net Outstanding</td>
                <td class="text-right font-bold text-info" style="font-size: 1.1rem;">${(totalReceipt - totalPayment).toLocaleString()}</td>
            </tr>
        `;

        // Update skipped badge + panel
        const skipCustList = getSkipped('customers');
        const skipSuppList = getSkipped('suppliers');
        const totalSkipped = skipCustList.length + skipSuppList.length;
        const badge = document.getElementById('cb-skipped-badge');
        if (badge) badge.textContent = 'Skipped (' + totalSkipped + ')';
        const listEl = document.getElementById('cb-skipped-list');
        if (listEl) {
            if (totalSkipped === 0) {
                listEl.innerHTML = '<span style="color:var(--t4)">None</span>';
            } else {
                let html = '';
                skipCustList.forEach(id => {
                    const sid = (id||'').replace(/'/g,'');
                    html += '<span style="display:inline-flex;align-items:center;gap:4px;background:rgba(99,102,241,0.15);padding:2px 8px;border-radius:4px;margin:2px 4px 2px 0;font-size:10px">C: ' + sid + ' <span onclick="toggleSkip(\'customers\',\'' + sid + '\')" style="cursor:pointer;color:var(--red);font-weight:700">✕</span></span>';
                });
                skipSuppList.forEach(id => {
                    const sid = (id||'').replace(/'/g,'');
                    html += '<span style="display:inline-flex;align-items:center;gap:4px;background:rgba(244,63,94,0.15);padding:2px 8px;border-radius:4px;margin:2px 4px 2px 0;font-size:10px">S: ' + sid + ' <span onclick="toggleSkip(\'suppliers\',\'' + sid + '\')" style="cursor:pointer;color:var(--red);font-weight:700">✕</span></span>';
                });
                listEl.innerHTML = html;
            }
        }
    } catch (e) {
        console.error('Error loading outstanding balances:', e);
    }
}

/**
 * Load Profit & Loss Summary Panel
 */
async function loadProfitLossSummary(start, end) {
    try {
        if (!start || !end) return;
        const warehouseId = getSelectedWarehouse();
        const config = window.parent?.AppConfig || window.AppConfig;
        const getLocalYMD = (d) => {
            if (config && typeof config.toLocalYMD === 'function') return config.toLocalYMD(d);
            const copy = new Date(d);
            return copy.getFullYear() + '-' + String(copy.getMonth() + 1).padStart(2, '0') + '-' + String(copy.getDate()).padStart(2, '0');
        };

        const startISO = new Date(new Date(start).setHours(0, 0, 0, 0)).toISOString();
        const endISO = new Date(new Date(end).setHours(23, 59, 59, 999)).toISOString();
        const startYMD = getLocalYMD(start);
        const endYMD = getLocalYMD(end);

        // 1. Sales & Returns
        let salesQuery = window.supabase.from('transactions')
            .select('total_amount, status, warehouse_id')
            .gte('created_at', startISO)
            .lte('created_at', endISO);

        if (warehouseId) {
            salesQuery = salesQuery.eq('warehouse_id', warehouseId);
        }

        let purQuery = window.supabase.from('purchases')
            .select('grand_total')
            .gte('date', startYMD)
            .lte('date', endYMD)
            .neq('status', 'Ordered');
        if (warehouseId) purQuery = purQuery.eq('warehouse_id', warehouseId);

        let purRetQuery = window.supabase.from('purchase_returns')
            .select('grand_total')
            .gte('date', startYMD)
            .lte('date', endYMD);
        if (warehouseId) purRetQuery = purRetQuery.eq('warehouse_id', warehouseId);

        let adjQuery = window.supabase.from('adjustments')
            .select('amount')
            .gte('created_at', startISO)
            .lte('created_at', endISO);
        if (warehouseId) adjQuery = adjQuery.eq('warehouse_id', warehouseId);

        let expQ = window.supabase.from('expenses')
            .select('amount, type')
            .gte('date', startYMD)
            .lte('date', endYMD);
        if (warehouseId) expQ = expQ.eq('warehouse_id', warehouseId);

        // Parallelize all queries for Profit & Loss
        const [
            { data: sales },
            { data: purchases },
            { data: purReturns },
            { data: adjustments },
            { data: expenses }
        ] = await Promise.all([
            salesQuery.limit(10000),
            purQuery.limit(10000),
            purRetQuery.limit(10000),
            adjQuery.limit(10000),
            expQ.limit(10000)
        ]);

        let totalRev = 0, totalSaleReturn = 0;
        (sales || []).forEach(s => {
            const amt = Number(s.total_amount) || 0;
            if (s.status === 'refunded' || s.status === 'cancelled') totalSaleReturn += amt;
            else totalRev += amt;
        });

        let totalPur = (purchases || []).reduce((acc, p) => acc + (Number(p.grand_total) || 0), 0);
        let totalPurReturn = (purReturns || []).reduce((acc, r) => acc + (Number(r.grand_total) || 0), 0);
        let totalAdj = (adjustments || []).reduce((acc, a) => acc + (Number(a.amount) || 0), 0);
        let totalExp = 0;
        let totalInc = 0;
        (expenses || []).forEach(e => {
            if ((e.type || 'Expense') === 'Income') {
                totalInc += (Number(e.amount) || 0);
            } else {
                totalExp += (Number(e.amount) || 0);
            }
        });

        const fmt = n => Math.round(Number(n || 0)).toLocaleString();
        const netProfit = (totalRev - totalSaleReturn) - (totalPur - totalPurReturn) - totalExp + totalAdj + totalInc;

        document.getElementById('pl-sale').textContent = fmt(totalRev);
        document.getElementById('pl-sale-return').textContent = fmt(totalSaleReturn);
        document.getElementById('pl-purchase').textContent = fmt(totalPur);
        document.getElementById('pl-pur-return').textContent = fmt(totalPurReturn);
        document.getElementById('pl-adjustment').textContent = fmt(totalAdj);
        document.getElementById('pl-expense').textContent = fmt(totalExp);
        document.getElementById('pl-income').textContent = fmt(totalInc);

        const netProfitEl = document.getElementById('pl-net-profit');
        netProfitEl.textContent = fmt(netProfit) + ' KS';

        if (netProfit < 0) {
            netProfitEl.style.color = 'var(--error)';
        } else {
            netProfitEl.style.color = 'var(--success)';
        }

    } catch (e) {
        console.error('Error loading profit-loss summary:', e);
    }
}

window.loadDashboardData = initDashboard;
