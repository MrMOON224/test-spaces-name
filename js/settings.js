// Settings Module JavaScript
// Use the centralized Supabase client from config.js + supabase-client.js
let db = null;
let settingsId = null;

function getDb() {
    if (db && db.from) return db;
    db = window.supabase || window.supabaseClient || (window.parent && window.parent.supabase);
    return db;
}

// Tab switching
document.querySelectorAll('.tab-button').forEach(button => {
    button.addEventListener('click', () => {
        const tabName = button.dataset.tab;

        document.querySelectorAll('.tab-button').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

        button.classList.add('active');
        document.getElementById(`tab-${tabName}`).classList.add('active');
    });
});

// Load settings on init
async function init() {
    if (window.location.search.includes('mode=embedded')) {
        document.body.classList.add('embedded');
    }
    db = getDb();
    if (!db || !db.from) {
        console.error('[settings] Supabase client not available');
        return;
    }

    await loadCurrencies();
    await loadWarehouses();
    await loadCustomers();
    await loadSettings();
    loadBluetoothPrinter();
}

async function loadCurrencies() {
    const { data } = await db.from('currencies').select('*');
    const select = document.getElementById('defaultCurrency');
    data?.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.code;
        opt.textContent = `${c.name} (${c.symbol})`;
        select.appendChild(opt);
    });
}

async function loadWarehouses() {
    const { data } = await db.from('warehouses').select('*');
    const select = document.getElementById('defaultWarehouse');
    data?.forEach(w => {
        const opt = document.createElement('option');
        opt.value = w.id;
        opt.textContent = w.name;
        select.appendChild(opt);
    });
}

async function loadCustomers() {
    const { data } = await db.from('customers').select('id, name').order('name');
    const select = document.getElementById('defaultCustomer');
    if (!select) return;
    
    // Clear except first
    select.innerHTML = '<option value="">Select Customer</option>';
    
    data?.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.name;
        select.appendChild(opt);
    });
}

async function loadSettings() {
    // Fetch all to handle cases where there might be 0 or >1 rows gracefully
    const { data: allData, error } = await db.from('settings').select('*').order('updated_at', { ascending: false }).limit(1);

    if (error) {
        console.error("Error loading settings:", error);
        return;
    }

    const data = allData && allData.length > 0 ? allData[0] : null;

    if (data) {
        settingsId = data.id;
        document.getElementById('defaultCurrency').value = data.default_currency || '';
        document.getElementById('defaultEmail').value = data.default_email || '';
        document.getElementById('companyName').value = data.store_name || '';
        document.getElementById('companyAddress').value = data.store_address || '';
        document.getElementById('companyPhone').value = data.store_phone || '';
        document.getElementById('footer').value = data.footer || '';
        document.getElementById('defaultCustomer').value = data.default_customer || 'walk-in-customer';
        document.getElementById('defaultWarehouse').value = data.default_warehouse || '';
        document.getElementById('country').value = data.country || '';
        document.getElementById('state').value = data.state || '';
        document.getElementById('city').value = data.city || '';
        document.getElementById('postalCode').value = data.postal_code || '';
        document.getElementById('currencyIconRight').checked = data.currency_icon_right || false;
        document.getElementById('developedBy').value = data.developed_by || '';

        // Prefixes
        document.getElementById('purchasePrefix').value = data.purchase_prefix || 'PU';
        document.getElementById('purchaseReturnPrefix').value = data.purchase_return_prefix || 'PR';
        document.getElementById('salesPrefix').value = data.sales_prefix || 'SA';
        document.getElementById('salesReturnPrefix').value = data.sales_return_prefix || 'SR';
        document.getElementById('expensePrefix').value = data.expense_prefix || 'EX';
        if (document.getElementById('purchaseVoucherTitle')) {
            document.getElementById('purchaseVoucherTitle').value = data.purchase_voucher_title || 'VOUCHER';
        }
        if (document.getElementById('poVoucherTitle')) {
            document.getElementById('poVoucherTitle').value = data.po_voucher_title || 'PURCHASE ORDER';
        }
        if (document.getElementById('saleVoucherTitle')) {
            document.getElementById('saleVoucherTitle').value = data.sale_voucher_title || 'SALE VOUCHER';
        }
        if (document.getElementById('srVoucherTitle')) {
            document.getElementById('srVoucherTitle').value = data.sr_voucher_title || 'SALE RETURN VOUCHER';
        }

        // Mail
        document.getElementById('mailMailer').value = data.mail_mailer || 'smtp';
        document.getElementById('mailHost').value = data.mail_host || '';
        document.getElementById('mailPort').value = data.mail_port || '1025';
        document.getElementById('senderName').value = data.sender_name || '';
        document.getElementById('mailUsername').value = data.mail_username || '';
        document.getElementById('mailPassword').value = data.mail_password || '';
        document.getElementById('mailEncryption').value = data.mail_encryption || '';

        // Receipt
        document.getElementById('showNote').checked = data.show_note ?? true;
        document.getElementById('showPhone').checked = data.show_phone ?? true;
        document.getElementById('showCustomer').checked = data.show_customer ?? true;
        document.getElementById('showAddress').checked = data.show_address ?? true;
        document.getElementById('showEmail').checked = data.show_email ?? false;
        document.getElementById('showTaxDiscount').checked = data.show_tax_discount ?? true;
        document.getElementById('showBarcode').checked = data.show_barcode ?? true;
        document.getElementById('showLogoPayment').checked = data.show_logo_payment ?? false;
        document.getElementById('showProductCode').checked = data.show_product_code ?? false;
        document.getElementById('receiptNote').value = data.receipt_note || '';

        if (data.store_logo) {
            window.currentLogoData = data.store_logo;
            document.getElementById('logoPreview').src = data.store_logo;
            document.getElementById('logoPreview').style.display = 'block';
            if (document.getElementById('logoPlaceholder')) {
                document.getElementById('logoPlaceholder').style.display = 'none';
            }
        }
    }
}

