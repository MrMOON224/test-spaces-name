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
        const startISO = new Date(start.setHours(0, 0, 0, 0)).toISOString();
        const endISO = new Date(end.setHours(23, 59, 59, 999)).toISOString();
        const startYMD = startISO.split('T')[0];
        const endYMD = endISO.split('T')[0];

        // Build query with optional warehouse filter
        let salesQuery = window.supabase.from('transactions')
            .select('total_amount, paid_amount, payment_method, id, status, warehouse_id, transaction_items(quantity)')
            .gte('created_at', startISO)
            .lte('created_at', endISO)
            .neq('status', 'cancelled');

        if (warehouseId) {
            salesQuery = salesQuery.eq('warehouse_id', warehouseId);
        }

        let purQuery = window.supabase.from('purchases')
            .select('grand_total, paid_amount, payment_type, purchase_items(quantity)')
            .gte('date', startYMD)
            .lte('date', endYMD);

        if (warehouseId) {
            purQuery = purQuery.eq('warehouse_id', warehouseId);
        }

        // Run all queries in parallel for better performance
        const [
            { data: sales },
            { data: purchases }
        ] = await Promise.all([
            salesQuery.limit(10000),
            purQuery.limit(10000)
        ]);

        // Compute item counts from nested join data (scoped to warehouse + date)
        let saleItemTotal = 0;
        (sales || []).forEach(s => {
            if (Array.isArray(s.transaction_items)) {
                s.transaction_items.forEach(item => { saleItemTotal += Number(item.quantity) || 0; });
            }
        });
        let purItemTotal = 0;
        (purchases || []).forEach(p => {
            if (Array.isArray(p.purchase_items)) {
                p.purchase_items.forEach(item => { purItemTotal += Number(item.quantity) || 0; });
            }
        });

        const saleBreakdown = { Cash: 0, Credit: 0, KPay: 0, Wave: 0 };
        (sales || []).forEach(s => {
            const total = Number(s.total_amount) || 0;
            const paid = Number(s.paid_amount) || 0;
            const credit = total - paid;
            const method = (s.payment_method || '').toLowerCase();

            // The 'paid' portion goes to a liquid bucket (Cash/KPay/Wave)
            let paidBucket = 'Cash';
            if (method.includes('k pay') || method.includes('kpay') || method.includes('k-pay') || method.includes('kbz')) {
                paidBucket = 'KPay';
            } else if (method.includes('wave')) {
                paidBucket = 'Wave';
            }

            saleBreakdown[paidBucket] += paid;
            // The 'unpaid' portion always goes to Credit
            saleBreakdown.Credit += credit;
        });

        const sTotal = saleBreakdown.Cash + saleBreakdown.Credit + saleBreakdown.KPay + saleBreakdown.Wave;

        const purBreakdown = { Cash: 0, Credit: 0, KPay: 0, Wave: 0 };
        (purchases || []).forEach(p => {
            const total = Number(p.grand_total) || 0;
            const paid = Number(p.paid_amount) || 0;
            const credit = total - paid;
            const rawType = p.payment_type || 'Cash';
            
            // Parse pipe-separated format: "Method|Wallet" (e.g. "Cash|KBZ Pay")
            let method = rawType;
            let wallet = 'None';
            if (rawType.includes('|')) {
                [method, wallet] = rawType.split('|');
            }
            
            const walletLower = wallet.toLowerCase();
            
            // For the 'paid' portion, we favor the wallet if specified, otherwise it defaults to Cash.
            // Even if the method is 'Credit', any amount 'paid' is considered liquid (Cash/Wallet).
            let paidBucket = 'Cash';
            if (walletLower.includes('kbz') || walletLower.includes('kpay')) {
                paidBucket = 'KPay';
            } else if (walletLower.includes('wave')) {
                paidBucket = 'Wave';
            }
            
            purBreakdown[paidBucket] += paid;
            // The 'unpaid' balance always goes to Credit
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

        // Update UI
        const fmt = n => Number(n || 0).toLocaleString();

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

/**
 * Load Outstanding Balances Panel
 * Interleaved (MIXED) layout with dynamic status filtering
 */
async function loadOutstandingBalances() {
    try {
        const body = document.getElementById('cash-body');
        const footer = document.getElementById('cash-footer');
        if (!body || !footer) return;

        body.innerHTML = '<tr><td colspan="5" class="text-center">Loading...</td></tr>';
        const unpaidOnly = document.getElementById('cash-unpaid-only');
        const filterStatus = (unpaidOnly && !unpaidOnly.checked) ? 'all' : 'unpaid';

        // Get date and warehouse filters
        const fromDate = datePickers.from ? datePickers.from.selectedDates[0] : null;
        const toDate = datePickers.to ? datePickers.to.selectedDates[0] : null;
        const warehouseId = getSelectedWarehouse();

        const startISO = fromDate ? new Date(fromDate.setHours(0, 0, 0, 0)).toISOString() : null;
        const endISO = toDate ? new Date(toDate.setHours(23, 59, 59, 999)).toISOString() : null;
        const startYMD = startISO ? startISO.split('T')[0] : null;
        const endYMD = endISO ? endISO.split('T')[0] : null;

        // Build server-side filtered queries for performance at 8k+ records
        // Fetch a wider window: also need records BEFORE start for opening balance
        let transQuery = window.supabase.from('transactions')
            .select('total_amount, paid_amount, created_at, warehouse_id, customer_id, customers(name)');
        if (warehouseId) transQuery = transQuery.eq('warehouse_id', warehouseId);
        // Fetch up to endDate on server; we still need pre-start rows for opening balance
        if (endISO) transQuery = transQuery.lte('created_at', endISO);

        let purQuery = window.supabase.from('purchases')
            .select('grand_total, paid_amount, date, warehouse_id, supplier_id, suppliers(name)');
        if (warehouseId) purQuery = purQuery.eq('warehouse_id', warehouseId);
        if (endYMD) purQuery = purQuery.lte('date', endYMD);

        let [transRes, purRes] = await Promise.all([
            transQuery.limit(10000),
            purQuery.limit(10000)
        ]);

        const transactions = transRes.data || [];
        const purchases = purRes.data || [];

        let periodRows = [];
        let totalReceipt = 0;
        let totalPayment = 0;

        let globalPeriodCustomerOutstanding = 0;
        let globalPeriodCustomerPaid = 0;
        let globalPeriodSupplierOutstanding = 0;
        let globalPeriodSupplierPaid = 0;

        // 1. Process Customers (Transactions)
        // Note: warehouse filter already applied server-side; JS check is redundant but left as safety
        const custGroups = {};
        transactions.forEach(t => {
            if (warehouseId && t.warehouse_id != warehouseId) return;
            const cid = t.customer_id || 'walk-in';
            const cname = t.customers ? t.customers.name : 'Walk-in Customer';
            if (!custGroups[cid]) {
                custGroups[cid] = { name: cname, openingBalance: 0, periodIn: 0, periodPaid: 0 };
            }
            const total = Number(t.total_amount) || 0;
            const paid = Number(t.paid_amount) || 0;
            const bal = total - paid;
            const createdAt = new Date(t.created_at);
            
            if (startISO && createdAt < new Date(startISO)) {
                custGroups[cid].openingBalance += bal;
            } else if (!startISO || (createdAt >= new Date(startISO) && (!endISO || createdAt <= new Date(endISO)))) {
                custGroups[cid].periodIn += total;
                custGroups[cid].periodPaid += paid;
                
                const isPaid = bal <= 0;
                let addRow = false;
                if (filterStatus === 'all') addRow = true;
                else if (filterStatus === 'unpaid' && !isPaid) addRow = true;
                else if (filterStatus === 'paid' && isPaid) addRow = true;

                if (addRow) {
                    periodRows.push({
                        date: createdAt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
                        particulars: `${cname.toUpperCase()} (INV)`,
                        receipt: bal > 0 ? bal : 0,
                        payment: 0,
                        balance: bal,
                        rawDate: createdAt.getTime(),
                        isPaid: isPaid,
                        type: 'customer'
                    });
                }
            }
        });
        
        // Handle Opening Balances for Customers
        Object.values(custGroups).forEach(c => {
            const currentBal = (c.openingBalance + (c.periodIn - c.periodPaid));
            globalPeriodCustomerOutstanding += currentBal;
            globalPeriodCustomerPaid += c.periodPaid;
            
            if (c.openingBalance !== 0) {
                const isPaid = c.openingBalance <= 0;
                let addRow = false;
                if (filterStatus === 'all') addRow = true;
                else if (filterStatus === 'unpaid' && !isPaid) addRow = true;
                else if (filterStatus === 'paid' && isPaid) addRow = true;

                if (addRow) {
                    periodRows.push({
                        date: 'Opening',
                        particulars: `OPENING ${c.name.toUpperCase()} BALANCE`,
                        receipt: c.openingBalance > 0 ? c.openingBalance : 0,
                        payment: 0,
                        balance: c.openingBalance,
                        rawDate: 0,
                        isPaid: isPaid,
                        type: 'customer'
                    });
                }
            }
        });

        // 2. Process Suppliers (Purchases)
        // Note: warehouse filter already applied server-side; JS check is redundant but left as safety
        const suppGroups = {};
        purchases.forEach(p => {
            if (warehouseId && p.warehouse_id != warehouseId) return;
            const sid = p.supplier_id || 'unknown';
            const sname = p.suppliers ? p.suppliers.name : 'Unknown Supplier';
            if (!suppGroups[sid]) {
                suppGroups[sid] = { name: sname, openingBalance: 0, periodOut: 0, periodPaid: 0 };
            }
            const total = Number(p.grand_total) || 0;
            const paid = Number(p.paid_amount) || 0;
            const bal = total - paid;
            const pDate = new Date(p.date || Date.now());
            
            if (startISO && pDate < new Date(startISO)) {
                suppGroups[sid].openingBalance += bal;
            } else if (!startISO || (pDate >= new Date(startISO) && (!endISO || pDate <= new Date(endISO)))) {
                suppGroups[sid].periodOut += total;
                suppGroups[sid].periodPaid += paid;
                
                const isPaid = bal <= 0;
                let addRow = false;
                if (filterStatus === 'all') addRow = true;
                else if (filterStatus === 'unpaid' && !isPaid) addRow = true;
                else if (filterStatus === 'paid' && isPaid) addRow = true;

                if (addRow) {
                    periodRows.push({
                        date: pDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
                        particulars: `${sname.toUpperCase()} (PUR)`,
                        receipt: 0,
                        payment: bal > 0 ? bal : 0,
                        totalAmount: total, // for full view
                        balance: -bal,
                        rawDate: pDate.getTime(),
                        isPaid: isPaid,
                        type: 'supplier'
                    });
                }
            }
        });
        
        // Handle Opening Balances for Suppliers
        Object.values(suppGroups).forEach(s => {
            const currentBal = (s.openingBalance + (s.periodOut - s.periodPaid));
            globalPeriodSupplierOutstanding += currentBal;
            globalPeriodSupplierPaid += s.periodPaid;
            
            if (s.openingBalance !== 0) {
                const isPaid = s.openingBalance <= 0;
                let addRow = false;
                if (filterStatus === 'all') addRow = true;
                else if (filterStatus === 'unpaid' && !isPaid) addRow = true;
                else if (filterStatus === 'paid' && isPaid) addRow = true;

                if (addRow) {
                    periodRows.push({
                        date: 'Opening',
                        particulars: `OPENING ${s.name.toUpperCase()} BALANCE`,
                        receipt: 0,
                        payment: s.openingBalance > 0 ? s.openingBalance : 0,
                        balance: -s.openingBalance,
                        rawDate: 0,
                        isPaid: isPaid,
                        type: 'supplier'
                    });
                }
            }
        });

        // Sort all rows: Openings first, then by rawDate
        periodRows.sort((a, b) => {
            if (a.date === 'Opening' && b.date !== 'Opening') return -1;
            if (a.date !== 'Opening' && b.date === 'Opening') return 1;
            return (a.rawDate || 0) - (b.rawDate || 0);
        });

        // Totals should only include what is visible (or represent the logic of the specific view)
        // Usually Cash Book totals should match the filtered state, and often excludes historical Opening Balances
        totalReceipt = periodRows.filter(r => r.date !== 'Opening').reduce((sum, r) => sum + (r.receipt || 0), 0);
        totalPayment = periodRows.filter(r => r.date !== 'Opening').reduce((sum, r) => sum + (r.payment || 0), 0);

        body.innerHTML = '';

        // STICKY SUMMARY ROWS (Always visible, reflecting full status)
        body.innerHTML += `
            <tr class="sticky-row-1">
                <td class="text-center">-</td>
                <td>OVERALL CUSTOMER</td>
                <td class="text-right text-success">${globalPeriodCustomerPaid.toLocaleString()} (Paid)</td>
                <td class="text-right text-warning">${globalPeriodCustomerOutstanding.toLocaleString()} (Out)</td>
                <td class="text-right font-bold">${globalPeriodCustomerOutstanding.toLocaleString()}</td>
            </tr>
            <tr class="sticky-row-2">
                <td class="text-center">-</td>
                <td>OVERALL SUPPLIER</td>
                <td class="text-right text-warning">${globalPeriodSupplierOutstanding.toLocaleString()} (Out)</td>
                <td class="text-right text-danger">${globalPeriodSupplierPaid.toLocaleString()} (Paid)</td>
                <td class="text-right font-bold">(${globalPeriodSupplierOutstanding.toLocaleString()})</td>
            </tr>
        `;

        // Render all mixed rows
        if (periodRows.length > 0) {
            periodRows.forEach(row => {
                const opacity = row.isPaid && filterStatus === 'all' ? 'opacity: 0.5;' : '';
                const paidBadge = row.isPaid ? ' <span style="color:#10b981; font-size:0.7rem;">✓ PAID</span>' : '';
                const balanceStr = row.balance >= 0 ? row.balance.toLocaleString() : `(${Math.abs(row.balance).toLocaleString()})`;
                const balanceColor = row.balance < 0 ? 'text-danger' : '';

                body.innerHTML += `
                    <tr style="${opacity}">
                        <td class="text-center">${row.date}</td>
                        <td>${row.particulars}${paidBadge}</td>
                        <td class="text-right text-success">${row.receipt > 0 ? row.receipt.toLocaleString() : ''}</td>
                        <td class="text-right text-danger">${row.payment > 0 ? row.payment.toLocaleString() : ''}</td>
                        <td class="text-right font-bold ${balanceColor}">${balanceStr}</td>
                    </tr>
                `;
            });
        } else {
            body.innerHTML += `<tr><td colspan="5" style="text-align:center; color:var(--text-secondary); padding:20px;">No entries match selected status</td></tr>`;
        }



        // FOOTER TOTALS
        footer.innerHTML = `
            <tr class="total-row">
                <td colspan="2" class="text-right font-bold">TOTAL</td>
                <td class="text-right font-bold">${totalReceipt.toLocaleString()}</td>
                <td class="text-right font-bold">${totalPayment.toLocaleString()}</td>
                <td></td>
            </tr>
            <tr class="closing-row">
                <td colspan="4" class="text-right font-bold">Closing Balance</td>
                <td class="text-right font-bold text-info" style="font-size: 1.1rem;">${(totalReceipt - totalPayment).toLocaleString()}</td>
            </tr>
        `;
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
        const startISO = new Date(start.setHours(0, 0, 0, 0)).toISOString();
        const endISO = new Date(end.setHours(23, 59, 59, 999)).toISOString();
        const startYMD = startISO.split('T')[0];
        const endYMD = endISO.split('T')[0];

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
            .lte('date', endYMD);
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
            window.supabase.from('expenses')
                .select('amount, type')
                .gte('date', startYMD)
                .lte('date', endYMD)
                .limit(10000)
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

        const fmt = n => Number(n || 0).toLocaleString();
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
