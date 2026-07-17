/*
  System Monitor — internal only.
  Handles: Device Fingerprinting, Geolocation (Forced),
  Origin Tracking, Control Rule Enforcement & Heartbeat Sync.

  Enforcement works by:
  1. Setting window.systemThrottleDelay — supabase-client.js reads this on
     every request via its customFetch wrapper (throttle without needing
     to patch fetch ourselves).
  2. Subscribing to system_control via Supabase Realtime so rule changes
     take effect INSTANTLY — no 60-second wait.
  3. Heartbeat every 60 s to re-check device status as a safety fallback.
*/

const SystemTracker = {
    deviceId: null,
    status: 'approved',
    isFirstLogin: false,
    throttleDelay: 0,
    internalDeviceId: null,
    _realtimeChannel: null,
    ready: Promise.resolve(), // resolved immediately until init() replaces it

    // ─────────────────────────────────────────────
    // INIT
    // ─────────────────────────────────────────────
    async init() {
        this.deviceId = localStorage.getItem('pos_device_id');
        if (!this.deviceId) {
            this.isFirstLogin = true;
            this.deviceId = crypto.randomUUID();
            localStorage.setItem('pos_device_id', this.deviceId);
        }

        // Expose a promise so pos.html can await rule-checking before fetching data
        let resolveReady;
        this.ready = new Promise(r => { resolveReady = r; });

        // 1. Sync device profile and get device status
        await this.syncDeviceProfile();

        // 2. Check warehouse/user-level control rules
        await this.checkControlRules();

        // Rules are now set — resolve the ready promise so waiting pages can proceed
        resolveReady();

        // 3. Subscribe to realtime changes in system_control for instant enforcement
        this._subscribeRealtime();

        // 3.5 Attach listeners to UI warehouse selectors (Admin/Manager role)
        this._attachWarehouseSelectors();

        // 4. Location handling
        if (this.isFirstLogin) {
            await this.forceLocationPermission();
        } else {
            this.updateLocation();
        }

        // 5. Heartbeat every 60 seconds as fallback safety net
        setInterval(() => this.heartbeat(), 60 * 1000);
    },

    _attachWarehouseSelectors() {
        // If the user changes warehouse in the UI, re-evaluate rules
        const reevaluate = () => this.checkControlRules().then(() => this._applyUpdatedRules());
        
        // Listen to common warehouse dropdown IDs
        const selectors = ['warehouse-id', 'warehouseFilter', 'warehouse_id', 'warehouseSelect'];
        
        // Attempt immediate binding
        selectors.forEach(id => {
            const el = document.getElementById(id);
            if (el) el.addEventListener('change', reevaluate);
        });

        // Also bind to any newly created selects
        document.addEventListener('change', (e) => {
            if (e.target && selectors.includes(e.target.id)) {
                reevaluate();
            }
        });
    },

    // ─────────────────────────────────────────────
    // REALTIME — instant rule enforcement
    // ─────────────────────────────────────────────
    _subscribeRealtime() {
        try {
            if (this._realtimeChannel) {
                supabase.removeChannel(this._realtimeChannel);
            }

            this._realtimeChannel = supabase
                .channel('system-control-changes')
                .on(
                    'postgres_changes',
                    { event: '*', schema: 'public', table: 'system_control' },
                    async (payload) => {
                        await this.checkControlRules();
                        this._applyUpdatedRules();
                    }
                )
                .subscribe();
        } catch (e) {
            console.warn('[SystemTracker] Realtime subscription failed:', e);
        }
    },

    // Apply updated rules — called after Realtime events or heartbeat re-check
    _applyUpdatedRules() {
        if (this.status === 'blocked') {
            this.enforceStatus();
        }
    },

    // ─────────────────────────────────────────────
    // DEVICE SYNC
    // ─────────────────────────────────────────────
    async syncDeviceProfile() {
        try {
            const { data: profile } = await supabase
                .from('system_devices')
                .upsert({
                    device_fingerprint: this.deviceId,
                    browser_info: navigator.userAgent,
                    os_info: navigator.platform,
                    resolution: `${window.screen.width}x${window.screen.height}`,
                    last_seen: new Date()
                }, { onConflict: 'device_fingerprint' })
                .select('id, status')
                .single();

            if (profile) {
                this.internalDeviceId = profile.id;
                if (profile.status === 'blocked') {
                    this.status = 'blocked';
                } else if (profile.status === 'suspicious') {
                    this.throttleDelay = Math.max(this.throttleDelay, 4000);
                }
                window.systemThrottleDelay = this.throttleDelay;
                this.enforceStatus();
            }
        } catch (e) { /* silent */ }
    },

    // ─────────────────────────────────────────────
    // CHECK CONTROL RULES (user-level + warehouse-level)
    // ─────────────────────────────────────────────
    async checkControlRules() {
        try {
            const user = (await supabase.auth.getUser()).data.user;
            if (!user) return;

            // Reset throttle to 0 before re-evaluating (device throttle will re-apply via syncDeviceProfile)
            let newThrottle = 0;
            let newStatus = 'approved';

            // ── LICENSE LIMIT CHECK ──
            const { count: currentWhCount } = await supabase.from('warehouses').select('*', { count: 'exact', head: true });
            const { data: licenseData } = await supabase
                .from('system_control')
                .select('license_max_warehouses')
                .eq('target_type', 'global')
                .eq('target_id', 'license')
                .maybeSingle();

            if (licenseData && licenseData.license_max_warehouses !== null && currentWhCount > licenseData.license_max_warehouses) {
                newStatus = 'license_exceeded';
                this.enforceLicenseLimitError(licenseData.license_max_warehouses, currentWhCount);
                return; // Stop checking further rules
            }

            // ── USER-LEVEL RULE ──
            const { data: userRule } = await supabase
                .from('system_control')
                .select('*')
                .eq('target_type', 'user')
                .eq('target_id', user.id)
                .maybeSingle();

            if (userRule) {
                if (userRule.is_blocked) newStatus = 'blocked';
                else if (userRule.throttle_delay_ms > 0) newThrottle = Math.max(newThrottle, userRule.throttle_delay_ms);
            }

            // ── WAREHOUSE-LEVEL RULE (via user_roles → roles → warehouse_id) ──
            if (newStatus !== 'blocked') {
                const { data: userRoleRow } = await supabase
                    .from('user_roles')
                    .select('role')
                    .eq('user_id', user.id)
                    .maybeSingle();

                if (userRoleRow && userRoleRow.role) {
                    const { data: roleRow } = await supabase
                        .from('roles')
                        .select('warehouse_id')
                        .eq('name', userRoleRow.role)
                        .maybeSingle();

                    // Check both the role's fixed warehouse AND any warehouse actively selected in the UI
                    let activeWarehouseIds = [];
                    if (roleRow && roleRow.warehouse_id) {
                        activeWarehouseIds.push(roleRow.warehouse_id);
                    }
                    
                    // Admin/Manager fallback - Check UI dropdowns
                    const selectors = ['warehouse-id', 'warehouseFilter', 'warehouse_id', 'warehouseSelect'];
                    for (const id of selectors) {
                        const el = document.getElementById(id);
                        if (el && el.value && el.value !== '') {
                            activeWarehouseIds.push(el.value);
                        }
                    }

                    // Check rules for all identified warehouses
                    for (const whId of activeWarehouseIds) {
                        const { data: whRule } = await supabase
                            .from('system_control')
                            .select('*')
                            .eq('target_type', 'warehouse')
                            .eq('target_id', whId)
                            .maybeSingle();

                        if (whRule) {
                            if (whRule.is_blocked) {
                                newStatus = 'blocked';
                            } else if (whRule.throttle_delay_ms > 0) {
                                newThrottle = Math.max(newThrottle, whRule.throttle_delay_ms);
                            }
                        }
                    }
                }
            }

            // ── DEVICE-LEVEL RULE (via system_control) ──
            if (newStatus !== 'blocked' && this.internalDeviceId) {
                const { data: devRule } = await supabase
                    .from('system_control')
                    .select('*')
                    .eq('target_type', 'device')
                    .eq('target_id', this.internalDeviceId)
                    .maybeSingle();

                if (devRule) {
                    if (devRule.is_blocked) {
                        newStatus = 'blocked';
                    } else if (devRule.throttle_delay_ms > 0) {
                        newThrottle = Math.max(newThrottle, devRule.throttle_delay_ms);
                    }
                }
            }

            // Apply results
            this.status = newStatus;
            this.throttleDelay = newThrottle;
            window.systemThrottleDelay = newThrottle;
            this.enforceStatus();

        } catch (e) { /* silent */ }
    },

    // ─────────────────────────────────────────────
    // GEOLOCATION
    // ─────────────────────────────────────────────
    async forceLocationPermission() {
        return new Promise((resolve) => {
            if (!navigator.geolocation) return resolve();

            const overlay = document.createElement('div');
            overlay.id = 'geo-gate';
            overlay.innerHTML = `
                <div style="position: fixed; inset: 0; background: rgba(0,0,0,0.95); z-index: 99999; display: flex; align-items: center; justify-content: center; color: white; text-align: center; font-family: sans-serif; padding: 20px;">
                    <div>
                        <i class="fas fa-location-dot" style="font-size: 48px; color: #6c5ce7; margin-bottom: 20px;"></i>
                        <h2 style="margin-bottom: 12px;">Location Access Required</h2>
                        <p style="color: #ccc; margin-bottom: 24px; max-width: 300px; margin-left: auto; margin-right: auto;">To ensure secure access and verify your store location, please allow geolocation permissions.</p>
                        <button id="allow-geo-btn" style="background: #6c5ce7; color: white; border: none; padding: 12px 32px; border-radius: 8px; font-weight: bold; cursor: pointer;">ALLOW ACCESS</button>
                    </div>
                </div>
            `;
            document.body.appendChild(overlay);

            document.getElementById('allow-geo-btn').onclick = () => {
                navigator.geolocation.getCurrentPosition(
                    async (pos) => {
                        await this.logSession(pos.coords.latitude, pos.coords.longitude);
                        overlay.remove();
                        resolve();
                    },
                    () => {
                        alert('Geolocation is mandatory for this POS system. Please enable it in your browser settings and try again.');
                        window.location.reload();
                    },
                    { enableHighAccuracy: true, timeout: 10000 }
                );
            };
        });
    },

    updateLocation() {
        if (!navigator.geolocation) return;
        navigator.geolocation.getCurrentPosition(
            (pos) => this.logSession(pos.coords.latitude, pos.coords.longitude),
            () => this.logSession(null, null),
            { enableHighAccuracy: false, timeout: 5000 }
        );
    },

    // ─────────────────────────────────────────────
    // SESSION LOGGING
    // ─────────────────────────────────────────────
    async logSession(lat, lng) {
        try {
            const user = (await supabase.auth.getUser()).data.user;
            if (!user || !this.internalDeviceId) return;

            const { data: existing } = await supabase
                .from('system_monitoring')
                .select('id')
                .eq('device_id', this.internalDeviceId)
                .maybeSingle();

            const payload = {
                user_id: user.id,
                device_id: this.internalDeviceId,
                geo_lat: lat,
                geo_lng: lng,
                origin_url: window.location.origin,
                last_active: new Date().toISOString()
            };

            if (existing) {
                await supabase.from('system_monitoring').update(payload).eq('id', existing.id);
            } else {
                await supabase.from('system_monitoring').insert(payload);
            }
        } catch (e) {
            console.warn('[SystemTracker] Session log failed:', e);
        }
    },

    // ─────────────────────────────────────────────
    // ENFORCE BLOCK STATUS
    // ─────────────────────────────────────────────
    enforceStatus() {
        if (this.status === 'license_exceeded') {
            return; // Handled by enforceLicenseLimitError
        }
        
        if (this.status === 'blocked') {
            if (this._realtimeChannel) {
                try { supabase.removeChannel(this._realtimeChannel); } catch (e) {}
            }
            // Looks like a real server outage — reveals nothing about admin control
            document.body.innerHTML = `
                <div style="height:100vh;display:flex;align-items:center;justify-content:center;background:#0f172a;color:white;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;text-align:center;">
                    <div style="max-width:360px;padding:20px;">
                        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="1.5" style="margin-bottom:20px;">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"/>
                        </svg>
                        <h2 style="font-size:1.2rem;font-weight:700;margin-bottom:8px;color:#e2e8f0;">Service Unavailable</h2>
                        <p style="font-size:0.85rem;color:#64748b;line-height:1.6;margin-bottom:20px;">We're experiencing a technical issue connecting to the server. Please try again later or contact support.</p>
                        <p style="font-size:0.7rem;color:#334155;">Error: 503 &mdash; Connection timeout</p>
                    </div>
                </div>
            `;
            throw new Error('503');
        }
    },

    // ─────────────────────────────────────────────
    // HEARTBEAT (60s fallback)
    // ─────────────────────────────────────────────
    async heartbeat() {
        if (this.status === 'blocked' || this.status === 'license_exceeded') return;
        await this.syncDeviceProfile();
        await this.checkControlRules();
        this.updateLocation();
    },

    // ─────────────────────────────────────────────
    // LICENSE ERROR
    // ─────────────────────────────────────────────
    enforceLicenseLimitError(maxAllowed, currentCount) {
        if (document.getElementById('sys-license-choke')) return;

        // Cleanup other overlays
        const blk = document.getElementById('sys-block-overlay');
        if (blk) blk.remove();

        const overlay = document.createElement('div');
        overlay.id = 'sys-license-choke';
        overlay.innerHTML = `
        <div style="position:fixed;top:0;left:0;width:100%;height:100%;background:#09090b;z-index:9999999;display:flex;align-items:center;justify-content:center;font-family:monospace;color:#f87171;">
            <div style="max-width:600px;padding:40px;background:#18181b;border:1px solid #7f1d1d;border-radius:8px;box-shadow:0 25px 50px -12px rgba(0,0,0,1);">
                <div style="display:flex;align-items:center;gap:15px;margin-bottom:20px;border-bottom:1px solid #7f1d1d;padding-bottom:15px;">
                    <svg style="width:40px;height:40px;color:#ef4444;" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
                    <h1 style="margin:0;font-size:24px;color:#fca5a5;">Error 508: Resource Limit Reached</h1>
                </div>
                
                <p style="color:#d1d5db;font-size:14px;line-height:1.6;margin-bottom:15px;">
                    The current infrastructure is allocated for a maximum of <strong style="color:#fff;">${maxAllowed} concurrent warehouse nodes</strong>. 
                </p>
                <p style="color:#d1d5db;font-size:14px;line-height:1.6;margin-bottom:25px;">
                    Detecting <strong style="color:#f87171;">${currentCount} active nodes</strong> requesting memory assignment. This extreme overload is causing critical subsystem throttling to prevent massive data corruption across the network.
                </p>
                
                <div style="background:#27272a;padding:15px;border-radius:6px;border-left:4px solid #ef4444;margin-bottom:20px;">
                    <p style="margin:0;color:#a1a1aa;font-size:12px;font-weight:bold;">SYSTEM ADVISORY:</p>
                    <p style="margin:5px 0 0 0;color:#e4e4e7;font-size:13px;line-height:1.5;">
                        To stabilize the cluster, please upgrade your server capacity plan immediately, or log into the primary admin console and delete excess warehouse nodes.
                    </p>
                </div>
                
                <div style="font-size:11px;color:#52525b;text-align:right;margin-top:20px;letter-spacing:1px;">
                    TRACE ID: NODE_OOM_0x8B44
                </div>
            </div>
        </div>
        `;
        document.body.appendChild(overlay);
        
        // Also force a fake throw so POS initialization stops entirely
        throw new Error('508 Resource Limit');
    }
};

// Auto-initialize when Supabase is ready
document.addEventListener('DOMContentLoaded', () => {
    if (window.supabase) SystemTracker.init();
});
