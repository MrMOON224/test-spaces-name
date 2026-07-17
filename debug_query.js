const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://jjjdzpmxyifubbnvktwn.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpqamR6cG14eWlmdWJibnZrdHduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA2MjY5MDYsImV4cCI6MjA4NjIwMjkwNn0.cz1ejFGDNHnSSCLU7n5lg59WZVchqT4JpfHfuXy0Rpg';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function diagnose() {
  // Get transactions for a customer — replace the customer_id below
  const customerId = 'REPLACE_WITH_CUSTOMER_ID'; // ← ask user to paste
  
  const { data: txs } = await supabase
    .from('transactions')
    .select('id, total_amount, paid_amount, customer_id, customer_name, voucher_no')
    .eq('customer_id', customerId);

  console.log('=== TRANSACTIONS ===');
  txs.forEach(t => {
    console.log(`ID:${t.id} VOUCHER:${t.voucher_no} TOTAL:${t.total_amount} PAID:${t.paid_amount} REMAIN:${Number(t.total_amount)-Number(t.paid_amount)} CUST:${t.customer_id}`);
  });

  // Get their payments
  const ids = txs.map(t => t.id);
  const { data: pays } = await supabase
    .from('transaction_payments')
    .select('transaction_id, amount, source, note')
    .in('transaction_id', ids);

  console.log('\n=== PAYMENTS ===');
  (pays || []).forEach(p => {
    console.log(`TX:${p.transaction_id} AMOUNT:${p.amount} SOURCE:${p.source} NOTE:${p.note}`);
  });
}

diagnose().catch(console.error);
