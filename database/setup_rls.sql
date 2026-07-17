-- ==============================================================================
-- 1. Helper Function: has_permission
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.has_permission(permission_name text)
RETURNS boolean AS $$
DECLARE
  user_role text;
  role_perms jsonb;
BEGIN
  -- Get user's role
  SELECT role INTO user_role FROM public.user_roles 
  WHERE user_id = auth.uid() LIMIT 1;
  
  IF user_role IS NULL THEN RETURN false; END IF;
  
  -- Admin bypass
  IF user_role = 'admin' THEN RETURN true; END IF;

  -- Get role permissions
  SELECT permissions INTO role_perms FROM public.roles 
  WHERE name = user_role LIMIT 1;
  
  IF role_perms IS NULL THEN RETURN false; END IF;
  
  -- Check if permission exists in array
  RETURN role_perms ? permission_name;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;


-- ==============================================================================
-- 2. PRODUCTS
-- Mapping: 'Products' -> Manage Products, Create Products, Edit Products, Delete Products
-- ==============================================================================
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Enable Read Products" ON public.products FOR SELECT
USING (has_permission('Manage Products'));

CREATE POLICY "Enable Insert Products" ON public.products FOR INSERT
WITH CHECK (has_permission('Create Products'));

CREATE POLICY "Enable Update Products" ON public.products FOR UPDATE
USING (has_permission('Edit Products'));

CREATE POLICY "Enable Delete Products" ON public.products FOR DELETE
USING (has_permission('Delete Products'));


-- ==============================================================================
-- 3. CATEGORIES
-- Mapping: 'Product Categories' -> Manage Product Categories, Create ..., Edit ..., Delete ...
-- ==============================================================================
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Enable Read Product Categories" ON public.categories FOR SELECT
USING (has_permission('Manage Product Categories'));

CREATE POLICY "Enable Insert Product Categories" ON public.categories FOR INSERT
WITH CHECK (has_permission('Create Product Categories'));

CREATE POLICY "Enable Update Product Categories" ON public.categories FOR UPDATE
USING (has_permission('Edit Product Categories'));

CREATE POLICY "Enable Delete Product Categories" ON public.categories FOR DELETE
USING (has_permission('Delete Product Categories'));


-- ==============================================================================
-- 4. CUSTOMERS
-- Mapping: 'Customers'
-- ==============================================================================
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Enable Read Customers" ON public.customers FOR SELECT
USING (has_permission('Manage Customers'));

CREATE POLICY "Enable Insert Customers" ON public.customers FOR INSERT
WITH CHECK (has_permission('Create Customers'));

CREATE POLICY "Enable Update Customers" ON public.customers FOR UPDATE
USING (has_permission('Edit Customers'));

CREATE POLICY "Enable Delete Customers" ON public.customers FOR DELETE
USING (has_permission('Delete Customers'));


-- ==============================================================================
-- 5. SUPPLIERS
-- Mapping: 'Suppliers'
-- ==============================================================================
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Enable Read Suppliers" ON public.suppliers FOR SELECT
USING (has_permission('Manage Suppliers'));

CREATE POLICY "Enable Insert Suppliers" ON public.suppliers FOR INSERT
WITH CHECK (has_permission('Create Suppliers'));

CREATE POLICY "Enable Update Suppliers" ON public.suppliers FOR UPDATE
USING (has_permission('Edit Suppliers'));

CREATE POLICY "Enable Delete Suppliers" ON public.suppliers FOR DELETE
USING (has_permission('Delete Suppliers'));


-- ==============================================================================
-- 6. EXPENSES
-- Mapping: 'Expenses'
-- ==============================================================================
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Enable Read Expenses" ON public.expenses FOR SELECT
USING (has_permission('Manage Expenses'));

CREATE POLICY "Enable Insert Expenses" ON public.expenses FOR INSERT
WITH CHECK (has_permission('Create Expenses'));

CREATE POLICY "Enable Update Expenses" ON public.expenses FOR UPDATE
USING (has_permission('Edit Expenses'));

CREATE POLICY "Enable Delete Expenses" ON public.expenses FOR DELETE
USING (has_permission('Delete Expenses'));

-- Note: The admin should first run this on a test environment, or run it and closely monitor.