// Logo upload handling
if (document.getElementById('logoUpload')) {
    document.getElementById('logoUpload').addEventListener('change', function (e) {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function (event) {
                const img = new Image();
                img.onload = function() {
                    const canvas = document.createElement('canvas');
                    const ctx = canvas.getContext('2d');
                    let width = img.width;
                    let height = img.height;
                    const maxSize = 400; // Resize to max 400px width/height

                    if (width > height) {
                        if (width > maxSize) {
                            height *= maxSize / width;
                            width = maxSize;
                        }
                    } else {
                        if (height > maxSize) {
                            width *= maxSize / height;
                            height = maxSize;
                        }
                    }

                    canvas.width = width;
                    canvas.height = height;
                    ctx.drawImage(img, 0, 0, width, height);

                    const dataUrl = canvas.toDataURL(file.type || 'image/jpeg', 0.85); // Compress quality
                    
                    const preview = document.getElementById('logoPreview');
                    preview.src = dataUrl;
                    window.currentLogoData = dataUrl;
                    
                    preview.style.display = 'block';
                    if (document.getElementById('logoPlaceholder')) {
                        document.getElementById('logoPlaceholder').style.display = 'none';
                    }
                };
                img.src = event.target.result;
            };
            reader.readAsDataURL(file);
        }
    });
}

// Save handlers
document.getElementById('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
        default_currency: document.getElementById('defaultCurrency').value,
        default_email: document.getElementById('defaultEmail').value,
        store_name: document.getElementById('companyName').value,
        store_address: document.getElementById('companyAddress').value,
        store_phone: document.getElementById('companyPhone').value,
        footer: document.getElementById('footer').value,
        default_customer: document.getElementById('defaultCustomer').value,
        default_warehouse: document.getElementById('defaultWarehouse').value,
        country: document.getElementById('country').value,
        state: document.getElementById('state').value,
        city: document.getElementById('city').value,
        postal_code: document.getElementById('postalCode').value,
        date_format: 'DD-MM-YYYY',
        currency_icon_right: document.getElementById('currencyIconRight').checked,
        developed_by: document.getElementById('developedBy').value,
        store_logo: window.currentLogoData || null,
        updated_at: new Date().toISOString()
    };

    try {
        const { error } = await db.from('settings').upsert(settingsId ? { id: settingsId, ...payload } : payload);
        if (error) throw error;

        // Sync with global configuration
        if (window.AppConfig && typeof window.AppConfig.reload === 'function') {
            await window.AppConfig.reload();
        }

        alert('Settings saved successfully!');
    } catch (err) {
        console.error('Save error:', err);
        alert('Failed to save settings: ' + err.message);
    }
});

