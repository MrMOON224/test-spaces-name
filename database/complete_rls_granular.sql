-- ==============================================================================
-- Migration: Complete Granular RLS Policies
-- This script replaces permissive policies with role-based CRUD checks.
-- ==============================================================================

-- 1. CLEANUP: Drop permissive policies
DO $$ 
BEGIN
    -- Transactions
    DROP POLICY IF EXISTS "Enable select for everyone" ON public.transactions;
    DROP POLICY IF EXISTS "Enable insert for authenticated users only" ON public.transactions;
    DROP POLICY IF EXISTS "Authenticated users can create transactions" ON public.transactions;
    DROP POLICY IF EXISTS "Allow authenticated users to delete transactions" ON public.transactions;
    DROP POLICY IF EXISTS "Users can read all transactions" ON public.transactions;

    -- Transaction Items
    DROP POLICY IF EXISTS "Enable select for everyone" ON public.transaction_items;
    DROP POLICY IF EXISTS "Authenticated users can create transaction items" ON public.transaction_items;
    DROP POLICY IF EXISTS "Allow authenticated users to delete transaction_items" ON public.transaction_items;

    -- Purchases
    DROP POLICY IF EXISTS "Enable select for everyone" ON public.purchases;
    DROP POLICY IF EXISTS "Enable write for authenticated users" ON public.purchases;

    -- Purchase Items
    DROP POLICY IF EXISTS "Enable select for everyone" ON public.purchase_items;
    DROP POLICY IF EXISTS "Enable write for authenticated users" ON public.purchase_items;

    -- Settings & Config
    DROP POLICY IF EXISTS "Allow all for authenticated users on settings" ON public.settings;
    DROP POLICY IF EXISTS "Allow all for authenticated users on api_settings" ON public.api_settings;
    DROP POLICY IF EXISTS "Allow all for authenticated users on sms_templates" ON public.sms_templates;
    DROP POLICY IF EXISTS "Allow all for authenticated users on email_templates" ON public.email_templates;
    DROP POLICY IF EXISTS "Allow all for authenticated users on payment_methods" ON public.payment_methods;
    DROP POLICY IF EXISTS "Allow all for authenticated users on transaction_payments" ON public.transaction_payments;
    DROP POLICY IF EXISTS "Allow all for authenticated users on purchase_payments" ON public.purchase_payments;

EXCEPTION WHEN OTHERS THEN 
    -- Ignore if policies don't exist
END $$;

-- ==============================================================================
-- 2. TRANSACTIONS
-- ==============================================================================
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "RLS: Select Transactions" ON public.transactions FOR SELECT USING (has_permission('Manage Transactions'));
CREATE POLICY "RLS: Insert Transactions" ON public.transactions FOR INSERT WITH CHECK (has_permission('Create Transactions'));
CREATE POLICY "RLS: Update Transactions" ON public.transactions FOR UPDATE USING (has_permission('Edit Transactions'));
CREATE POLICY "RLS: Delete Transactions" ON public.transactions FOR DELETE USING (has_permission('Delete Transactions'));

ALTER TABLE public.transaction_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "RLS: Select Transaction Items" ON public.transaction_items FOR SELECT USING (has_permission('Manage Transactions'));
CREATE POLICY "RLS: Insert Transaction Items" ON public.transaction_items FOR INSERT WITH CHECK (has_permission('Create Transactions'));
CREATE POLICY "RLS: Update Transaction Items" ON public.transaction_items FOR UPDATE USING (has_permission('Edit Transactions'));
CREATE POLICY "RLS: Delete Transaction Items" ON public.transaction_items FOR DELETE USING (has_permission('Delete Transactions'));

ALTER TABLE public.transaction_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "RLS: Select Transaction Payments" ON public.transaction_payments FOR SELECT USING (has_permission('Manage Transactions'));
CREATE POLICY "RLS: Insert Transaction Payments" ON public.transaction_payments FOR INSERT WITH CHECK (has_permission('Create Transactions'));
CREATE POLICY "RLS: Update Transaction Payments" ON public.transaction_payments FOR UPDATE USING (has_permission('Edit Transactions'));
CREATE POLICY "RLS: Delete Transaction Payments" ON public.transaction_payments FOR DELETE USING (has_permission('Delete Transactions'));

-- ==============================================================================
-- 3. PURCHASES
-- ==============================================================================
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
CREATE POLICY "RLS: Select Purchases" ON public.purchases FOR SELECT USING (has_permission('Manage Purchases'));
CREATE POLICY "RLS: Insert Purchases" ON public.purchases FOR INSERT WITH CHECK (has_permission('Create Purchases'));
CREATE POLICY "RLS: Update Purchases" ON public.purchases FOR UPDATE USING (has_permission('Edit Purchases'));
CREATE POLICY "RLS: Delete Purchases" ON public.purchases FOR DELETE USING (has_permission('Delete Purchases'));

