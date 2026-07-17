// Supabase Configuration
// Using var for legacy browser compatibility
var SUPABASE_URL = 'https://jdbeowjukqbfnpijbdmn.supabase.co';
var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpkYmVvd2p1a3FiZm5waWpiZG1uIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ5Mzc5OTUsImV4cCI6MjA5MDUxMzk5NX0.Fbl4GzdGcIUM2w2BVVFJMwHVifQ5fQw1sAEzW7QJ5Pg';

// App Configuration
var APP_CONFIG = {
    name: 'POS System',
    roles: {
        ADMIN: 'admin',
        CASHIER: 'cashier',
        MANAGER: 'manager'
    },
    routes: {
        admin: 'admin-dashboard.html',
        cashier: 'pos.html',
        manager: 'admin-dashboard.html'
    }
};