document.getElementById('prefixesForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
        purchase_prefix: document.getElementById('purchasePrefix').value,
        purchase_return_prefix: document.getElementById('purchaseReturnPrefix').value,
        sales_prefix: document.getElementById('salesPrefix').value,
        sales_return_prefix: document.getElementById('salesReturnPrefix').value,
        expense_prefix: document.getElementById('expensePrefix').value,
        purchase_voucher_title: document.getElementById('purchaseVoucherTitle') ? document.getElementById('purchaseVoucherTitle').value : 'VOUCHER',
        po_voucher_title: document.getElementById('poVoucherTitle') ? document.getElementById('poVoucherTitle').value : 'PURCHASE ORDER',
        sale_voucher_title: document.getElementById('saleVoucherTitle') ? document.getElementById('saleVoucherTitle').value : 'SALE VOUCHER',
        sr_voucher_title: document.getElementById('srVoucherTitle') ? document.getElementById('srVoucherTitle').value : 'SALE RETURN VOUCHER',
        updated_at: new Date().toISOString()
    };

    try {
        const { error } = await db.from('settings').upsert(settingsId ? { id: settingsId, ...payload } : payload);
        if (error) throw error;

        // Sync with global configuration
        if (window.AppConfig && typeof window.AppConfig.reload === 'function') {
            await window.AppConfig.reload();
        }

        alert('Prefixes saved successfully!');
    } catch (err) {
        console.error('Save error:', err);
        alert('Failed to save prefixes: ' + err.message);
    }
});

document.getElementById('mailForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
        mail_mailer: document.getElementById('mailMailer').value,
        mail_host: document.getElementById('mailHost').value,
        mail_port: document.getElementById('mailPort').value,
        sender_name: document.getElementById('senderName').value,
        mail_username: document.getElementById('mailUsername').value,
        mail_password: document.getElementById('mailPassword').value,
        mail_encryption: document.getElementById('mailEncryption').value,
        updated_at: new Date().toISOString()
    };

    try {
        const { error } = await db.from('settings').upsert(settingsId ? { id: settingsId, ...payload } : payload);
        if (error) throw error;

        // Sync with global configuration
        if (window.AppConfig && typeof window.AppConfig.reload === 'function') {
            await window.AppConfig.reload();
        }

        alert('Mail settings saved successfully!');
    } catch (err) {
        console.error('Save error:', err);
        alert('Failed to save mail settings: ' + err.message);
    }
});

document.getElementById('receiptForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
        show_note: document.getElementById('showNote').checked,
        show_phone: document.getElementById('showPhone').checked,
        show_customer: document.getElementById('showCustomer').checked,
        show_address: document.getElementById('showAddress').checked,
        show_email: document.getElementById('showEmail').checked,
        show_tax_discount: document.getElementById('showTaxDiscount').checked,
        show_barcode: document.getElementById('showBarcode').checked,
        show_logo_payment: document.getElementById('showLogoPayment').checked,
        show_product_code: document.getElementById('showProductCode').checked,
        receipt_note: document.getElementById('receiptNote').value,
        updated_at: new Date().toISOString()
    };

    try {
        const { error } = await db.from('settings').upsert(settingsId ? { id: settingsId, ...payload } : payload);
        if (error) throw error;

        // Sync with global configuration
        if (window.AppConfig && typeof window.AppConfig.reload === 'function') {
            await window.AppConfig.reload();
        }

        alert('Receipt settings saved successfully!');
    } catch (err) {
        console.error('Save error:', err);
        alert('Failed to save receipt settings: ' + err.message);
    }
});

