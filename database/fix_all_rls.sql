-- ==============================================================================
-- Migration: Add missing RLS policies to vulnerable tables
-- ==============================================================================

-- 1. Product-related tables
DO $$ BEGIN
    -- variation_types
    DROP POLICY IF EXISTS "RLS: Insert Variation Types" ON public.variation_types;
    DROP POLICY IF EXISTS "RLS: Update Variation Types" ON public.variation_types;
    DROP POLICY IF EXISTS "RLS: Delete Variation Types" ON public.variation_types;
    CREATE POLICY "RLS: Insert Variation Types" ON public.variation_types FOR INSERT WITH CHECK (has_permission('Create Products'));
    CREATE POLICY "RLS: Update Variation Types" ON public.variation_types FOR UPDATE USING (has_permission('Edit Products'));
    CREATE POLICY "RLS: Delete Variation Types" ON public.variation_types FOR DELETE USING (has_permission('Delete Products'));

    -- variation_options
    DROP POLICY IF EXISTS "RLS: Insert Variation Options" ON public.variation_options;
    DROP POLICY IF EXISTS "RLS: Update Variation Options" ON public.variation_options;
    DROP POLICY IF EXISTS "RLS: Delete Variation Options" ON public.variation_options;
    CREATE POLICY "RLS: Insert Variation Options" ON public.variation_options FOR INSERT WITH CHECK (has_permission('Create Products'));
    CREATE POLICY "RLS: Update Variation Options" ON public.variation_options FOR UPDATE USING (has_permission('Edit Products'));
    CREATE POLICY "RLS: Delete Variation Options" ON public.variation_options FOR DELETE USING (has_permission('Delete Products'));

    -- product_variations
    DROP POLICY IF EXISTS "RLS: Insert Product Variations" ON public.product_variations;
    DROP POLICY IF EXISTS "RLS: Update Product Variations" ON public.product_variations;
    DROP POLICY IF EXISTS "RLS: Delete Product Variations" ON public.product_variations;
    CREATE POLICY "RLS: Insert Product Variations" ON public.product_variations FOR INSERT WITH CHECK (has_permission('Create Products'));
    CREATE POLICY "RLS: Update Product Variations" ON public.product_variations FOR UPDATE USING (has_permission('Edit Products'));
    CREATE POLICY "RLS: Delete Product Variations" ON public.product_variations FOR DELETE USING (has_permission('Delete Products'));

    -- product_barcodes
    DROP POLICY IF EXISTS "RLS: Insert Product Barcodes" ON public.product_barcodes;
    DROP POLICY IF EXISTS "RLS: Update Product Barcodes" ON public.product_barcodes;
    DROP POLICY IF EXISTS "RLS: Delete Product Barcodes" ON public.product_barcodes;
    CREATE POLICY "RLS: Insert Product Barcodes" ON public.product_barcodes FOR INSERT WITH CHECK (has_permission('Create Products'));
    CREATE POLICY "RLS: Update Product Barcodes" ON public.product_barcodes FOR UPDATE USING (has_permission('Edit Products'));
    CREATE POLICY "RLS: Delete Product Barcodes" ON public.product_barcodes FOR DELETE USING (has_permission('Delete Products'));

    -- product_suppliers
    DROP POLICY IF EXISTS "RLS: Insert Product Suppliers" ON public.product_suppliers;
    DROP POLICY IF EXISTS "RLS: Update Product Suppliers" ON public.product_suppliers;
    DROP POLICY IF EXISTS "RLS: Delete Product Suppliers" ON public.product_suppliers;
    CREATE POLICY "RLS: Insert Product Suppliers" ON public.product_suppliers FOR INSERT WITH CHECK (has_permission('Create Products'));
    CREATE POLICY "RLS: Update Product Suppliers" ON public.product_suppliers FOR UPDATE USING (has_permission('Edit Products'));
    CREATE POLICY "RLS: Delete Product Suppliers" ON public.product_suppliers FOR DELETE USING (has_permission('Delete Products'));

    -- product_warehouses
    DROP POLICY IF EXISTS "RLS: Insert Product Warehouses" ON public.product_warehouses;
    DROP POLICY IF EXISTS "RLS: Update Product Warehouses" ON public.product_warehouses;
    DROP POLICY IF EXISTS "RLS: Delete Product Warehouses" ON public.product_warehouses;
    CREATE POLICY "RLS: Insert Product Warehouses" ON public.product_warehouses FOR INSERT WITH CHECK (has_permission('Create Products'));
    CREATE POLICY "RLS: Update Product Warehouses" ON public.product_warehouses FOR UPDATE USING (has_permission('Edit Products'));
    CREATE POLICY "RLS: Delete Product Warehouses" ON public.product_warehouses FOR DELETE USING (has_permission('Delete Products'));