ALTER TABLE public.purchase_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "RLS: Select Purchase Items" ON public.purchase_items FOR SELECT USING (has_permission('Manage Purchases'));
CREATE POLICY "RLS: Insert Purchase Items" ON public.purchase_items FOR INSERT WITH CHECK (has_permission('Create Purchases'));
CREATE POLICY "RLS: Update Purchase Items" ON public.purchase_items FOR UPDATE USING (has_permission('Edit Purchases'));
CREATE POLICY "RLS: Delete Purchase Items" ON public.purchase_items FOR DELETE USING (has_permission('Delete Purchases'));

ALTER TABLE public.purchase_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "RLS: Select Purchase Payments" ON public.purchase_payments FOR SELECT USING (has_permission('Manage Purchases'));
CREATE POLICY "RLS: Insert Purchase Payments" ON public.purchase_payments FOR INSERT WITH CHECK (has_permission('Create Purchases'));
CREATE POLICY "RLS: Update Purchase Payments" ON public.purchase_payments FOR UPDATE USING (has_permission('Edit Purchases'));
CREATE POLICY "RLS: Delete Purchase Payments" ON public.purchase_payments FOR DELETE USING (has_permission('Delete Purchases'));

-- ==============================================================================
-- 4. BRANDS, UNITS, WAREHOUSES, CATEGORIES (Meta-data)
-- ==============================================================================
-- BRANDS
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
CREATE POLICY "RLS: Select Brands" ON public.brands FOR SELECT USING (has_permission('Manage Brands'));
CREATE POLICY "RLS: Insert Brands" ON public.brands FOR INSERT WITH CHECK (has_permission('Create Brands'));
CREATE POLICY "RLS: Update Brands" ON public.brands FOR UPDATE USING (has_permission('Edit Brands'));
CREATE POLICY "RLS: Delete Brands" ON public.brands FOR DELETE USING (has_permission('Delete Brands'));

-- UNITS
ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;
CREATE POLICY "RLS: Select Units" ON public.units FOR SELECT USING (has_permission('Manage Units'));
CREATE POLICY "RLS: Insert Units" ON public.units FOR INSERT WITH CHECK (has_permission('Create Units'));
CREATE POLICY "RLS: Update Units" ON public.units FOR UPDATE USING (has_permission('Edit Units'));
CREATE POLICY "RLS: Delete Units" ON public.units FOR DELETE USING (has_permission('Delete Units'));

-- WAREHOUSES
ALTER TABLE public.warehouses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "RLS: Select Warehouses" ON public.warehouses FOR SELECT USING (has_permission('Manage Warehouses'));
CREATE POLICY "RLS: Insert Warehouses" ON public.warehouses FOR INSERT WITH CHECK (has_permission('Create Warehouses'));
CREATE POLICY "RLS: Update Warehouses" ON public.warehouses FOR UPDATE USING (has_permission('Edit Warehouses'));
CREATE POLICY "RLS: Delete Warehouses" ON public.warehouses FOR DELETE USING (has_permission('Delete Warehouses'));

-- EXPENSE CATEGORIES
ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "RLS: Select Expense Categories" ON public.expense_categories FOR SELECT USING (has_permission('Manage Expense Categories'));
CREATE POLICY "RLS: Insert Expense Categories" ON public.expense_categories FOR INSERT WITH CHECK (has_permission('Create Expense Categories'));
CREATE POLICY "RLS: Update Expense Categories" ON public.expense_categories FOR UPDATE USING (has_permission('Edit Expense Categories'));
CREATE POLICY "RLS: Delete Expense Categories" ON public.expense_categories FOR DELETE USING (has_permission('Delete Expense Categories'));

-- ==============================================================================
-- 5. SETTINGS & ADMIN ONLY TABLES
-- ==============================================================================
-- SETTINGS
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "RLS: Admin Manage Settings" ON public.settings FOR ALL USING (has_permission('Manage Settings'));

-- API SETTINGS (Strict)
ALTER TABLE public.api_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "RLS: Admin Manage API Settings" ON public.api_settings FOR ALL USING (has_permission('Manage Settings'));

-- TEMPLATES
ALTER TABLE public.sms_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "RLS: Admin Manage SMS Templates" ON public.sms_templates FOR ALL USING (has_permission('Manage Settings'));

ALTER TABLE public.email_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "RLS: Admin Manage Email Templates" ON public.email_templates FOR ALL USING (has_permission('Manage Settings'));

-- USERS & ROLES
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "RLS: Admin Manage User Roles" ON public.user_roles FOR ALL USING (has_permission('Manage Users'));

ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "RLS: Admin Manage Roles" ON public.roles FOR ALL USING (has_permission('Manage Roles'));

-- ==============================================================================
-- 6. SPECIAL: PUBLIC READ TABLES (Optional, Adjust as needed)
-- ==============================================================================
-- Payment Methods should probably be viewable by anyone authenticated for frontend dropdowns
ALTER TABLE public.payment_methods ENABLE ROW LEVEL SECURITY;
CREATE POLICY "RLS: Select Payment Methods" ON public.payment_methods FOR SELECT TO authenticated USING (true);
CREATE POLICY "RLS: Admin Manage Payment Methods" ON public.payment_methods FOR ALL USING (has_permission('Manage Settings'));