document.addEventListener('DOMContentLoaded', () => {
    init();

    // Toggle-group click delegation:
    // Clicking the text area toggles the checkbox.
    // Clicking the switch/slider area is already handled natively by <label>.
    document.querySelectorAll('.toggle-group').forEach(group => {
        group.addEventListener('click', function (e) {
            // If the click originated from within the toggle-switch (label/slider/input),
            // do nothing — the native <label> behavior already toggled it.
            if (e.target.closest('.toggle-switch')) return;

            // Otherwise, the click was on the text area — manually toggle.
            const checkbox = this.querySelector('input[type="checkbox"]');
            if (checkbox) checkbox.checked = !checkbox.checked;
        });
    });

    // ─── Printer Settings ───────────────────────────────────────────────────
    loadPrinterSettings();
    initPrinterPreview();
});

// ─── Printer Settings: localStorage keys ─────────────────────────────────────
const PRINTER_KEYS = {
    paperWidth    : 'printer_paper_width',
    fontSize      : 'printer_font_size',
    headerSize    : 'printer_header_size',
    fontFamily    : 'printer_font_family',
    marginTop     : 'printer_margin_top',
    padding       : 'printer_padding',
    lineSpacing   : 'printer_line_spacing',
    alignment     : 'printer_alignment',
    divider       : 'printer_divider',
    copies        : 'printer_copies',
    boldText      : 'printer_bold_text',
    cutSpace      : 'printer_cut_space',
    showBarcode   : 'printer_show_barcode',
    showDateTime  : 'printer_show_datetime',
    showSubtotal  : 'printer_show_subtotal',
    showChange    : 'printer_show_change',
    showPayMethod : 'printer_show_pay_method',
    showColHeaders: 'printer_show_col_headers',
};

const PRINTER_DEFAULTS = {
    paperWidth    : '80mm',
    fontSize      : '11px',
    headerSize    : '14px',
    fontFamily    : 'Arial, sans-serif',
    marginTop     : '2mm',
    padding       : '5mm',
    lineSpacing   : '1.3',
    alignment     : 'center',
    divider       : 'dashed',
    copies        : '1',
    boldText      : 'true',
    cutSpace      : 'true',
    showBarcode   : 'false',
    showDateTime  : 'true',
    showSubtotal  : 'true',
    showChange    : 'true',
    showPayMethod : 'true',
    showColHeaders: 'true',
};

function getPrinterSetting(key) {
    return localStorage.getItem(PRINTER_KEYS[key]) ?? PRINTER_DEFAULTS[key];
}

function loadPrinterSettings() {
    const g = key => getPrinterSetting(key);
    const el = id => document.getElementById(id);

    if (el('printerPaperWidth'))     el('printerPaperWidth').value     = g('paperWidth');
    if (el('printerFontSize'))        el('printerFontSize').value        = g('fontSize');
    if (el('printerHeaderSize'))      el('printerHeaderSize').value      = g('headerSize');
    if (el('printerFontFamily'))      el('printerFontFamily').value      = g('fontFamily');
    if (el('printerMarginTop'))       el('printerMarginTop').value       = g('marginTop');
    if (el('printerPadding'))         el('printerPadding').value         = g('padding');
    if (el('printerLineSpacing'))     el('printerLineSpacing').value     = g('lineSpacing');
    if (el('printerAlignment'))       el('printerAlignment').value       = g('alignment');
    if (el('printerDivider'))         el('printerDivider').value         = g('divider');
    if (el('printerCopies'))          el('printerCopies').value          = g('copies');
    if (el('printerBoldText'))        el('printerBoldText').checked      = g('boldText')      !== 'false';
    if (el('printerCutSpace'))        el('printerCutSpace').checked      = g('cutSpace')      !== 'false';
    if (el('printerShowBarcode'))     el('printerShowBarcode').checked   = g('showBarcode')   === 'true';
    if (el('printerShowDateTime'))    el('printerShowDateTime').checked  = g('showDateTime')  !== 'false';
    if (el('printerShowSubtotal'))    el('printerShowSubtotal').checked  = g('showSubtotal')  !== 'false';
    if (el('printerShowChange'))      el('printerShowChange').checked    = g('showChange')    !== 'false';
    if (el('printerShowPayMethod'))   el('printerShowPayMethod').checked = g('showPayMethod') !== 'false';
    if (el('printerShowColHeaders'))  el('printerShowColHeaders').checked = g('showColHeaders') !== 'false';
}

