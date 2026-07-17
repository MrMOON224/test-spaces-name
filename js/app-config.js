/**
 * Centralized Application Configuration
 * Handled as a singleton window.AppConfig
 */

window.AppConfig = {
    settings: {},
    isLoaded: false,

    // Default values for critical fields
    defaults: {
        store_name: 'POS System',
        sales_prefix: 'SA',
        purchase_prefix: 'PU',
        sales_return_prefix: 'SR',
        purchase_return_prefix: 'PR',
        expense_prefix: 'EX',
        default_currency: 'Ks',
        language: 'en'
    },

    /**
     * Initialize settings from Supabase
     */
    async init(force = false) {
        if (this.isLoaded && !force) return;

        // Ensure we have the database client
        if (!this.db) {
            this.db = window.supabase || window.supabaseClient;
        }

        if (!this.db) {
            console.error('[AppConfig] Supabase client not found. Postponing initialization.');
            return;
        }

        try {
            console.log('[AppConfig] Initializing settings...');
            const { data: allData, error } = await this.db.from('settings')
                .select('*')
                .order('updated_at', { ascending: false })
                .limit(1);

            if (error) {
                console.error("AppConfig Init Error:", error);
                return;
            }

            if (allData && allData.length > 0) {
                this.settings = allData[0];
                console.log('[AppConfig] Settings loaded successfully:', this.settings);
            } else {
                this.settings = {}; // Fallback to empty object if no rows exist
                console.warn('[AppConfig] No settings found in database, using defaults.');
            }

            this.isLoaded = true;
            this.applyToUI();

            // Dispatch event for components waiting for config
            window.dispatchEvent(new CustomEvent('appConfigReady', { detail: this.settings }));

            return this.settings;
        } catch (e) {
            console.error('[AppConfig] Failed to load settings:', e);
            this.isLoaded = true; // Mark as loaded anyway to prevent infinite retry loops
        }
    },

    /**
     * Force reload settings from the database
     */
    async reload() {
        this.isLoaded = false;
        return await this.init(true);
    },

    /**
     * Get a setting with a fallback
     */
    get(key, fallback = null) {
        if (this.settings && this.settings[key] !== undefined && this.settings[key] !== null && this.settings[key] !== '') {
            return this.settings[key];
        }
        return fallback || this.defaults[key] || '';
    },

    /**
     * Format Date
     */
    formatDate(d) {
        if (!d) return '-';
        const dt = new Date(d);
        if (isNaN(dt.getTime())) return d;
        const format = this.get('date_format', 'YYYY-MM-DD') || 'YYYY-MM-DD';

        const day = String(dt.getDate()).padStart(2, '0');
        const monthStr = dt.toLocaleString('en-US', { month: 'short' });
        const monthNum = String(dt.getMonth() + 1).padStart(2, '0');
        const year = String(dt.getFullYear());

        if (format === 'DD-MM-YYYY') return `${day}-${monthNum}-${year}`;
        if (format === 'MM-DD-YYYY') return `${monthNum}-${day}-${year}`;
        if (format === 'DD-MMM-YYYY') return `${day}-${monthStr}-${year}`;
        return `${year}-${monthNum}-${day}`;
    },

    /**
     * Convert Date to local YYYY-MM-DD string
     * Used for database queries and form inputs
     */
    toLocalYMD(date) {
        const d = date ? new Date(date) : new Date();
        if (isNaN(d.getTime())) return '';
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    },

    /**
     * Format Currency
     */
    formatCurrency(n) {
        let cur = this.get('default_currency', 'Ks');
        let val = Math.round(Number(n || 0)).toLocaleString();
        if (this.get('currency_icon_right', false)) {
            return val + ' ' + cur;
        }
        return val + ' ' + cur;
    },

    /**
     * Automatically populate UI elements with [data-config] attributes
     */
    applyToUI() {
        const elements = document.querySelectorAll('[data-config]');
        elements.forEach(el => {
            const key = el.getAttribute('data-config');
            const value = this.get(key);

            if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
                el.value = value;
            } else {
                el.innerText = value;
            }
        });
    }
};

// Initialize once Supabase client is available
if (window.supabase) {
    window.AppConfig.init();
} else {
    window.addEventListener('supabaseClientReady', () => {
        window.AppConfig.init();
    });
}