END $$;

-- 2. Settings-related tables
DO $$ BEGIN
    -- currencies
    DROP POLICY IF EXISTS "RLS: Insert Currencies" ON public.currencies;
    DROP POLICY IF EXISTS "RLS: Update Currencies" ON public.currencies;
    DROP POLICY IF EXISTS "RLS: Delete Currencies" ON public.currencies;
    CREATE POLICY "RLS: Insert Currencies" ON public.currencies FOR INSERT WITH CHECK (has_permission('Manage Settings'));
    CREATE POLICY "RLS: Update Currencies" ON public.currencies FOR UPDATE USING (has_permission('Manage Settings'));
    CREATE POLICY "RLS: Delete Currencies" ON public.currencies FOR DELETE USING (has_permission('Manage Settings'));

    -- languages
    DROP POLICY IF EXISTS "RLS: Insert Languages" ON public.languages;
    DROP POLICY IF EXISTS "RLS: Update Languages" ON public.languages;
    DROP POLICY IF EXISTS "RLS: Delete Languages" ON public.languages;
    CREATE POLICY "RLS: Insert Languages" ON public.languages FOR INSERT WITH CHECK (has_permission('Manage Settings'));
    CREATE POLICY "RLS: Update Languages" ON public.languages FOR UPDATE USING (has_permission('Manage Settings'));
    CREATE POLICY "RLS: Delete Languages" ON public.languages FOR DELETE USING (has_permission('Manage Settings'));
END $$;

-- 3. Adjustments
ALTER TABLE public.adjustments ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
    DROP POLICY IF EXISTS "RLS: Select Adjustments" ON public.adjustments;
    DROP POLICY IF EXISTS "RLS: Insert Adjustments" ON public.adjustments;
    DROP POLICY IF EXISTS "RLS: Update Adjustments" ON public.adjustments;
    DROP POLICY IF EXISTS "RLS: Delete Adjustments" ON public.adjustments;
    CREATE POLICY "RLS: Select Adjustments" ON public.adjustments FOR SELECT USING (has_permission('Manage Adjustments') OR has_permission('Manage Products'));
    CREATE POLICY "RLS: Insert Adjustments" ON public.adjustments FOR INSERT WITH CHECK (has_permission('Create Adjustments') OR has_permission('Manage Products'));
    CREATE POLICY "RLS: Update Adjustments" ON public.adjustments FOR UPDATE USING (has_permission('Edit Adjustments') OR has_permission('Manage Products'));
    CREATE POLICY "RLS: Delete Adjustments" ON public.adjustments FOR DELETE USING (has_permission('Delete Adjustments') OR has_permission('Manage Products'));
END $$;