// ── Live Preview ──────────────────────────────────────────────────────────────
function initPrinterPreview() {
    // Attach change listeners to every select and checkbox in the printer form
    const form = document.getElementById('printerForm');
    if (!form) return;

    form.querySelectorAll('select, input[type="checkbox"]').forEach(el => {
        el.addEventListener('change', updatePrinterPreview);
        el.addEventListener('input',  updatePrinterPreview);
    });

    updatePrinterPreview(); // render immediately on page load
}

function getDividerHtml(style) {
    const map = {
        dashed : 'border-top: 1px dashed #888;',
        solid  : 'border-top: 1px solid #555;',
        dotted : 'border-top: 1px dotted #888;',
        double : 'border-top: 3px double #555;',
        star   : '', // text-based
        equals : '', // text-based
    };
    if (style === 'star')   return `<div style="text-align:center;font-size:8px;color:#555;margin:4px 0;letter-spacing:2px;">★ ★ ★ ★ ★ ★ ★ ★ ★</div>`;
    if (style === 'equals') return `<div style="text-align:center;font-size:8px;color:#555;margin:4px 0;letter-spacing:1px;">= = = = = = = = = = = =</div>`;
    return `<div style="${map[style] || map.dashed} margin: 5px 0;"></div>`;
}

function updatePrinterPreview() {
    const $ = id => document.getElementById(id);
    const get = id => {
        const el = $(id);
        if (!el) return null;
        return el.type === 'checkbox' ? el.checked : el.value;
    };

    // Read all current values
    const paperWidth    = get('printerPaperWidth')     || '80mm';
    const fontSize      = get('printerFontSize')        || '11px';
    const headerSize    = get('printerHeaderSize')      || '14px';
    const fontFamily    = get('printerFontFamily')      || 'Arial, sans-serif';
    const padding       = get('printerPadding')         || '5mm';
    const lineSpacing   = get('printerLineSpacing')     || '1.3';
    const alignment     = get('printerAlignment')       || 'center';
    const dividerStyle  = get('printerDivider')         || 'dashed';
    const isBold        = get('printerBoldText');
    const showCutSpace  = get('printerCutSpace');
    const showBarcode   = get('printerShowBarcode');
    const showDateTime  = get('printerShowDateTime');
    const showSubtotal  = get('printerShowSubtotal');
    const showChange    = get('printerShowChange');
    const showPayMethod = get('printerShowPayMethod');
    const showColHdrs   = get('printerShowColHeaders');

    // ── Paper width → preview pixel width ───────────────────────────────────
    const widthPx = { '58mm': '174px', '80mm': '240px', 'A4': '320px' };
    const previewWidth = widthPx[paperWidth] || '240px';
    const padPx = { '2mm': '6px', '3mm': '9px', '5mm': '15px', '8mm': '24px' };
    const previewPad = padPx[padding] || '15px';
    const fontWeight = isBold ? '700' : '400';
    const divHtml = getDividerHtml(dividerStyle);

    // ── Update receipt mock ──────────────────────────────────────────────────
    const receipt = $('receiptPreview');
    const body = $('receiptBody');
    if (!receipt || !body) return;

    receipt.style.width      = previewWidth;
    receipt.style.fontFamily = fontFamily;
    receipt.style.lineHeight = lineSpacing;
    receipt.style.fontWeight = fontWeight;
    receipt.style.fontSize   = fontSize;

    body.style.padding = `${previewPad} ${previewPad}`;

    // Header store name
    const storeName = $('pvStoreName');
    if (storeName) {
        storeName.style.fontSize   = headerSize;
        storeName.style.textAlign  = alignment;
        storeName.style.fontWeight = '900';
    }

    // Header border
    const pvHeader = $('pvHeader');
    if (pvHeader) {
        pvHeader.style.textAlign  = alignment;
        pvHeader.innerHTML = `
            <div id="pvStoreName" style="font-size:${headerSize}; font-weight:900; text-transform:uppercase; letter-spacing:1px; margin-bottom:2px; text-align:${alignment};">MY STORE</div>
            <div style="font-size:${parseInt(fontSize)-2}px; color:#555; text-align:${alignment};">123 Main Street, City</div>
            <div style="font-size:${parseInt(fontSize)-2}px; color:#555; text-align:${alignment};">Tel: 09-123-456-789</div>
        `;
        pvHeader.style.borderBottom = getDividerHtml(dividerStyle).includes('border-top')
            ? getDividerHtml(dividerStyle).match(/border-top:[^;]+/)?.[0]?.replace('border-top','border-bottom') || '1px dashed #999'
            : '1px dashed #999';
    }

    // Dividers
    ['pvDivider1','pvDivider2'].forEach(id => {
        const el = $(id);
        if (el) el.outerHTML; // can't innerHTML a div itself, update via parent
    });

    // Regenerate body content to apply all settings cleanly
    const now = new Date();
    const dateStr = now.toLocaleDateString() + ' ' + now.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});

    body.innerHTML = `
        <!-- HEADER -->
        <div id="pvHeader" style="text-align:${alignment}; margin-bottom:8px; padding-bottom:6px; border-bottom:1px ${dividerStyle === 'solid' ? 'solid' : dividerStyle === 'dotted' ? 'dotted' : 'dashed'} #999;">
            <div style="font-size:${headerSize}; font-weight:900; text-transform:uppercase; letter-spacing:1px; margin-bottom:2px;">MY STORE</div>
            <div style="font-size:${parseInt(fontSize) - 1}px; color:#555;">123 Main Street, City</div>
            <div style="font-size:${parseInt(fontSize) - 1}px; color:#555;">Tel: 09-123-456-789</div>
        </div>

        <!-- META INFO -->
        <div style="font-size:${parseInt(fontSize) - 1}px; margin-bottom:8px; color:#444; line-height:${lineSpacing};">
            <div>Voucher: <strong>SA-20240101</strong></div>
            ${showDateTime ? `<div>Date: <strong>${dateStr}</strong></div>` : ''}
            <div>Cashier: <strong>Admin</strong></div>
            <div>Customer: <strong>Walk-in</strong></div>
        </div>

        <!-- COLUMN HEADERS -->
        ${showColHdrs ? `
        <div style="display:flex; justify-content:space-between; font-size:${parseInt(fontSize)-1}px; font-weight:900; border-top:1px solid #ccc; border-bottom:1px solid #ccc; padding:3px 0; margin-bottom:4px;">
            <span style="flex:2;">Item</span>
            <span style="flex:1; text-align:right;">Disc</span>
            <span style="flex:1; text-align:right;">Total</span>
        </div>` : `<div style="border-top:1px solid #ddd; margin-bottom:4px; margin-top:2px;"></div>`}

        <!-- ITEMS -->
        <div style="margin-bottom:4px;">
            <div style="font-size:${fontSize}; font-weight:${isBold ? '700' : '500'};">Coca Cola 330ml</div>
            <div style="display:flex; justify-content:space-between; font-size:${parseInt(fontSize)-1}px; color:#333;">
                <span style="flex:2;">2 x 500</span><span style="flex:1; text-align:right;"></span><span style="flex:1; text-align:right;">1,000</span>
            </div>
            <div style="font-size:${fontSize}; font-weight:${isBold ? '700' : '500'}; margin-top:3px;">Mineral Water</div>
            <div style="display:flex; justify-content:space-between; font-size:${parseInt(fontSize)-1}px; color:#333;">
                <span style="flex:2;">3 x 200</span><span style="flex:1; text-align:right;">-50</span><span style="flex:1; text-align:right;">550</span>
            </div>
            <div style="font-size:${fontSize}; font-weight:${isBold ? '700' : '500'}; margin-top:3px;">Snack Pack</div>
            <div style="display:flex; justify-content:space-between; font-size:${parseInt(fontSize)-1}px; color:#333;">
                <span style="flex:2;">1 x 800</span><span style="flex:1; text-align:right;"></span><span style="flex:1; text-align:right;">800</span>
            </div>
        </div>

        ${divHtml}

        <!-- SUBTOTALS -->
        ${showSubtotal ? `
        <div style="display:flex; justify-content:space-between; font-size:${parseInt(fontSize)-1}px; margin-bottom:2px;">
            <span>Subtotal:</span><span>2,350</span>
        </div>` : ''}
        <div style="display:flex; justify-content:space-between; font-size:${parseInt(fontSize)-1}px; margin-bottom:2px;">
            <span>Discount:</span><span>-50</span>
        </div>

        ${divHtml}

        <!-- TOTAL -->
        <div style="display:flex; justify-content:space-between; font-weight:900; font-size:${parseInt(fontSize)+1}px; margin-bottom:4px;">
            <span>GRAND TOTAL:</span><span>2,300</span>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:${parseInt(fontSize)-1}px; margin-bottom:2px;">
            <span>Paid:</span><span>3,000</span>
        </div>
        ${showChange ? `
        <div style="display:flex; justify-content:space-between; font-size:${parseInt(fontSize)-1}px; margin-bottom:2px;">
            <span>Change:</span><span>700</span>
        </div>` : ''}
        ${showPayMethod ? `<div style="font-size:${parseInt(fontSize)-1}px; margin-top:4px; color:#555;">Method: Cash</div>` : ''}

        <!-- FOOTER -->
        <div style="border-top:1px solid #999; margin: 8px 0 4px;"></div>
        <div style="text-align:center; font-size:${parseInt(fontSize)-1}px; color:#444; line-height:1.5;">
            😊 Thank you for your business! 😊
        </div>

        <!-- BARCODE -->
        ${showBarcode ? `
        <div style="text-align:center; margin-top:8px;">
            <div style="font-family:'Courier New',monospace; font-size:8px; letter-spacing:3px; border:1px solid #ccc; padding:4px 8px; display:inline-block; background:#f9f9f9;">
                ||| SA-20240101 |||
            </div>
            <div style="font-size:7px; margin-top:2px; color:#888;">SA-20240101</div>
        </div>` : ''}

        <!-- CUT SPACE -->
        ${showCutSpace ? `
        <div style="height:14px; margin-top:4px; border-top:1px dotted #ddd; position:relative;">
            <span style="position:absolute; right:0; top:2px; font-size:7px; color:#bbb;">✂ cut</span>
        </div>` : ''}
    `;

    // Update badge and label
    const badge = $('previewWidthBadge');
    const label = $('pvWidthLabel');
    const wLabels = { '58mm': '58mm', '80mm': '80mm', 'A4': 'A4' };
    if (badge) badge.textContent = wLabels[paperWidth] || paperWidth;
    if (label) label.textContent = `Paper: ${paperWidth} • Font: ${fontSize} • ${fontFamily.split(',')[0].replace(/'/g, '')}`;
}

