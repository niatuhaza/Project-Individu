/* ==========================================
   BAYARWATT - NOTIFICATION ENGINE
   ========================================== */

(function() {
  const NOTIF_PERM_DISMISSED = 'bayarwatt_notif_perm_dismissed';

  const NotificationEngine = {
    init() {
      // Check permission on startup
      this.checkPermissionBanner();
      
      // Auto scan bills to generate deadline notifications on init
      this.checkDeadlines();
    },

    checkPermissionBanner() {
      const banner = document.getElementById('notif-permission-banner');
      if (!banner) return;

      const dismissed = localStorage.getItem(NOTIF_PERM_DISMISSED);
      if (Notification && Notification.permission === 'default' && !dismissed) {
        banner.style.display = 'block';
        
        document.getElementById('enable-notifications').onclick = async () => {
          const perm = await Notification.requestPermission();
          banner.style.display = 'none';
          if (perm === 'granted') {
            window.Toast.success('Notifikasi push browser diaktifkan!');
            this.sendBrowserNotification('Notifikasi Aktif', 'Terima kasih telah mengaktifkan notifikasi tenggat BayarWatt! ⚡');
          }
        };
        
        document.getElementById('dismiss-notifications').onclick = () => {
          localStorage.setItem(NOTIF_PERM_DISMISSED, 'true');
          banner.style.display = 'none';
        };
      } else {
        banner.style.display = 'none';
      }
    },

    async requestBrowserPermission() {
      if (!Notification) return false;
      const perm = await Notification.requestPermission();
      this.checkPermissionBanner();
      return perm === 'granted';
    },

    sendBrowserNotification(title, body) {
      if (Notification && Notification.permission === 'granted') {
        try {
          new Notification(title, {
            body: body,
            icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="20" fill="%230066FF"/><path d="M55 20L30 55h18l-5 25 25-35H50l5-25z" fill="%23fff"/></svg>'
          });
        } catch (e) {
          console.error('Failed to show push notification:', e);
        }
      }
    },

    checkDeadlines() {
      const bills = window.DataStore.getBills({ status: 'belum_bayar' });
      const currentNotifications = window.DataStore.getNotifications();
      let newCount = 0;

      bills.forEach(bill => {
        const dueDate = new Date(bill.dueDate);
        const daysRemaining = window.Utils.daysUntil(dueDate);
        
        let shouldNotify = false;
        let severity = 'info';
        let title = '';
        let message = '';
        
        // Match specific PLN deadlines (H-7, H-3, H-1, H-0, H+1)
        if (daysRemaining === 7) {
          shouldNotify = true;
          severity = 'info';
          title = 'Tagihan Jatuh Tempo H-7';
          message = `Tagihan listrik ${bill.period} (${bill.customerId}) sebesar ${window.Utils.formatRupiah(bill.totalAmount)} jatuh tempo dalam 7 hari (20 ${bill.period}).`;
        } else if (daysRemaining === 3) {
          shouldNotify = true;
          severity = 'warning';
          title = 'Tagihan Jatuh Tempo H-3';
          message = `Segera bayar! Tagihan listrik ${bill.period} sebesar ${window.Utils.formatRupiah(bill.totalAmount)} jatuh tempo dalam 3 hari.`;
        } else if (daysRemaining === 1) {
          shouldNotify = true;
          severity = 'urgent';
          title = 'Penting: Jatuh Tempo Besok!';
          message = `BESOK jatuh tempo! Bayar tagihan ${window.Utils.formatRupiah(bill.totalAmount)} sekarang untuk menghindari denda keterlambatan.`;
        } else if (daysRemaining === 0) {
          shouldNotify = true;
          severity = 'danger';
          title = '🚨 Jatuh Tempo Hari Ini!';
          message = `HARI INI batas akhir pembayaran tagihan listrik Rp ${window.Utils.formatRupiah(bill.totalAmount)}. Bayar segera!`;
        } else if (daysRemaining < 0) {
          shouldNotify = true;
          severity = 'overdue';
          title = '⚠️ Tagihan Lewat Jatuh Tempo!';
          message = `Tagihan listrik Anda telah lewat jatuh tempo. Harap bayar denda & tagihan Rp ${window.Utils.formatRupiah(bill.totalAmount)} segera untuk menghindari pemutusan sementara.`;
        }

        if (shouldNotify) {
          // Check if we already notified for this bill at this deadline severity
          const alreadyNotified = currentNotifications.some(n => 
            n.billId === bill.id && 
            n.severity === severity
          );

          if (!alreadyNotified) {
            const notif = {
              id: 'notif_' + window.Utils.generateId(),
              type: 'deadline',
              severity: severity,
              title: title,
              message: message,
              billId: bill.id,
              read: false,
              createdAt: new Date().toISOString()
            };
            window.DataStore.addNotification(notif);
            newCount++;
            
            // Send push notification for high severity alerts
            if (['urgent', 'danger', 'overdue'].includes(severity)) {
              this.sendBrowserNotification(title, message);
            }
          }
        }
      });

      if (newCount > 0 && window.Toast) {
        window.Toast.info(`Anda memiliki ${newCount} notifikasi tenggat baru.`);
      }

      this.updateBellBadge();
    },

    updateBellBadge() {
      const badge = document.getElementById('notification-count');
      if (!badge) return;

      const unreadCount = window.DataStore.getNotifications().filter(n => !n.read).length;
      if (unreadCount > 0) {
        badge.textContent = unreadCount;
        badge.style.display = 'block';
      } else {
        badge.style.display = 'none';
      }
    },

    renderNotificationCenter() {
      const listContainer = document.getElementById('notification-list');
      if (!listContainer) return;

      const notifications = window.DataStore.getNotifications();
      
      if (notifications.length === 0) {
        listContainer.innerHTML = `
          <div class="notif-empty">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="32" height="32" style="margin-bottom:0.5rem; opacity:0.5;"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
            <p>Tidak ada notifikasi</p>
          </div>
        `;
        return;
      }

      // Sort newest first
      const sortedNotifs = [...notifications].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      listContainer.innerHTML = sortedNotifs.map(notif => {
        const severityColor = this._getColor(notif.severity);
        const iconSvg = this._getIcon(notif.severity);
        
        return `
          <div class="notification-item ${notif.read ? '' : 'unread'}" data-id="${notif.id}" data-bill-id="${notif.billId}">
            <div class="notif-icon" style="background: ${severityColor}15; color: ${severityColor};">
              ${iconSvg}
            </div>
            <div class="notif-details">
              <span class="notif-title">${notif.title}</span>
              <span class="notif-msg">${notif.message}</span>
              <span class="notif-time">${window.Utils.formatDate(new Date(notif.createdAt), 'relative')}</span>
            </div>
          </div>
        `;
      }).join('');

      // Add click handlers
      listContainer.querySelectorAll('.notification-item').forEach(item => {
        item.onclick = () => {
          const id = item.dataset.id;
          const billId = item.dataset.billId;
          
          window.DataStore.markNotificationRead(id);
          this.updateBellBadge();
          
          // Close dropdown
          const dropdown = document.getElementById('notification-dropdown');
          if (dropdown) dropdown.style.display = 'none';

          // Route to bill details or payment page
          window.location.hash = `#/bills`;
          
          // Auto trigger detail modal for the bill after hash changes
          setTimeout(() => {
            if (window.BillsPage && typeof window.BillsPage.showBillDetails === 'function') {
              window.BillsPage.showBillDetails(billId);
            }
          }, 300);
        };
      });
    },

    renderTimeline(containerEl) {
      if (!containerEl) return;

      const activeBill = window.DataStore.getBills({ status: 'belum_bayar' })[0];
      
      if (!activeBill) {
        containerEl.innerHTML = `
          <div class="empty-state" style="text-align:center; padding: 2rem;">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="40" height="40" style="margin-bottom:0.75rem; color:var(--success);"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 14 14"/></svg>
            <p style="font-weight:600; color:var(--text-primary); margin-bottom:0.25rem;">Semua Tagihan Lunas</p>
            <p style="font-size:var(--font-xs); color:var(--text-secondary);">Tidak ada tagihan jatuh tempo yang perlu dipantau.</p>
          </div>
        `;
        return;
      }

      const daysRemaining = window.Utils.daysUntil(new Date(activeBill.dueDate));
      
      // Determine stages state
      const stages = [
        { key: 'h7', label: 'H-7 (Pengingat)', days: 7, desc: 'Notifikasi awal dikirim' },
        { key: 'h3', label: 'H-3 (Peringatan)', days: 3, desc: 'Notifikasi peringatan dikirim' },
        { key: 'h1', label: 'H-1 (Mendesak)', days: 1, desc: 'Denda akan segera berlaku' },
        { key: 'h0', label: 'H-0 (Jatuh Tempo)', days: 0, desc: 'Batas akhir pembayaran' },
        { key: 'overdue', label: 'H+1 (Terlambat)', days: -1, desc: 'Denda berlaku & risiko putus' }
      ];

      let currentStageIndex = -1;
      if (daysRemaining > 7) {
        currentStageIndex = -1; // Before timeline starts
      } else if (daysRemaining <= 7 && daysRemaining > 3) {
        currentStageIndex = 0;
      } else if (daysRemaining <= 3 && daysRemaining > 1) {
        currentStageIndex = 1;
      } else if (daysRemaining === 1) {
        currentStageIndex = 2;
      } else if (daysRemaining === 0) {
        currentStageIndex = 3;
      } else {
        currentStageIndex = 4;
      }

      const timelineHtml = `
        <div class="notification-timeline">
          ${stages.map((stage, idx) => {
            let stateClass = '';
            let dotContent = idx + 1;
            
            if (idx < currentStageIndex) {
              stateClass = 'completed';
              dotContent = '✓';
            } else if (idx === currentStageIndex) {
              stateClass = daysRemaining < 0 ? 'overdue active' : 'active';
            } else {
              stateClass = '';
            }

            return `
              <div class="timeline-item ${stateClass}">
                <div class="timeline-dot">${dotContent}</div>
                <div class="timeline-content">
                  <div class="timeline-title">${stage.label}</div>
                  <div class="timeline-desc">${stage.desc}</div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;

      containerEl.innerHTML = timelineHtml;
    },

    _getIcon(severity) {
      switch(severity) {
        case 'info':
          return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`;
        case 'warning':
          return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
        case 'urgent':
        case 'danger':
          return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;
        case 'overdue':
          return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
        default:
          return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
      }
    },

    _getColor(severity) {
      switch(severity) {
        case 'info': return 'var(--info)';
        case 'warning': return 'var(--warning)';
        case 'urgent': return '#F59E0B'; // Darker orange
        case 'danger': return 'var(--danger)';
        case 'overdue': return '#BE123C'; // Deep crimson
        default: return 'var(--primary)';
      }
    }
  };

  window.NotificationEngine = NotificationEngine;
})();