-- 4. Transfers
ALTER TABLE public.transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transfer_items ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
    DROP POLICY IF EXISTS "RLS: Select Transfers" ON public.transfers;
    DROP POLICY IF EXISTS "RLS: Insert Transfers" ON public.transfers;
    DROP POLICY IF EXISTS "RLS: Update Transfers" ON public.transfers;
    DROP POLICY IF EXISTS "RLS: Delete Transfers" ON public.transfers;
    CREATE POLICY "RLS: Select Transfers" ON public.transfers FOR SELECT USING (has_permission('Manage Transfers') OR has_permission('Manage Products'));
    CREATE POLICY "RLS: Insert Transfers" ON public.transfers FOR INSERT WITH CHECK (has_permission('Create Transfers') OR has_permission('Manage Products'));
    CREATE POLICY "RLS: Update Transfers" ON public.transfers FOR UPDATE USING (has_permission('Edit Transfers') OR has_permission('Manage Products'));
    CREATE POLICY "RLS: Delete Transfers" ON public.transfers FOR DELETE USING (has_permission('Delete Transfers') OR has_permission('Manage Products'));

    DROP POLICY IF EXISTS "RLS: Select Transfer Items" ON public.transfer_items;
    DROP POLICY IF EXISTS "RLS: Insert Transfer Items" ON public.transfer_items;
    DROP POLICY IF EXISTS "RLS: Update Transfer Items" ON public.transfer_items;
    DROP POLICY IF EXISTS "RLS: Delete Transfer Items" ON public.transfer_items;
    CREATE POLICY "RLS: Select Transfer Items" ON public.transfer_items FOR SELECT USING (has_permission('Manage Transfers') OR has_permission('Manage Products'));
    CREATE POLICY "RLS: Insert Transfer Items" ON public.transfer_items FOR INSERT WITH CHECK (has_permission('Create Transfers') OR has_permission('Manage Products'));
    CREATE POLICY "RLS: Update Transfer Items" ON public.transfer_items FOR UPDATE USING (has_permission('Edit Transfers') OR has_permission('Manage Products'));
    CREATE POLICY "RLS: Delete Transfer Items" ON public.transfer_items FOR DELETE USING (has_permission('Delete Transfers') OR has_permission('Manage Products'));
END $$;

-- 5. Purchase Returns
ALTER TABLE public.purchase_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_return_items ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
    DROP POLICY IF EXISTS "RLS: Select Purchase Returns" ON public.purchase_returns;
    DROP POLICY IF EXISTS "RLS: Insert Purchase Returns" ON public.purchase_returns;
    DROP POLICY IF EXISTS "RLS: Update Purchase Returns" ON public.purchase_returns;
    DROP POLICY IF EXISTS "RLS: Delete Purchase Returns" ON public.purchase_returns;
    CREATE POLICY "RLS: Select Purchase Returns" ON public.purchase_returns FOR SELECT USING (has_permission('Manage Purchase Returns') OR has_permission('Manage Purchases'));
    CREATE POLICY "RLS: Insert Purchase Returns" ON public.purchase_returns FOR INSERT WITH CHECK (has_permission('Create Purchase Returns') OR has_permission('Manage Purchases'));
    CREATE POLICY "RLS: Update Purchase Returns" ON public.purchase_returns FOR UPDATE USING (has_permission('Edit Purchase Returns') OR has_permission('Manage Purchases'));
    CREATE POLICY "RLS: Delete Purchase Returns" ON public.purchase_returns FOR DELETE USING (has_permission('Delete Purchase Returns') OR has_permission('Manage Purchases'));

    DROP POLICY IF EXISTS "RLS: Select Purchase Return Items" ON public.purchase_return_items;
    DROP POLICY IF EXISTS "RLS: Insert Purchase Return Items" ON public.purchase_return_items;
    DROP POLICY IF EXISTS "RLS: Update Purchase Return Items" ON public.purchase_return_items;
    DROP POLICY IF EXISTS "RLS: Delete Purchase Return Items" ON public.purchase_return_items;
    CREATE POLICY "RLS: Select Purchase Return Items" ON public.purchase_return_items FOR SELECT USING (has_permission('Manage Purchase Returns') OR has_permission('Manage Purchases'));
    CREATE POLICY "RLS: Insert Purchase Return Items" ON public.purchase_return_items FOR INSERT WITH CHECK (has_permission('Create Purchase Returns') OR has_permission('Manage Purchases'));
    CREATE POLICY "RLS: Update Purchase Return Items" ON public.purchase_return_items FOR UPDATE USING (has_permission('Edit Purchase Returns') OR has_permission('Manage Purchases'));
    CREATE POLICY "RLS: Delete Purchase Return Items" ON public.purchase_return_items FOR DELETE USING (has_permission('Delete Purchase Returns') OR has_permission('Manage Purchases'));
