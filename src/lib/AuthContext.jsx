import React, { createContext, useState, useContext, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { appParams } from '@/lib/app-params';
import { useNavigate } from 'react-router-dom';
import { createAxiosClient } from '@base44/sdk/dist/utils/axios-client';
import { IS_LOCAL } from '@/api/backendMode';

const AuthContext = createContext();

const basePath = () => (typeof appParams.basePath === 'string' ? appParams.basePath : '');

const LOAD_TIMEOUT_MS = 8000;

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [isLoadingPublicSettings, setIsLoadingPublicSettings] = useState(true);
  const [authError, setAuthError] = useState(null);
  const [appPublicSettings, setAppPublicSettings] = useState(null); // Contains only { id, public_settings }
  const loadFinishedRef = useRef(false);
  // PERF (Fix 2): in-app redirect instead of full reload. AuthProvider is rendered inside <Router> (App.jsx RouteGate).
  const navigate = useNavigate();

  useEffect(() => {
    loadFinishedRef.current = false;
    checkAppState();
    // Prevent endless blank loading: after 12s show error so user sees something
    const t = setTimeout(() => {
      if (loadFinishedRef.current) return;
      loadFinishedRef.current = true;
      setAuthError({ type: 'unknown', message: 'Loading timed out. Check your connection and refresh.' });
      setIsLoadingPublicSettings(false);
      setIsLoadingAuth(false);
    }, LOAD_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, []);

  const checkAppState = async () => {
    try {
      setIsLoadingPublicSettings(true);
      setAuthError(null);

      if (IS_LOCAL) {
        // Local edition: no Base44 public-settings call; LocalAuthGate already signed the user in on the gateway.
        setAppPublicSettings({ id: 'mygsis-local', public_settings: {} });
        const hadUser = await checkUserAuth();
        loadFinishedRef.current = true;
        setIsLoadingPublicSettings(false);
        if (!hadUser) {
          setIsLoadingAuth(false);
          setAuthError({ type: 'auth_required', message: 'Authentication required' });
        }
        return;
      }

      const appClient = createAxiosClient({
        baseURL: `/api/apps/public`,
        headers: {
          'X-App-Id': appParams.appId
        },
        token: appParams.token,
        interceptResponses: true
      });

      try {
        const publicSettings = await appClient.get(`/prod/public-settings/by-id/${appParams.appId}`);
        setAppPublicSettings(publicSettings);
      } catch (appError) {
        console.error('App state check failed:', appError);
        const hadUser = await checkUserAuth();
        if (hadUser) {
          loadFinishedRef.current = true;
          setIsLoadingPublicSettings(false);
          return;
        }
        loadFinishedRef.current = true;
        if (appError.status === 403 && appError.data?.extra_data?.reason) {
          const reason = appError.data.extra_data.reason;
          if (reason === 'auth_required') {
            setAuthError({ type: 'auth_required', message: 'Authentication required' });
          } else if (reason === 'user_not_registered') {
            setAuthError({ type: 'user_not_registered', message: 'User not registered for this app' });
          } else {
            setAuthError({ type: reason, message: appError.message });
          }
        } else {
          setAuthError({ type: 'unknown', message: appError.message || 'Failed to load app' });
        }
        setIsLoadingPublicSettings(false);
        setIsLoadingAuth(false);
        return;
      }

      // Always run auth (Supabase login doesn't set appParams.token)
      const hadUser = await checkUserAuth();
      loadFinishedRef.current = true;
      setIsLoadingPublicSettings(false);
      if (!hadUser) setIsLoadingAuth(false);
    } catch (error) {
      console.error('Unexpected error:', error);
      loadFinishedRef.current = true;
      setAuthError({
        type: 'unknown',
        message: error.message || 'An unexpected error occurred'
      });
      setIsLoadingPublicSettings(false);
      setIsLoadingAuth(false);
    }
  };

  const PORTAL_ROLE_KEY = 'mygsis_portal_role';

  const resolveRole = async (currentUser) => {
    const email = (currentUser?.email || currentUser?.user?.email || '').trim().toLowerCase() || null;
    const base44Role = (currentUser?.role || '').toLowerCase(); // Base44 backend: only "user" | "admin"

    // Mapping: Base44 admin → our admin (full workspace). Base44 user → our technician or client (never admin).
    let role = null;

    // 1) Explicit choice (sessionStorage / URL) — but Base44 "user" can only be technician or client, never admin
    if (typeof sessionStorage !== 'undefined') {
      try {
        const stored = sessionStorage.getItem(PORTAL_ROLE_KEY);
        if (stored === 'technician' || stored === 'client') role = stored;
        if (stored === 'admin' && base44Role === 'admin') role = 'admin'; // only trust admin when Base44 says admin
      } catch (_) {}
    }

    // 2) Base44 "admin" → our admin (full workspace). Base44 "user" → always technician or client below.
    if (!role && base44Role === 'admin') {
      role = 'admin';
      try { sessionStorage.setItem(PORTAL_ROLE_KEY, 'admin'); } catch (_) {}
    }

    // 3) Base44 "user" → technician or client: infer from Worker/TechnicianProfile (tech) or organization_id (client)
    if (!role && email) {
      try {
        const list = await base44.entities.Worker.list().catch(() => []);
        const arr = Array.isArray(list) ? list : [];
        if (arr.some((w) => (w.email || '').toLowerCase() === email)) {
          role = 'technician';
          try { sessionStorage.setItem(PORTAL_ROLE_KEY, 'technician'); } catch (_) {}
        }
      } catch (_) {}
      if (!role && currentUser?.organization_id) {
        try {
          const workersWithOrg = await base44.entities.Worker.filter({ email, organization_id: currentUser.organization_id }).catch(() => []);
          if (Array.isArray(workersWithOrg) && workersWithOrg.length > 0) {
            role = 'technician';
            try { sessionStorage.setItem(PORTAL_ROLE_KEY, 'technician'); } catch (_) {}
          }
        } catch (_) {}
      }
      if (!role) {
        try {
          const workersAny = await base44.entities.Worker.filter({ email }).catch(() => []);
          if (Array.isArray(workersAny) && workersAny.length > 0) {
            role = 'technician';
            try { sessionStorage.setItem(PORTAL_ROLE_KEY, 'technician'); } catch (_) {}
          }
        } catch (_) {}
      }
      if (!role && base44.entities.TechnicianProfile && typeof base44.entities.TechnicianProfile.filter === 'function') {
        try {
          const profiles = await base44.entities.TechnicianProfile.filter({ email }).then((r) => (Array.isArray(r) ? r : [])).catch(() => []);
          if (profiles.length > 0) {
            role = 'technician';
            try { sessionStorage.setItem(PORTAL_ROLE_KEY, 'technician'); } catch (_) {}
          }
        } catch (_) {}
      }
    }

    // 4) In org but not in Worker: default to technician (so techs see Tech Portal). Only client when they chose "Join as Client" (sessionStorage already set in step 1).
    if (!role && currentUser?.organization_id) {
      role = 'technician';
      try { sessionStorage.setItem(PORTAL_ROLE_KEY, 'technician'); } catch (_) {}
    }

    // 5) Fallback (only reached with no org): ONBOARDING FIX - 'pending' (not technician), not persisted.
    if (!role) {
      role = 'pending';
    }
    // ONBOARDING FIX: no org => never technician/client; RoleGuard sends 'pending' to Onboarding.
    if (!currentUser?.organization_id && role !== 'admin') role = 'pending';
    return role;
  };

  const checkUserAuth = async () => {
    try {
      setIsLoadingAuth(true);
      // Base44 controls auth — no Supabase auth
      const currentUser = await base44.auth.me();
      if (!currentUser) {
        setIsLoadingAuth(false);
        setIsAuthenticated(false);
        return false;
      }
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const portal = params.get('portal');
        if (portal === 'technician' || portal === 'client' || portal === 'admin') {
          try { sessionStorage.setItem(PORTAL_ROLE_KEY, portal); } catch (_) {}
        }
      }
      const role = await resolveRole(currentUser);
      const userWithRole = { ...currentUser, role };
      setUser(userWithRole);
      setIsAuthenticated(true);
      setIsLoadingAuth(false);
      try {
        const base = (typeof appParams.basePath === 'string' ? appParams.basePath : '').replace(/\/$/, '') || '';
        const path = (typeof window !== 'undefined' && window.location.pathname).replace(new RegExp('^' + (base || '')), '') || '/';
        const segment = path.replace(/^\/+/, '').split('/')[0] || 'Home';
        // FIX (tech loop): only send techs/clients to their portal from the landing entry points.
        // Previously any non-portal URL (e.g. /Calendar, /TimeCards, /Onboarding) triggered a full reload,
        // which re-ran checkUserAuth and fed the reload loop. RoleGuard handles disallowed pages client-side.
        const isEntry = segment === 'Home' || segment === 'Login' || segment === 'Landing';
        if (isEntry && role === 'technician') {
          navigate('/TechnicianPortal', { replace: true }); // Router basename supplies base
        } else if (isEntry && role === 'client') {
          navigate('/ClientPortal', { replace: true });
        }
      } catch (_) {}
      return true;
    } catch (error) {
      console.error('User auth check failed:', error);
      setIsLoadingAuth(false);
      setIsAuthenticated(false);
      if (error.status === 401 || error.status === 403) {
        setAuthError({
          type: 'auth_required',
          message: 'Authentication required'
        });
      }
      return false;
    }
  };

  const logout = (shouldRedirect = true) => {
    setUser(null);
    setIsAuthenticated(false);
    try { if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(PORTAL_ROLE_KEY); } catch (_) {}

    if (shouldRedirect) {
      const appRoot = `${window.location.origin}${basePath()}/`;
      base44.auth.logout(appRoot);
    } else {
      base44.auth.logout();
    }
  };

  const navigateToLogin = () => {
    const homeUrl = `${window.location.origin}${basePath()}/Home`;
    base44.auth.redirectToLogin(homeUrl);
  };

  return (
    <AuthContext.Provider value={{ 
      user, 
      isAuthenticated, 
      isLoadingAuth,
      isLoadingPublicSettings,
      authError,
      appPublicSettings,
      logout,
      navigateToLogin,
      checkAppState,
      refreshUser: checkUserAuth // ONBOARDING FIX: safe now that App.jsx keeps routes mounted
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
