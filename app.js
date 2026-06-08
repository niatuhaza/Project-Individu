/* ==========================================
   BAYARWATT - MAIN CORE APP & ROUTER
   ========================================== */

(function() {
  // Global App State
  const AppState = {
    currentPage: null,
    routes: {
      'dashboard': window.DashboardPage,
      'bills': window.BillsPage,
      'payment': window.PaymentPage,
      'analytics': window.AnalyticsPage,
      'settings': window.SettingsPage
    }
  };

  // App Initialization
  function initApp() {
    // 1. Initialize data store
    window.DataStore.init();

    // 2. Load Visual Theme
    const savedTheme = localStorage.getItem('bayarwatt_theme');
    if (savedTheme) {
      document.documentElement.setAttribute('data-theme', savedTheme);
    } else {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
    }

    // 3. Initialize Notification Engine
    window.NotificationEngine.init();

    // 4. Setup Global Event Listeners
    setupGlobalEventListeners();

    // 5. Run router for first load
    handleRoute();
  }

  // Setup Global Event Handlers
  function setupGlobalEventListeners() {
    // Hash change routing
    window.addEventListener('hashchange', handleRoute);

    // Auth state changes handler
    window.addEventListener('auth:change', (e) => {
      const { isLoggedIn, user } = e.detail;
      if (isLoggedIn) {
        document.getElementById('auth-screen').style.display = 'none';
        document.getElementById('app-shell').style.display = 'flex';
        updateAppShellInfo(user);
        window.NotificationEngine.updateBellBadge();
      } else {
        document.getElementById('app-shell').style.display = 'none';
        document.getElementById('auth-screen').style.display = 'flex';
        renderDemoPersonas();
      }
    });

    // Sidebar overlay click (mobile)
    document.getElementById('sidebar-overlay').onclick = toggleMobileSidebar;
    document.getElementById('hamburger-btn').onclick = toggleMobileSidebar;

    // Bell notification dropdown toggle
    const bellBtn = document.getElementById('notification-bell');
    const notifDropdown = document.getElementById('notification-dropdown');
    
    bellBtn.onclick = (e) => {
      e.stopPropagation();
      const isVisible = notifDropdown.style.display === 'block';
      if (!isVisible) {
        window.NotificationEngine.renderNotificationCenter();
        notifDropdown.style.display = 'block';
      } else {
        notifDropdown.style.display = 'none';
      }
    };

    // Close notifications dropdown on click outside
    document.addEventListener('click', (e) => {
      if (!notifDropdown.contains(e.target) && e.target !== bellBtn && !bellBtn.contains(e.target)) {
        notifDropdown.style.display = 'none';
      }
    });

    // Mark all read button
    document.getElementById('mark-all-read').onclick = (e) => {
      e.stopPropagation();
      window.DataStore.getNotifications().forEach(n => n.read = true);
      window.DataStore._save();
      window.NotificationEngine.updateBellBadge();
      window.NotificationEngine.renderNotificationCenter();
      window.Toast.success('Semua notifikasi ditandai dibaca.');
    };

    // Theme toggle button in header
    document.getElementById('theme-toggle').onclick = () => {
      const currentTheme = document.documentElement.getAttribute('data-theme');
      const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', newTheme);
      localStorage.setItem('bayarwatt_theme', newTheme);
      window.Toast.success(`Tema ${newTheme === 'dark' ? 'Gelap' : 'Terang'} diaktifkan!`);
    };

    // Logout button click
    document.getElementById('btn-logout').onclick = () => {
      window.Modal.confirm({
        title: 'Keluar Aplikasi',
        message: 'Apakah Anda yakin ingin keluar dari akun BayarWatt?',
        icon: 'warning',
        confirmText: 'Keluar',
        cancelText: 'Batal',
        onConfirm: () => {
          window.Auth.logout();
        }
      });
    };

    // Global Search
    const searchInput = document.getElementById('global-search');
    searchInput.oninput = window.Utils.debounce((e) => {
      const query = e.target.value.trim().toLowerCase();
      if (!query) return;

      // If on bills page, auto apply search filter
      if (window.location.hash.startsWith('#/bills')) {
        const localSearch = document.getElementById('search-bill-input');
        if (localSearch) {
          localSearch.value = query;
          localSearch.dispatchEvent(new Event('input'));
        }
      } else {
        // Redirect to bills search
        window.location.hash = `#/bills`;
        setTimeout(() => {
          const localSearch = document.getElementById('search-bill-input');
          if (localSearch) {
            localSearch.value = query;
            localSearch.dispatchEvent(new Event('input'));
          }
        }, 300);
      }
    }, 300);

    // Login Form Submit
    document.getElementById('login-form').onsubmit = (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value.trim();
      const password = document.getElementById('login-password').value;

      if (!email || !password) {
        window.Toast.error('Email dan kata sandi harus diisi!');
        return;
      }

      window.Auth.login(email, password);
      window.location.hash = '#/dashboard';
    };
  }

  // Handle Hash Routing
  function handleRoute() {
    const hash = window.location.hash || '#/dashboard';
    
    // Auth route guard
    if (hash === '#/login' || !window.Auth.isLoggedIn()) {
      if (window.Auth.isLoggedIn()) {
        window.location.hash = '#/dashboard';
        return;
      }
      
      // Clear main view and show login panel
      document.getElementById('app-shell').style.display = 'none';
      document.getElementById('auth-screen').style.display = 'flex';
      renderDemoPersonas();
      return;
    }

    // Standard logged in app views
    document.getElementById('auth-screen').style.display = 'none';
    document.getElementById('app-shell').style.display = 'flex';

    const pageName = hash.replace('#/', '').split('?')[0];
    const pageObj = AppState.routes[pageName];

    if (!pageObj) {
      // Route not found fallback
      window.location.hash = '#/dashboard';
      return;
    }

    // Clean up current page before transition
    if (AppState.currentPage && typeof AppState.currentPage.destroy === 'function') {
      AppState.currentPage.destroy();
    }

    // Toggle menu items active style
    updateActiveSidebarLink(pageName);

    // Show loading skeleton
    const loadingScreen = document.getElementById('page-loading');
    const contentScreen = document.getElementById('page-content');
    loadingScreen.style.display = 'flex';
    contentScreen.style.opacity = '0';

    // Simulated short server delay for page transition smooth loading
    setTimeout(() => {
      contentScreen.innerHTML = pageObj.render();
      pageObj.init();
      AppState.currentPage = pageObj;
      
      loadingScreen.style.display = 'none';
      contentScreen.style.opacity = '1';
      
      // Update sidebar shell user data
      const user = window.Auth.getCurrentUser();
      updateAppShellInfo(user);
      
      // Collapse sidebar on route switch (mobile)
      const sidebar = document.getElementById('sidebar');
      if (sidebar.classList.contains('active')) {
        toggleMobileSidebar();
      }
    }, 250);
  }

  // Update App Shell user info
  function updateAppShellInfo(user) {
    if (!user) return;
    document.getElementById('sidebar-user-name').textContent = user.name;
    document.getElementById('sidebar-user-role').textContent = user.role;
    document.getElementById('sidebar-avatar').textContent = user.avatar;
  }

  // Sidebar link highlight toggle
  function updateActiveSidebarLink(pageName) {
    const navLinks = document.querySelectorAll('.sidebar-link');
    navLinks.forEach(link => {
      if (link.dataset.page === pageName) {
        link.classList.add('active');
      } else {
        link.classList.remove('active');
      }
    });
  }

  // Mobile sidebar drawer animation toggle
  function toggleMobileSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    
    sidebar.classList.toggle('active');
    overlay.classList.toggle('active');
  }

  // Render quick selector personas in Login Screen
  function renderDemoPersonas() {
    const container = document.getElementById('persona-selector');
    if (!container) return;

    const personas = window.DataStore.getPersonas();
    container.innerHTML = personas.map(p => `
      <button class="persona-btn" data-id="${p.id}">
        <div class="persona-btn-avatar">${p.avatar}</div>
        <div class="persona-btn-info">
          <span class="persona-btn-name">${p.name}</span>
          <span class="persona-btn-desc">${p.role} (${p.accounts.length} Meteran)</span>
        </div>
      </button>
    `).join('');

    // Attach click events
    container.querySelectorAll('.persona-btn').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.id;
        window.Auth.loginAsPersona(id);
        window.location.hash = '#/dashboard';
      };
    });
  }

  // Start app on DOMContentLoaded
  document.addEventListener('DOMContentLoaded', initApp);
})();
