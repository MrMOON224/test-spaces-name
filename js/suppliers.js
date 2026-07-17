/**
 * Suppliers Module Logic - List & Modal Style
 */

let allSuppliers = [];
let filteredSuppliers = [];

// --- Filter State ---
window.supplierFilterState = {
    city: '',
    country: '',
    dateFrom: '',
    dateTo: ''
};

window.openSupplierFilterPopup = function () {
    const overlay = document.getElementById('supplierFilterOverlay');
    const popup = document.getElementById('supplierFilterPopup');
    if (overlay && popup) {
        overlay.classList.add('show');
        popup.classList.add('show');
    }
};

window.closeSupplierFilterPopup = function () {
    const overlay = document.getElementById('supplierFilterOverlay');
    const popup = document.getElementById('supplierFilterPopup');
    if (overlay && popup) {
        overlay.classList.remove('show');
        popup.classList.remove('show');
    }
};

window.resetSupplierFilters = function () {
    document.getElementById('filterCity').value = '';
    document.getElementById('filterCountry').value = '';
    document.getElementById('filterDateFrom').value = '';
    document.getElementById('filterDateTo').value = '';
    window.applySupplierFilters();
};

window.applySupplierFilters = function () {
    window.supplierFilterState.city = document.getElementById('filterCity').value.trim();
    window.supplierFilterState.country = document.getElementById('filterCountry').value.trim();
    window.supplierFilterState.dateFrom = document.getElementById('filterDateFrom').value;
    window.supplierFilterState.dateTo = document.getElementById('filterDateTo').value;

    window.loadData();
    window.closeSupplierFilterPopup();
};

window.loadData = async function () {
    updateSyncStatus('Loading...');
    try {
        let query = window.supabase
            .from('suppliers')
            .select('*');

        // Apply City Filter
        if (window.supplierFilterState.city) {
            query = query.ilike('city', `%${window.supplierFilterState.city}%`);
        }

        // Apply Country Filter
        if (window.supplierFilterState.country) {
            query = query.ilike('country', `%${window.supplierFilterState.country}%`);
        }

        // Apply Date Range
        if (window.supplierFilterState.dateFrom) {
            query = query.gte('created_at', window.supplierFilterState.dateFrom + 'T00:00:00');
        }
        if (window.supplierFilterState.dateTo) {
            query = query.lte('created_at', window.supplierFilterState.dateTo + 'T23:59:59');
        }

        const { data, error } = await query.order('name', { ascending: true });

        if (error) throw error;
        allSuppliers = data || [];
        filteredSuppliers = [...allSuppliers];
        window.renderGrid();
        updateSyncStatus('Synced to Supabase');
    } catch (e) {
        console.error('Load error:', e);
        updateSyncStatus('Error sync');
        alert('Load error: ' + e.message);
    }
};