// ── Printer form save ─────────────────────────────────────────────────────────
const printerFormEl = document.getElementById('printerForm');
if (printerFormEl) {
    printerFormEl.addEventListener('submit', (e) => {
        e.preventDefault();
        const g = id => {
            const el = document.getElementById(id);
            if (!el) return null;
            return el.type === 'checkbox' ? (el.checked ? 'true' : 'false') : el.value;
        };

        localStorage.setItem(PRINTER_KEYS.paperWidth,     g('printerPaperWidth')     || '80mm');
        localStorage.setItem(PRINTER_KEYS.fontSize,       g('printerFontSize')        || '11px');
        localStorage.setItem(PRINTER_KEYS.headerSize,     g('printerHeaderSize')      || '14px');
        localStorage.setItem(PRINTER_KEYS.fontFamily,     g('printerFontFamily')      || 'Arial, sans-serif');
        localStorage.setItem(PRINTER_KEYS.marginTop,      g('printerMarginTop')       || '2mm');
        localStorage.setItem(PRINTER_KEYS.padding,        g('printerPadding')         || '5mm');
        localStorage.setItem(PRINTER_KEYS.lineSpacing,    g('printerLineSpacing')     || '1.3');
        localStorage.setItem(PRINTER_KEYS.alignment,      g('printerAlignment')       || 'center');
        localStorage.setItem(PRINTER_KEYS.divider,        g('printerDivider')         || 'dashed');
        localStorage.setItem(PRINTER_KEYS.copies,         g('printerCopies')          || '1');
        localStorage.setItem(PRINTER_KEYS.boldText,       g('printerBoldText'));
        localStorage.setItem(PRINTER_KEYS.cutSpace,       g('printerCutSpace'));
        localStorage.setItem(PRINTER_KEYS.showBarcode,    g('printerShowBarcode'));
        localStorage.setItem(PRINTER_KEYS.showDateTime,   g('printerShowDateTime'));
        localStorage.setItem(PRINTER_KEYS.showSubtotal,   g('printerShowSubtotal'));
        localStorage.setItem(PRINTER_KEYS.showChange,     g('printerShowChange'));
        localStorage.setItem(PRINTER_KEYS.showPayMethod,  g('printerShowPayMethod'));
        localStorage.setItem(PRINTER_KEYS.showColHeaders, g('printerShowColHeaders'));

        // Success feedback on button
        const btn = printerFormEl.querySelector('button[type="submit"]');
        const origHtml = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-check" style="margin-right:8px;"></i>Saved!';
        btn.style.background = 'linear-gradient(135deg, #10b981, #059669)';
        btn.style.boxShadow  = '0 4px 20px rgba(16,185,129,0.4)';
        setTimeout(() => {
            btn.innerHTML = origHtml;
            btn.style.background = '';
            btn.style.boxShadow  = '';
        }, 2500);

        console.log('[PrinterSettings] Saved:', {
            paper     : g('printerPaperWidth'),
            font      : g('printerFontSize'),
            fontFamily: g('printerFontFamily'),
            divider   : g('printerDivider'),
        });
    });
}

