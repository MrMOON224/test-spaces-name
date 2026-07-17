// Initialize Supabase Client
// The Supabase library is loaded from CDN and available as window.supabase
(function () {
    try {
        var supabaseClient;

        // If in an iframe, try to inherit the parent's client FIRST
        // This way if the CDN fails to load in the iframe, we still get a working client
        try {
            if (window.parent && window.parent !== window && window.parent.supabase && typeof window.parent.supabase.from === 'function') {
                console.log('Inheriting Supabase client from parent window.');
                supabaseClient = window.parent.supabase;
            }
        } catch (e) {
            console.warn('Could not access parent window for Supabase client:', e);
        }

        if (!supabaseClient) {
            var lib = window.supabase;

            if (!lib || !lib.createClient) {
                console.error('Supabase library not found! Primary CDN likely failed.');
                return;
            }

            console.log('Creating new Supabase client instance.');
            
            var customFetch = async function(url, options) {
                if (window.systemThrottleDelay && window.systemThrottleDelay > 0) {
                    await new Promise(r => setTimeout(r, window.systemThrottleDelay));
                }
                return fetch(url, options);
            };

            supabaseClient = lib.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
                global: { fetch: customFetch },
                auth: {
                    autoRefreshToken: true,
                    persistSession: true,
                    detectSessionInUrl: false,
                    flowType: 'implicit',
                    storageKey: 'supabase.auth.token'
                }
            });
        }

        // Make it globally accessible in multiple ways to ensure scripts find it
        window.supabase = supabaseClient;
        window.supabaseClient = supabaseClient;

        // Also ensure a simple 'supabase' variable exists in the global scope
        if (typeof window !== 'undefined') {
            window['supabase'] = supabaseClient;
        }

        console.log('Supabase Client initialized successfully.');

        // Warm-up ping to prevent cold-start delay on first query
        fetch(SUPABASE_URL + '/rest/v1/', {
            headers: { 'apikey': SUPABASE_ANON_KEY }
        }).catch(function () {});

        // Suppress AbortError from Supabase's internal operations
        window.addEventListener('unhandledrejection', function (event) {
            if (event.reason && event.reason.name === 'AbortError') {
                // Silently prevent AbortError from appearing in console
                event.preventDefault();
            }
        });

        // Dispatch ready event for other modules (like AppConfig)
        window.dispatchEvent(new CustomEvent('supabaseClientReady'));

    } catch (error) {
        console.error('Failed to initialize Supabase client:', error);
        // Don't throw - allow page to continue loading
    }
})();