window.renderGrid = function () {
    const tbody = document.getElementById('gridBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (filteredSuppliers.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 40px; color: var(--text-muted);">No suppliers found.</td></tr>`;
        return;
    }

    const pTools = window.parent?.AppPermissions || window.AppPermissions;
    const canEditSupplier = pTools ? pTools.canEdit('Suppliers') : true;
    const canDeleteSupplier = pTools ? pTools.canDelete('Suppliers') : true;

    filteredSuppliers.forEach((item, index) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${index + 1}</td>
            <td><strong>${escapeHtml(item.name || '')}</strong></td>
            <td>${escapeHtml(item.phone || '-')}</td>
            <td>${escapeHtml(item.city || '-')}</td>
            <td>${escapeHtml(item.email || '-')}</td>
            <td class="action-btns">
                ${canEditSupplier ? `<button class="btn-icon" onclick="openModal('${item.id}')" title="Edit"><i class="fas fa-edit"></i></button>` : ''}
                ${canDeleteSupplier ? `<button class="btn-icon delete" onclick="deleteSupplier('${item.id}')" title="Delete"><i class="fas fa-trash-alt"></i></button>` : ''}
            </td>
        `;
        tbody.appendChild(tr);
    });
};

window.filterData = function (query) {
    const q = query.toLowerCase().trim();
    if (!q) {
        filteredSuppliers = [...allSuppliers];
    } else {
        filteredSuppliers = allSuppliers.filter(s =>
            s.name?.toLowerCase().includes(q) ||
            s.phone?.toLowerCase().includes(q) ||
            s.city?.toLowerCase().includes(q) ||
            s.email?.toLowerCase().includes(q)
        );
    }
    window.renderGrid();
};

window.openModal = function (id = null) {
    const overlay = document.getElementById('modalOverlay');
    const title = document.getElementById('modalTitle');
    const form = document.getElementById('supplierForm');

    // Reset form
    form.reset();
    document.getElementById('supplierId').value = '';

    if (id) {
        title.textContent = 'Edit Supplier';
        const supplier = allSuppliers.find(s => s.id === id);
        if (supplier) {
            document.getElementById('supplierId').value = supplier.id;
            document.getElementById('name').value = supplier.name || '';
            document.getElementById('email').value = supplier.email || '';
            document.getElementById('phone').value = supplier.phone || '';
            document.getElementById('dob').value = supplier.dob || '';
            document.getElementById('country').value = supplier.country || '';
            document.getElementById('city').value = supplier.city || '';
            document.getElementById('address').value = supplier.address || '';
        }
    } else {
        title.textContent = 'Add Supplier';
    }


    overlay.classList.add('active');

    // Extra check: Hide save button if user lacks Create (new) or Edit (existing)
    const tools = window.parent?.AppPermissions || window.AppPermissions;
    const saveBtn = document.getElementById('supplierSaveBtn');
    if (saveBtn && tools) {
        const canEdit = tools.canEdit('Suppliers');
        const canCreate = tools.canCreate('Suppliers');
        
        if (id && !canEdit) {
            saveBtn.style.display = 'none';
        } else if (!id && !canCreate) {
            saveBtn.style.display = 'none';
        } else {
            saveBtn.style.display = 'inline-block';
        }
    }
};

window.closeModal = function () {
    document.getElementById('modalOverlay').classList.remove('active');
};

window.handleFormSubmit = async function (event) {
    event.preventDefault();
    const id = document.getElementById('supplierId').value;
    const formData = {
        name: document.getElementById('name').value,
        email: document.getElementById('email').value,
        phone: document.getElementById('phone').value,
        dob: document.getElementById('dob').value || null,
        country: document.getElementById('country').value,
        city: document.getElementById('city').value,
        address: document.getElementById('address').value,
        updated_at: new Date().toISOString()
    };
    
    const pTools = window.parent?.AppPermissions || window.AppPermissions;
    if (pTools) {
        if (id && !pTools.canEdit('Suppliers')) {
            alert('You do not have permission to edit suppliers.');
            return;
        }
        if (!id && !pTools.canCreate('Suppliers')) {
            alert('You do not have permission to create suppliers.');
            return;
        }
    }

    try {
        updateSyncStatus('Saving...');
        let result;
        if (id) {
            // Update
            result = await window.supabase.from('suppliers').update(formData).eq('id', id);
        } else {
            // Create
            result = await window.supabase.from('suppliers').insert([formData]);
        }

        if (result.error) throw result.error;

        closeModal();
        await loadData();
        alert('Supplier saved successfully!');
    } catch (e) {
        console.error('Save error:', e);
        alert('Error saving supplier: ' + e.message);
        updateSyncStatus('Error saving');
    }
};

window.deleteSupplier = async function (id) {
    const pTools = window.parent?.AppPermissions || window.AppPermissions;
    if (pTools && !pTools.canDelete('Suppliers')) {
        alert('You do not have permission to delete suppliers.');
        return;
    }
    if (!confirm('Are you sure you want to delete this supplier?')) return;

    try {
        updateSyncStatus('Deleting...');
        const { error } = await window.supabase.from('suppliers').delete().eq('id', id);
        if (error) throw error;

        await loadData();
        alert('Supplier deleted successfully!');
    } catch (e) {
        console.error('Delete error:', e);
        alert('Error deleting supplier: ' + e.message);
        updateSyncStatus('Error deleting');
    }
};

function updateSyncStatus(text) {
    const el = document.getElementById('syncStatusText');
    if (el) el.textContent = text;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * UI Permission Enforcement for Suppliers
 */
let permRetryCount = 0;
window.applySupplierPermissions = function() {
    const tools = window.parent?.AppPermissions || window.AppPermissions;
    
    // If tools aren't ready yet, retry up to 20 times (4 seconds)
    if (!tools || !tools.isReady) {
        if (permRetryCount < 20) {
            permRetryCount++;
            setTimeout(window.applySupplierPermissions, 200);
            return;
        }
        console.warn('[Suppliers] Permissions not ready after retries.');
    }

    // 1. Handle "Add Supplier" button
    const addBtn = document.getElementById('addSupplierBtn');
    if (addBtn) {
        if (!tools.canCreate('Suppliers')) {
            addBtn.style.display = 'none';
        } else {
            addBtn.style.display = 'inline-flex';
        }
    }

    // 2. Refresh the grid to apply row-level permissions
    window.renderGrid();
};

// Initialize data and permissions on load
document.addEventListener('DOMContentLoaded', () => {
    window.loadData();
    window.applySupplierPermissions();
});