// ── Bluetooth Printer Pairing ─────────────────────────────────────────────────
function loadBluetoothPrinter() {
    var name = localStorage.getItem('bt_printer_name');
    var id = localStorage.getItem('bt_printer_id');
    var nameEl = document.getElementById('btPrinterName');
    var statusEl = document.getElementById('btPrinterStatus');
    var pairBtn = document.getElementById('btPairBtn');
    var unpairBtn = document.getElementById('btUnpairBtn');

    if (name && nameEl) {
        nameEl.textContent = name;
        nameEl.style.color = '#22d3ee';
        if (statusEl) statusEl.textContent = 'Paired and ready. Receipts will print via Bluetooth.';
        if (pairBtn) pairBtn.style.display = 'none';
        if (unpairBtn) unpairBtn.style.display = 'inline-block';
    }
}

window.pairBluetoothPrinter = async function () {
    if (!navigator.bluetooth) {
        alert('Web Bluetooth is not available on this device/browser. Use Chrome on Android.');
        return;
    }
    try {
        var device = await navigator.bluetooth.requestDevice({
            acceptAllDevices: true,
            optionalServices: ['00001101-0000-1000-8000-00805f9b34fb']
        });

        localStorage.setItem('bt_printer_name', device.name || 'Bluetooth Printer');
        localStorage.setItem('bt_printer_id', device.id);
        loadBluetoothPrinter();
    } catch (err) {
        if (err.message && err.message.indexOf('cancelled') === -1) {
            alert('Failed to pair: ' + err.message);
        }
    }
};

window.unpairBluetoothPrinter = function () {
    localStorage.removeItem('bt_printer_name');
    localStorage.removeItem('bt_printer_id');
    var nameEl = document.getElementById('btPrinterName');
    var statusEl = document.getElementById('btPrinterStatus');
    var pairBtn = document.getElementById('btPairBtn');
    var unpairBtn = document.getElementById('btUnpairBtn');
    if (nameEl) { nameEl.textContent = 'No printer paired'; nameEl.style.color = ''; }
    if (statusEl) statusEl.textContent = 'Click "Pair Printer" to connect a Bluetooth thermal printer';
    if (pairBtn) pairBtn.style.display = 'inline-block';
    if (unpairBtn) unpairBtn.style.display = 'none';
};
