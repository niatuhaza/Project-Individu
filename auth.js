/**
 * BayarWatt - Authentication Module
 * 
 * Auth simulation for demo purposes. Manages user sessions with localStorage
 * persistence, supports quick-login as demo personas, and emits custom events
 * on auth state changes.
 * 
 * All methods are exposed globally via window.Auth.
 */

(function () {
  'use strict';

  // ─── Constants ────────────────────────────────────────────────────────────────

  const SESSION_KEY = 'bayarwatt_session';
  const SESSION_DURATION = 24 * 60 * 60 * 1000; // 24 hours

  // ─── Internal Helpers ─────────────────────────────────────────────────────────

  /**
   * Emit an auth:change custom event on the window.
   * @private
   * @param {'login'|'logout'|'register'} action - The auth action
   * @param {Object|null} user - The user data (null on logout)
   */
  function _emitAuthChange(action, user) {
    window.dispatchEvent(new CustomEvent('auth:change', {
      detail: { action, user, timestamp: Date.now() },
    }));
  }

  /**
   * Save session data to localStorage.
   * @private
   * @param {Object} sessionData
   */
  function _saveSession(sessionData) {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(sessionData));
    } catch (e) {
      console.warn('[Auth] Failed to save session:', e.message);
    }
  }

  /**
   * Clear the session from localStorage.
   * @private
   */
  function _clearSession() {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch (e) {
      console.warn('[Auth] Failed to clear session:', e.message);
    }
  }

  /**
   * Read the raw session from localStorage.
   * @private
   * @returns {Object|null}
   */
  function _readSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      console.warn('[Auth] Failed to read session:', e.message);
      return null;
    }
  }

  // ─── Public API ───────────────────────────────────────────────────────────────

  /**
   * Check if a user is currently logged in with a valid session.
   * Sessions expire after 24 hours.
   * 
   * @returns {boolean} True if logged in with a valid, non-expired session
   */
  function isLoggedIn() {
    const session = _readSession();
    if (!session) return false;

    // Check session expiry
    if (session.expiresAt && Date.now() > session.expiresAt) {
      console.log('[Auth] Session expired, clearing.');
      _clearSession();
      _emitAuthChange('logout', null);
      return false;
    }

    return true;
  }

  /**
   * Simulate a login with email and password.
   * For demo purposes, any email/password combination works.
   * The system will try to match the email to a known persona first.
   * 
   * @param {string} email - User's email address
   * @param {string} password - User's password (not validated in demo)
   * @returns {Object} Result with { success, user, message }
   * 
   * @example
   * const result = Auth.login('budi.santoso@email.com', 'demo123');
   * if (result.success) console.log('Logged in as:', result.user.name);
   */
  function login(email, password) {
    // Basic validation
    if (!email || !email.includes('@')) {
      return {
        success: false,
        user: null,
        message: 'Masukkan alamat email yang valid.',
      };
    }

    if (!password || password.length < 1) {
      return {
        success: false,
        user: null,
        message: 'Masukkan kata sandi Anda.',
      };
    }

    // Try to match email to a known persona
    let persona = null;
    if (typeof window.DataStore !== 'undefined') {
      const personas = window.DataStore.getPersonas();
      persona = personas.find(
        p => p.email.toLowerCase() === email.toLowerCase()
      );
    }

    // If no persona match, create a generic user from the first persona
    if (!persona) {
      if (typeof window.DataStore !== 'undefined') {
        const personas = window.DataStore.getPersonas();
        persona = personas[0]; // Default to first persona
      } else {
        persona = {
          id: 'persona_generic',
          name: email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
          email: email,
          phone: '-',
          role: 'Pengguna',
          description: 'Pengguna BayarWatt',
        };
      }
    }

    // Set as current user in DataStore
    if (typeof window.DataStore !== 'undefined') {
      window.DataStore.setCurrentUser(persona.id);
    }

    // Create session
    const session = {
      userId: persona.id,
      name: persona.name,
      email: persona.email || email,
      phone: persona.phone,
      role: persona.role,
      avatar: persona.avatar || null,
      loginAt: Date.now(),
      expiresAt: Date.now() + SESSION_DURATION,
      loginMethod: 'email',
    };

    _saveSession(session);
    _emitAuthChange('login', session);

    console.log(`[Auth] Logged in as: ${session.name} (${session.email})`);

    return {
      success: true,
      user: session,
      message: `Selamat datang, ${persona.name}!`,
    };
  }

  /**
   * Quick login as a demo persona without email/password.
   * Useful for the demo account selector on the login page.
   * 
   * @param {string} personaId - The persona ID (e.g., 'persona_budi')
   * @returns {Object} Result with { success, user, message }
   * 
   * @example
   * Auth.loginAsPersona('persona_sari');
   */
  function loginAsPersona(personaId) {
    if (typeof window.DataStore === 'undefined') {
      return {
        success: false,
        user: null,
        message: 'DataStore belum diinisialisasi.',
      };
    }

    const personas = window.DataStore.getPersonas();
    const persona = personas.find(p => p.id === personaId);

    if (!persona) {
      return {
        success: false,
        user: null,
        message: 'Akun demo tidak ditemukan.',
      };
    }

    // Set in DataStore
    window.DataStore.setCurrentUser(persona.id);

    // Create session
    const session = {
      userId: persona.id,
      name: persona.name,
      email: persona.email,
      phone: persona.phone,
      role: persona.role,
      avatar: persona.avatar || null,
      loginAt: Date.now(),
      expiresAt: Date.now() + SESSION_DURATION,
      loginMethod: 'demo',
    };

    _saveSession(session);
    _emitAuthChange('login', session);

    console.log(`[Auth] Quick login as persona: ${session.name}`);

    return {
      success: true,
      user: session,
      message: `Masuk sebagai ${persona.name} (${persona.description}).`,
    };
  }

  /**
   * Log out the current user. Clears session and redirects to login.
   * 
   * @param {boolean} [redirect=true] - Whether to redirect to login page
   */
  function logout(redirect = true) {
    const session = _readSession();
    const userName = session ? session.name : 'Pengguna';

    _clearSession();
    _emitAuthChange('logout', null);

    console.log(`[Auth] Logged out: ${userName}`);

    if (redirect) {
      // Use hash-based routing to navigate to login
      window.location.hash = '#/login';
    }
  }

  /**
   * Get the current authenticated user info from the session.
   * Returns null if not logged in.
   * 
   * @returns {Object|null} User session data or null
   */
  function getCurrentUser() {
    if (!isLoggedIn()) return null;
    const session = _readSession();
    return session;
  }

  /**
   * Simulate user registration.
   * For demo purposes, automatically logs in after registration.
   * 
   * @param {Object} data - Registration data
   * @param {string} data.name - Full name
   * @param {string} data.email - Email address
   * @param {string} data.phone - Phone number
   * @param {string} data.password - Password
   * @returns {Object} Result with { success, user, message }
   * 
   * @example
   * Auth.register({ name: 'Test User', email: 'test@email.com', phone: '081234567890', password: 'demo123' });
   */
  function register(data) {
    // Basic validation
    if (!data.name || data.name.trim().length < 2) {
      return {
        success: false,
        user: null,
        message: 'Nama harus minimal 2 karakter.',
      };
    }

    if (!data.email || !data.email.includes('@')) {
      return {
        success: false,
        user: null,
        message: 'Masukkan alamat email yang valid.',
      };
    }

    if (!data.password || data.password.length < 6) {
      return {
        success: false,
        user: null,
        message: 'Kata sandi harus minimal 6 karakter.',
      };
    }

    // For demo: auto-login with the first persona
    console.log(`[Auth] Registration simulated for: ${data.name} (${data.email})`);

    // Create session (use first persona as base)
    let basePersona = null;
    if (typeof window.DataStore !== 'undefined') {
      const personas = window.DataStore.getPersonas();
      basePersona = personas[0];
      window.DataStore.setCurrentUser(basePersona.id);
    }

    const session = {
      userId: basePersona ? basePersona.id : 'persona_new',
      name: data.name,
      email: data.email,
      phone: data.phone || '-',
      role: 'Pengguna Baru',
      avatar: null,
      loginAt: Date.now(),
      expiresAt: Date.now() + SESSION_DURATION,
      loginMethod: 'register',
    };

    _saveSession(session);
    _emitAuthChange('register', session);

    return {
      success: true,
      user: session,
      message: `Akun berhasil dibuat! Selamat datang, ${data.name}.`,
    };
  }

  /**
   * Get the raw session data from localStorage.
   * Useful for debugging or checking session metadata.
   * 
   * @returns {Object|null} Raw session object or null
   */
  function getSession() {
    return _readSession();
  }

  /**
   * Extend the current session's expiry time.
   * Called on user activity to keep the session alive.
   * 
   * @returns {boolean} True if session was extended
   */
  function extendSession() {
    const session = _readSession();
    if (!session) return false;

    session.expiresAt = Date.now() + SESSION_DURATION;
    _saveSession(session);
    return true;
  }

  /**
   * Get a user-friendly description of the current session.
   * @returns {Object} { isActive, timeRemaining, loginMethod, loginAt }
   */
  function getSessionInfo() {
    const session = _readSession();
    if (!session) {
      return { isActive: false, timeRemaining: 0, loginMethod: null, loginAt: null };
    }

    const now = Date.now();
    const timeRemaining = Math.max(0, session.expiresAt - now);

    return {
      isActive: timeRemaining > 0,
      timeRemaining,
      timeRemainingFormatted: _formatDuration(timeRemaining),
      loginMethod: session.loginMethod,
      loginAt: new Date(session.loginAt).toLocaleString('id-ID'),
    };
  }

  /**
   * Format milliseconds to a human-readable duration string.
   * @private
   */
  function _formatDuration(ms) {
    const hours = Math.floor(ms / (1000 * 60 * 60));
    const minutes = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));
    if (hours > 0) return `${hours} jam ${minutes} menit`;
    return `${minutes} menit`;
  }

  // ─── Auth Guard Helper ────────────────────────────────────────────────────────

  /**
   * Middleware-style auth guard. Checks if user is logged in;
   * if not, redirects to login page.
   * 
   * @returns {boolean} True if authenticated, false if redirected
   */
  function requireAuth() {
    if (isLoggedIn()) return true;

    console.log('[Auth] Auth required, redirecting to login.');
    window.location.hash = '#/login';
    return false;
  }

  // ─── Export ───────────────────────────────────────────────────────────────────

  window.Auth = {
    isLoggedIn,
    login,
    loginAsPersona,
    logout,
    getCurrentUser,
    register,
    getSession,
    extendSession,
    getSessionInfo,
    requireAuth,
  };

})();
