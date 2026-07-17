const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://jjjdzpmxyifubbnvktwn.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpqamR6cG14eWlmdWJibnZrdHduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA2MjY5MDYsImV4cCI6MjA4NjIwMjkwNn0.cz1ejFGDNHnSSCLU7n5lg59WZVchqT4JpfHfuXy0Rpg';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function testFilters() {
    console.log('Testing Dashboard Filters...');

    // 1. Total Transactions count
    const { count: totalTrans, error: e1 } = await supabase
        .from('transactions')
        .select('*', { count: 'exact', head: true });
    
    console.log(`Total Transactions in DB: ${totalTrans}`);

    // 2. Test Warehouse Filter
    const { data: warehouses } = await supabase.from('warehouses').select('id, name').limit(1);
    if (warehouses && warehouses.length > 0) {
        const wId = warehouses[0].id;
        const wName = warehouses[0].name;
        const { count: wCount } = await supabase
            .from('transactions')
            .select('*', { count: 'exact', head: true })
            .eq('warehouse_id', wId);
        console.log(`Transactions for Warehouse "${wName}" (${wId}): ${wCount}`);
    } else {
        console.log('No warehouses found to test filter.');
    }

    // 3. Test Date Filter
    const { data: latest } = await supabase.from('transactions').select('created_at').order('created_at', { ascending: false }).limit(1);
    if (latest && latest.length > 0) {
        const date = latest[0].created_at;
        const { count: dCount } = await supabase
            .from('transactions')
            .select('*', { count: 'exact', head: true })
            .gte('created_at', date);
        console.log(`Transactions on or after ${date}: ${dCount}`);
    }
}

testFilters();