END $$;

-- 6. Quotations
ALTER TABLE public.quotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotation_items ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
    DROP POLICY IF EXISTS "RLS: Select Quotations" ON public.quotations;
    DROP POLICY IF EXISTS "RLS: Insert Quotations" ON public.quotations;
    DROP POLICY IF EXISTS "RLS: Update Quotations" ON public.quotations;
    DROP POLICY IF EXISTS "RLS: Delete Quotations" ON public.quotations;
    CREATE POLICY "RLS: Select Quotations" ON public.quotations FOR SELECT USING (has_permission('Manage Quotations') OR has_permission('Manage Sales'));
    CREATE POLICY "RLS: Insert Quotations" ON public.quotations FOR INSERT WITH CHECK (has_permission('Create Quotations') OR has_permission('Manage Sales'));
    CREATE POLICY "RLS: Update Quotations" ON public.quotations FOR UPDATE USING (has_permission('Edit Quotations') OR has_permission('Manage Sales'));
    CREATE POLICY "RLS: Delete Quotations" ON public.quotations FOR DELETE USING (has_permission('Delete Quotations') OR has_permission('Manage Sales'));

    DROP POLICY IF EXISTS "RLS: Select Quotation Items" ON public.quotation_items;
    DROP POLICY IF EXISTS "RLS: Insert Quotation Items" ON public.quotation_items;
    DROP POLICY IF EXISTS "RLS: Update Quotation Items" ON public.quotation_items;
    DROP POLICY IF EXISTS "RLS: Delete Quotation Items" ON public.quotation_items;
    CREATE POLICY "RLS: Select Quotation Items" ON public.quotation_items FOR SELECT USING (has_permission('Manage Quotations') OR has_permission('Manage Sales'));
    CREATE POLICY "RLS: Insert Quotation Items" ON public.quotation_items FOR INSERT WITH CHECK (has_permission('Create Quotations') OR has_permission('Manage Sales'));
    CREATE POLICY "RLS: Update Quotation Items" ON public.quotation_items FOR UPDATE USING (has_permission('Edit Quotations') OR has_permission('Manage Sales'));
    CREATE POLICY "RLS: Delete Quotation Items" ON public.quotation_items FOR DELETE USING (has_permission('Delete Quotations') OR has_permission('Manage Sales'));
END $$;

-- 7. Promotions
ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
    DROP POLICY IF EXISTS "RLS: Select Promotions" ON public.promotions;
    DROP POLICY IF EXISTS "RLS: Insert Promotions" ON public.promotions;
    DROP POLICY IF EXISTS "RLS: Update Promotions" ON public.promotions;
    DROP POLICY IF EXISTS "RLS: Delete Promotions" ON public.promotions;
    CREATE POLICY "RLS: Select Promotions" ON public.promotions FOR SELECT USING (has_permission('Manage Promotions'));
    CREATE POLICY "RLS: Insert Promotions" ON public.promotions FOR INSERT WITH CHECK (has_permission('Create Promotions'));
    CREATE POLICY "RLS: Update Promotions" ON public.promotions FOR UPDATE USING (has_permission('Edit Promotions'));
    CREATE POLICY "RLS: Delete Promotions" ON public.promotions FOR DELETE USING (has_permission('Delete Promotions'));
EXCEPTION WHEN OTHERS THEN
    -- In case promotions table doesn't exist yet, we just swallow the error
END $$;
