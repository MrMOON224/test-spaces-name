/**
 * User Management Module Logic
 * Standardized to fetch roles from DB and show assigned warehouses.
 */

let allRoles = [];
let allWarehouses = [];
let currentEditUserId = null;

document.addEventListener('DOMContentLoaded', () => {
    initUserManagement();
});

async function initUserManagement() {
    try {
        // 1. Fetch Warehouses
        const { data: whData } = await window.supabase.from('warehouses').select('id, name');
        allWarehouses = whData || [];

        // 2. Fetch Roles
        const { data: roleData } = await window.supabase.from('roles').select('*').order('name');
        allRoles = roleData || [];

        // 3. Populate Role Dropdowns
        populateRoleDropdowns();

        // 4. Load Users
        loadUsersList();
    } catch (e) {
        console.error('Init Error:', e);
    }
}

function populateRoleDropdowns() {
    const selects = ['newUserRole', 'changeUserRoleSelect'];
    selects.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.innerHTML = '<option value="">Select Role...</option>';
        allRoles.forEach(role => {
            const opt = document.createElement('option');
            opt.value = role.name;
            opt.textContent = role.name.charAt(0).toUpperCase() + role.name.slice(1);
            el.appendChild(opt);
        });
    });
}

window.loadUsersList = async function () {
    const tbody = document.getElementById('usersBody');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding: 20px;"><i class="fas fa-spinner fa-spin"></i> Loading users...</td></tr>';

    try {
        // Fetch roles and profiles separately to avoid relationship errors
        const [rolesRes, profilesRes] = await Promise.all([
            window.supabase.from('user_roles').select('user_id, role, created_at').order('created_at', { ascending: false }),
            window.supabase.from('user_profiles').select('user_id, display_name, email')
        ]);

        if (rolesRes.error) throw rolesRes.error;
        if (profilesRes.error) throw profilesRes.error;

        const userRoles = rolesRes.data;
        const allProfiles = profilesRes.data || [];

        if (!userRoles || userRoles.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding: 20px;">No users found</td></tr>';
            return;
        }

        tbody.innerHTML = userRoles.map((ur, i) => {
            const profile = allProfiles.find(p => p.user_id === ur.user_id) || {};
            const displayName = profile.display_name || profile.email || ur.user_id.substring(0, 8) + '...';
            
            const roleInfo = allRoles.find(r => r.name === ur.role);
            const wh = roleInfo && roleInfo.warehouse_id ? allWarehouses.find(w => w.id === roleInfo.warehouse_id) : null;
            const whName = wh ? wh.name : '<span style="color:var(--text-muted)">Global</span>';
            
            const bgClass = `role-${ur.role.toLowerCase().replace(/\s+/g, '-')}`;
            
            return `
            <tr>
                <td>${i + 1}</td>
                <td title="${ur.user_id}">
                    <div style="display: flex; flex-direction: column;">
                        <span style="font-weight: 700; color: white;">${displayName}</span>
                        <span style="font-size: 0.65rem; color: var(--text-muted); opacity: 0.7;">${ur.user_id.substring(0, 8)}...</span>
                    </div>
                </td>
                <td><span class="role-badge ${bgClass}">${ur.role}</span></td>
                <td>${whName}</td>
                <td>-</td>
                <td>${formatDate(ur.created_at)}</td>
                <td class="action-btns" style="justify-content: center;">
                    <button class="btn-icon" onclick="openChangeRoleModal('${ur.user_id}', '${ur.role}')" title="Change Role">
                        <i class="fas fa-user-tag"></i>
                    </button>
                </td>
            </tr>
            `;
        }).join('');

    } catch (error) {
        console.error('Error loading users:', error);
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color: #ef4444; padding: 20px;">Error: ${error.message}</td></tr>`;
    }
};

function formatDate(d) {
    if (!d) return '-';
    const dt = new Date(d);
    const day = String(dt.getDate()).padStart(2, '0');
    const mon = dt.toLocaleString('en-US', { month: 'short' });
    return `${day}-${mon}-${dt.getFullYear()}`;
}

window.showAddUserModal = function () {
    document.getElementById('addUserModal').classList.add('active');
};

window.closeAddUserModal = function () {
    document.getElementById('addUserModal').classList.remove('active');
    document.getElementById('addUserForm').reset();
};

window.handleCreateUser = async function (event) {
    if (event) event.preventDefault();

    const email = document.getElementById('newUserEmail').value;
    const password = document.getElementById('newUserPassword').value;
    const role = document.getElementById('newUserRole').value;
    const fullName = document.getElementById('newUserFullName').value;

    if (!role) return alert('Please select a role');

    const btn = document.getElementById('createUserBtn');
    const originalText = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating...';
    btn.disabled = true;

    try {
        const { data, error } = await window.supabase.functions.invoke('admin-create-user', {
            body: { email, password, role, fullName }
        });

        if (error) throw error;
        if (data && data.error) throw new Error(data.error);

        alert('User created successfully!');
        window.closeAddUserModal();
        window.loadUsersList();
    } catch (error) {
        alert('Error creating user: ' + error.message);
    } finally {
        btn.innerHTML = originalText;
        btn.disabled = false;
    }
};

window.openChangeRoleModal = function (userId, currentRole) {
    currentEditUserId = userId;
    document.getElementById('changeRoleUserInfo').textContent = `Changing role for user ${userId.substring(0, 8)}...`;
    document.getElementById('changeUserRoleSelect').value = currentRole;
    document.getElementById('changeRoleModal').classList.add('active');
};

window.closeChangeRoleModal = function () {
    document.getElementById('changeRoleModal').classList.remove('active');
};

window.confirmChangeRole = async function () {
    const newRole = document.getElementById('changeUserRoleSelect').value;
    if (!newRole) return alert('Please select a role');

    try {
        const { error } = await window.supabase
            .from('user_roles')
            .update({ role: newRole })
            .eq('user_id', currentEditUserId);

        if (error) throw error;
        alert('Role updated successfully');
        closeChangeRoleModal();
        loadUsersList();
    } catch (error) {
        alert('Error updating role: ' + error.message);
    }
};
