/**
 * ReceiptPrinter Helper
 * Contains the "chunk" (template) and printing logic for the POS.
 */
const ReceiptPrinter = {
    /**
     * Generates a "chunk" of HTML representing the receipt.
     * @param {Object} data Transaction data from the POS
     * @returns {string} HTML string
     */
    getReceiptChunk(data) {
        const {
            voucher_no,
            customer_name,
            cashier,
            subtotal,
            total,
            paid_amount,
            discount_amount,
            tax_amount,
            shipping_amount,
            payment_method,
            items
        } = data;

        // Fetch settings from AppConfig
        const config = window.AppConfig || { get: (k, d) => d };
        const storeName = data.customStoreName || config.get('store_name', 'PRO GLASS POS');
        const showCustomer = config.get('show_customer') !== false;
        const showAddress = config.get('show_address') !== false;
        const showPhone = config.get('show_phone') !== false;
        const showTaxDisc = config.get('show_tax_discount') !== false;
        const receiptNote = config.get('receipt_note', 'Thank You for Your Business!');
        const storeAddress = data.customAddress || config.get('store_address', '');
        const storePhone = data.customPhone || config.get('store_phone', '');
        const storeLogo = config.get('store_logo', null);
        const showLogo = config.get('show_logo_payment', false);

        // Determine Voucher Title (Sale vs Sale Return)
        let voucherTitle = config.get('sale_voucher_title', 'SALE VOUCHER');
        if (data.status === 'refunded' || data.status === 'cancelled') {
            voucherTitle = config.get('sr_voucher_title', 'SALE RETURN VOUCHER');
        }

        const dateStr = new Date().toLocaleString();
        const changeAmt = Math.max(0, (paid_amount || 0) - (total || 0));

        let itemsHtml = items.map(item => {
            const qty = (item.selectedUnit === 'box') ? (item.qty * (item.pcs_per_box || 1)) : item.qty;
            const lineTotal = (qty * item.price) - (item.disc || 0);
            return `
                <tr>
                    <td colspan="3">${item.name}</td>
                </tr>
                <tr>
                    <td>${qty} x ${item.price.toLocaleString()}</td>
                    <td style="text-align: right;">${(item.disc || 0) > 0 ? '-' + item.disc.toLocaleString() : ''}</td>
                    <td style="text-align: right;">${lineTotal.toLocaleString()}</td>
                </tr>
            `;
        }).join('');

        return `
            <div id="receipt-content">
                <div class="receipt-header">
                    ${showLogo && storeLogo ? `<img src="${storeLogo}" style="max-width: 80px; margin: 0 auto 10px; display: block; filter: grayscale(1);">` : ''}
                    <div class="receipt-title">${storeName}</div>
                    <div style="font-size: 13px; font-weight: 900; text-align: center; margin: 4px 0; text-transform: uppercase;">${voucherTitle}</div>
                    <div class="receipt-info" style="display: flex; justify-content: space-between;">
                        <div style="text-align: left;">
                            ${showAddress && storeAddress ? `<div>${storeAddress}</div>` : ''}
                            ${showPhone && storePhone ? `<div>Tel: ${storePhone}</div>` : ''}
                            <div style="margin-top: 8px;">
                                ${cashier ? `Cashier: ${cashier}<br>` : ''}
                                ${showCustomer ? `Customer: ${customer_name || 'Walk-in'}` : ''}
                            </div>
                        </div>
                        <div style="text-align: right;">
                            Voucher: ${voucher_no}<br>
                            Date: ${dateStr}<br>
                            <div style="margin-top: 8px;">
                                Method: ${payment_method || 'Cash'}
                            </div>
                        </div>
                    </div>
                </div>

                    <table class="receipt-table">
                        <thead>
                            <tr>
                                <th width="45%">Item</th>
                                <th width="20%" style="text-align: right;">Disc</th>
                                <th width="35%" style="text-align: right;">Total</th>
                            </tr>
                        </thead>
                    <tbody>
                        ${itemsHtml}
                    </tbody>
                </table>

                <div class="receipt-totals">
                    <div class="receipt-row">
                        <span>Subtotal:</span>
                        <span>${subtotal.toLocaleString()}</span>
                    </div>
                    ${showTaxDisc && (discount_amount || 0) > 0 ? `
                    <div class="receipt-row">
                        <span>Discount:</span>
                        <span>-${discount_amount.toLocaleString()}</span>
                    </div>` : ''}
                    ${showTaxDisc && (tax_amount || 0) > 0 ? `
                    <div class="receipt-row">
                        <span>Tax:</span>
                        <span>${tax_amount.toLocaleString()}</span>
                    </div>` : ''}
                    ${(shipping_amount || 0) > 0 ? `
                    <div class="receipt-row">
                        <span>Shipping:</span>
                        <span>${shipping_amount.toLocaleString()}</span>
                    </div>` : ''}
                    <div class="dashed-line"></div>
                    <div class="receipt-row bold">
                        <span>GRAND TOTAL:</span>
                        <span>${total.toLocaleString()}</span>
                    </div>
                    <div class="receipt-row">
                        <span>Paid:</span>
                        <span>${paid_amount.toLocaleString()}</span>
                    </div>
                    <div class="receipt-row">
                        <span>Change:</span>
                        <span>${changeAmt.toLocaleString()}</span>
                    </div>
                </div>

                <div class="receipt-footer">
                    <p style="white-space: pre-line;">${receiptNote}</p>
                </div>
            </div>
        `;
    },

    /**
     * Build ESC/POS raw bytes for a receipt
     */
    buildESCPOS(data) {
        const config = window.AppConfig || { get: (k, d) => d };
        const storeName = data.customStoreName || config.get('store_name', 'PRO GLASS POS');
        const storeAddress = data.customAddress || config.get('store_address', '');
        const storePhone = data.customPhone || config.get('store_phone', '');
        const receiptNote = config.get('receipt_note', 'Thank You for Your Business!');
        const showCustomer = config.get('show_customer') !== false;
        const showAddress = config.get('show_address') !== false;
        const showPhone = config.get('show_phone') !== false;
        const showTaxDisc = config.get('show_tax_discount') !== false;
        const pBold = localStorage.getItem('printer_bold_text');
        const bold = pBold !== 'false';

        const {
            voucher_no,
            customer_name,
            cashier,
            subtotal,
            total,
            paid_amount,
            discount_amount,
            tax_amount,
            shipping_amount,
            payment_method,
            items,
            status
        } = data;

        let voucherTitle = config.get('sale_voucher_title', 'SALE VOUCHER');
        if (status === 'refunded' || status === 'cancelled') {
            voucherTitle = config.get('sr_voucher_title', 'SALE RETURN VOUCHER');
        }

        const dateStr = new Date().toLocaleString();
        const changeAmt = Math.max(0, (paid_amount || 0) - (total || 0));

        // ESC/POS helpers
        function esc() { return 0x1B; }
        function gs() { return 0x1D; }
        function init() { return [esc(), 0x40]; }
        function center() { return [esc(), 0x61, 0x01]; }
        function left() { return [esc(), 0x61, 0x00]; }
        function boldOn() { return [esc(), 0x45, 0x01]; }
        function boldOff() { return [esc(), 0x45, 0x00]; }
        function doubleH() { return [esc(), 0x21, 0x10]; }
        function normalSize() { return [esc(), 0x21, 0x00]; }
        function feed(n) { return [esc(), 0x64, n]; }
        function cut() { return [gs(), 0x56, 0x00]; }
        function text(str) { var arr = []; for (var i = 0; i < str.length; i++) { var c = str.charCodeAt(i); if (c < 128) arr.push(c); else arr.push(32); } return arr; }
        function line(str) { return text(str + '\n'); }

        function padRight(str, len) { while (str.length < len) str += ' '; return str; }
        function padLeft(str, len) { while (str.length < len) str = ' ' + str; return str; }
        function truncate(str, max) { return str.length > max ? str.substring(0, max - 1) + '.' : str; }

        const lineW = 42;
        let bytes = [];

        // Initialize
        bytes.push.apply(bytes, init());
        bytes.push.apply(bytes, feed(2));

        // Store name (center, double height)
        bytes.push.apply(bytes, center());
        bytes.push.apply(bytes, doubleH());
        bytes.push.apply(bytes, boldOn());
        bytes.push.apply(bytes, line(storeName.substring(0, 32)));
        bytes.push.apply(bytes, boldOff());
        bytes.push.apply(bytes, normalSize());

        // Address & phone
        if (showAddress && storeAddress) bytes.push.apply(bytes, line(storeAddress.substring(0, lineW)));
        if (showPhone && storePhone) bytes.push.apply(bytes, line('Tel: ' + storePhone.substring(0, lineW - 5)));

        // Divider
        bytes.push.apply(bytes, line(''.padEnd(lineW, '-')));

        // Voucher title (center)
        bytes.push.apply(bytes, center());
        bytes.push.apply(bytes, boldOn());
        bytes.push.apply(bytes, line(voucherTitle));
        bytes.push.apply(bytes, boldOff());

        // Voucher info
        bytes.push.apply(bytes, left());
        bytes.push.apply(bytes, line('Voucher: ' + voucher_no));
        bytes.push.apply(bytes, line('Date: ' + dateStr));
        if (cashier) bytes.push.apply(bytes, line('Cashier: ' + cashier));
        if (showCustomer) bytes.push.apply(bytes, line('Customer: ' + (customer_name || 'Walk-in')));
        bytes.push.apply(bytes, line('Method: ' + (payment_method || 'Cash')));

        // Divider
        bytes.push.apply(bytes, line(''.padEnd(lineW, '-')));

        // Header row
        bytes.push.apply(bytes, boldOn());
        bytes.push.apply(bytes, line(padRight('Item', 20) + ' ' + padLeft('Qty', 5) + ' ' + padLeft('Price', 8) + ' ' + padLeft('Total', 8)));
        bytes.push.apply(bytes, boldOff());

        // Items
        (items || []).forEach(function (item) {
            const qty = (item.selectedUnit === 'box') ? (item.qty * (item.pcs_per_box || 1)) : item.qty;
            const lineTotal = (qty * item.price) - (item.disc || 0);
            const name = truncate(item.name || 'Item', 18);
            const qtyStr = String(qty);
            const priceStr = String(Math.round(item.price));
            const totalStr = String(Math.round(lineTotal));
            bytes.push.apply(bytes, line(padRight(name, 20) + ' ' + padLeft(qtyStr, 5) + ' ' + padLeft(priceStr, 8) + ' ' + padLeft(totalStr, 8)));
        });

        // Divider
        bytes.push.apply(bytes, line(''.padEnd(lineW, '-')));

        // Totals
        bytes.push.apply(bytes, boldOn());
        bytes.push.apply(bytes, line(padRight('GRAND TOTAL:', 28) + padLeft(Math.round(total).toLocaleString(), 14)));
        bytes.push.apply(bytes, boldOff());
        bytes.push.apply(bytes, line(padRight('Subtotal:', 28) + padLeft(Math.round(subtotal).toLocaleString(), 14)));
        if (showTaxDisc && (discount_amount || 0) > 0) {
            bytes.push.apply(bytes, line(padRight('Discount:', 28) + padLeft('-' + Math.round(discount_amount).toLocaleString(), 14)));
        }
        if (showTaxDisc && (tax_amount || 0) > 0) {
            bytes.push.apply(bytes, line(padRight('Tax:', 28) + padLeft(Math.round(tax_amount).toLocaleString(), 14)));
        }
        if ((shipping_amount || 0) > 0) {
            bytes.push.apply(bytes, line(padRight('Shipping:', 28) + padLeft(Math.round(shipping_amount).toLocaleString(), 14)));
        }
        bytes.push.apply(bytes, line(padRight('Paid:', 28) + padLeft(Math.round(paid_amount).toLocaleString(), 14)));
        bytes.push.apply(bytes, line(padRight('Change:', 28) + padLeft(Math.round(changeAmt).toLocaleString(), 14)));

        // Footer
        bytes.push.apply(bytes, feed(1));
        bytes.push.apply(bytes, line(''.padEnd(lineW, '-')));
        bytes.push.apply(bytes, center());
        bytes.push.apply(bytes, line(receiptNote));
        bytes.push.apply(bytes, feed(3));

        // Paper cut
        bytes.push.apply(bytes, cut());

        return new Uint8Array(bytes);
    },

    /**
     * Print via Web Bluetooth (direct ESC/POS to thermal printer)
     */
    async printBluetooth(data) {
        var self = this;
        // Fetch warehouse details
        var printData = Object.assign({}, data);
        if (data.warehouse_id && window.supabase) {
            try {
                var whRes = await window.supabase.from('warehouses')
                    .select('name, address, phone')
                    .eq('id', data.warehouse_id)
                    .single();
                if (whRes.data) {
                    printData.customStoreName = whRes.data.name;
                    printData.customAddress = whRes.data.address;
                    printData.customPhone = whRes.data.phone;
                }
            } catch (err) {
                console.warn('[ReceiptPrinter] Warehouse fetch error:', err);
            }
        }

        if (!navigator.bluetooth) {
            return self.print(printData);
        }

        try {
            var device = await navigator.bluetooth.requestDevice({
                acceptAllDevices: true,
                optionalServices: ['00001101-0000-1000-8000-00805f9b34fb']
            });

            if (device.name) localStorage.setItem('bt_printer_name', device.name);
            localStorage.setItem('bt_printer_id', device.id);

            var server = await device.gatt.connect();
            var service = await server.getPrimaryService('00001101-0000-1000-8000-00805f9b34fb');
            var characteristic = await service.getCharacteristic('00001101-0000-1000-8000-00805f9b34fb');

            var escposData = self.buildESCPOS(printData);
            await characteristic.writeValue(escposData);

            device.gatt.disconnect();
            return { success: true };
        } catch (err) {
            return self.print(printData);
        }
    },

    /**
     * Populates a hidden iframe and triggers printing.
     * This avoids disrupting the main window state (e.g., exiting fullscreen).
     * @param {Object} data Transaction data
     */
    async print(data) {
        // [MOD] Delegation Logic: If inside an iframe, delegate to the top window's printer
        // This keeps the print dialog associated with the window that owns the fullscreen state.
        if (window.top !== window && window.top.ReceiptPrinter) {
            console.log('[ReceiptPrinter] Delegating print to top-level window...');
            return window.top.ReceiptPrinter.print(data);
        }

        // Fetch Warehouse Details if ID is present
        let customStoreName = null;
        let customAddress = null;
        let customPhone = null;

        if (data.warehouse_id && window.supabase) {
            try {
                const { data: wh } = await window.supabase
                    .from('warehouses')
                    .select('name, address, phone')
                    .eq('id', data.warehouse_id)
                    .single();
                
                if (wh) {
                    customStoreName = wh.name;
                    customAddress = wh.address;
                    customPhone = wh.phone;
                }
            } catch (err) {
                console.warn('[ReceiptPrinter] Failed to fetch warehouse details:', err);
            }
        }

        const printData = {
            ...data,
            customStoreName,
            customAddress,
            customPhone
        };

        // Create an invisible (off-screen) iframe
        const frameId = 'receipt-print-frame';
        let frame = document.getElementById(frameId);
        if (frame) {
            frame.remove();
        }

        frame = document.createElement('iframe');
        frame.id = frameId;
        // [MOD] Android Optimization: Use off-screen instead of visibility:hidden
        // Browsers like Android Chrome or iPad Safari sometimes ignore prints from fully hidden elements.
        frame.style.cssText = 'position:fixed; left:-9999px; top:0; width:0; height:0; border:none; opacity:0; pointer-events:none;';
        frame.setAttribute('aria-hidden', 'true');
        document.body.appendChild(frame);

        const win = frame.contentWindow;
        win.document.write('<!DOCTYPE html><html><head><title>Receipt Print</title>');
        win.document.write('<link rel="stylesheet" href="css/receipt-print.css">');

        // ── Inject printer settings as CSS variables ────────────────────────
        const pWidth      = localStorage.getItem('printer_paper_width')   || '80mm';
        const pFont       = localStorage.getItem('printer_font_size')     || '11px';
        const pHeaderFont = localStorage.getItem('printer_header_size')   || '14px';
        const pFontFamily = localStorage.getItem('printer_font_family')   || "'Segoe UI', Arial, sans-serif";
        const pPad        = localStorage.getItem('printer_padding')       || '5mm';
        const pMTop       = localStorage.getItem('printer_margin_top')    || '0mm';
        const pLineH      = localStorage.getItem('printer_line_spacing')  || '1.3';
        const pAlign      = localStorage.getItem('printer_alignment')     || 'center';
        const pBold       = localStorage.getItem('printer_bold_text');
        const pCut        = localStorage.getItem('printer_cut_space');
        const fWeight     = pBold === 'false' ? '400' : '600';
        const pageSize    = pWidth === 'A4' ? 'A4' : pWidth + ' auto';

        win.document.write(`<style>
            :root {
                --receipt-width:       ${pWidth};
                --receipt-font-size:   ${pFont};
                --receipt-header-size: ${pHeaderFont};
                --receipt-font-family: ${pFontFamily};
                --receipt-padding:     ${pPad};
                --receipt-margin-top:  ${pMTop};
                --receipt-line-height: ${pLineH};
                --receipt-alignment:   ${pAlign};
                --receipt-font-weight: ${fWeight};
            }
            @page { size: ${pageSize}; margin: 0; }
        </style>`);
        // ── End printer settings injection ──────────────────────────────────

        win.document.write('</head><body>');
        // Wrap with receipt-container ID which our CSS targets
        win.document.write('<div id="receipt-container" style="display: block !important;">');
        win.document.write(this.getReceiptChunk(printData));
        // Add cut-space if enabled
        if (pCut !== 'false') {
            win.document.write('<div class="receipt-cut-space"></div>');
        }
        win.document.write('</div>');
        win.document.write('</body></html>');
        win.document.close();

        // Use a flag to track if we've already tried printing to avoid multiple triggers
        let printed = false;

        const doPrint = () => {
            if (printed) return;
            printed = true;
            
            // Allow some time for layout and styles to apply
            setTimeout(() => {
                win.focus();
                win.print();
                
                // Cleanup after a delay to ensure print dialog finished
                setTimeout(() => {
                    if (document.body.contains(frame)) {
                        document.body.removeChild(frame);
                    }
                }, 1000);
            }, 600);
        };

        // Listen for load event
        frame.onload = doPrint;
        
        // Fallback for cases where onload might not fire as expected with document.write
        setTimeout(doPrint, 2000);
    }

};
