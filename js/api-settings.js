// Use the centralized Supabase client from config.js + supabase-client.js
let db = null;
let settingsId = null;

function getDb() {
    if (db && db.from) return db;
    db = window.supabase || window.supabaseClient || (window.parent && window.parent.supabase);
    return db;
}

async function init() {
    if (window.location.search.includes('mode=embedded')) {
        document.body.classList.add('embedded');
    }
    db = getDb();
    if (!db || !db.from) {
        console.error('[api-settings] Supabase client not available');
        return;
    }
    await loadSettings();
}

async function loadSettings() {
    const { data } = await db.from('api_settings').select('*').limit(1).maybeSingle();
    if (data) {
        settingsId = data.id;
        document.getElementById('smsProvider').value = data.sms_provider || 'twilio';
        document.getElementById('smsApiKey').value = data.sms_api_key || '';
        document.getElementById('smsApiSecret').value = data.sms_api_secret || '';
        document.getElementById('smsSenderId').value = data.sms_sender_id || '';
        document.getElementById('paymentGateway').value = data.payment_gateway || 'stripe';
        document.getElementById('paymentPublicKey').value = data.payment_public_key || '';
        document.getElementById('paymentSecretKey').value = data.payment_secret_key || '';
        document.getElementById('webhookUrl').textContent = data.webhook_url || 'https://yourapp.com/api/webhook';
    }
}

document.getElementById('smsApiForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
        sms_provider: document.getElementById('smsProvider').value,
        sms_api_key: document.getElementById('smsApiKey').value,
        sms_api_secret: document.getElementById('smsApiSecret').value,
        sms_sender_id: document.getElementById('smsSenderId').value,
        updated_at: new Date().toISOString()
    };

    if (settingsId) {
        await db.from('api_settings').update(payload).eq('id', settingsId);
    } else {
        const { data } = await db.from('api_settings').insert(payload).select().single();
        settingsId = data.id;
    }
    alert('SMS API settings saved!');
});

document.getElementById('paymentApiForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
        payment_gateway: document.getElementById('paymentGateway').value,
        payment_public_key: document.getElementById('paymentPublicKey').value,
        payment_secret_key: document.getElementById('paymentSecretKey').value,
        updated_at: new Date().toISOString()
    };

    if (settingsId) {
        await db.from('api_settings').update(payload).eq('id', settingsId);
    } else {
        const { data } = await db.from('api_settings').insert(payload).select().single();
        settingsId = data.id;
    }
    alert('Payment API settings saved!');
});

function copyWebhook() {
    const url = document.getElementById('webhookUrl').textContent;
    navigator.clipboard.writeText(url);
    alert('Webhook URL copied!');
}

document.addEventListener('DOMContentLoaded', init);
