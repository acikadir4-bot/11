// Dashboard JavaScript for EzyagoTrading - Mobile-First Optimized
let firebaseApp = null;
let auth = null;
let database = null;
let currentUser = null;
let botRunning = false;
let apiConnected = false;
let refreshInterval = null;

// Initialize Firebase
async function initializeFirebase() {
    try {
        const firebaseConfig = await window.configLoader.getFirebaseConfig();
        
        if (!firebaseApp) {
            firebaseApp = firebase.initializeApp(firebaseConfig);
            auth = firebase.auth();
            database = firebase.database();
        }
        
        console.log('Firebase initialized successfully');
        return true;
    } catch (error) {
        console.error('Firebase initialization error:', error);
        showToast('Sistem başlatılamadı: ' + error.message, 'error');
        return false;
    }
}

// Check authentication
async function checkAuth() {
    return new Promise((resolve) => {
        auth.onAuthStateChanged(async (user) => {
            if (user) {
                currentUser = user;
                
                // Update user avatar
                const userAvatar = document.getElementById('user-avatar');
                if (userAvatar) {
                    userAvatar.textContent = user.email.charAt(0).toUpperCase();
                }
                
                console.log('User authenticated:', user.uid);
                resolve(true);
            } else {
                console.log('No user authenticated');
                showToast('Oturum süresi doldu. Giriş sayfasına yönlendiriliyorsunuz...', 'warning');
                setTimeout(() => {
                    window.location.href = '/login.html';
                }, 2000);
                resolve(false);
            }
        });
    });
}

// API call helper
async function makeApiCall(endpoint, options = {}) {
    try {
        const token = await currentUser?.getIdToken();
        
        const defaultOptions = {
            headers: {
                'Content-Type': 'application/json',
                ...(token && { 'Authorization': `Bearer ${token}` })
            }
        };

        const mergedOptions = {
            ...defaultOptions,
            ...options,
            headers: { ...defaultOptions.headers, ...options.headers }
        };

        const response = await fetch(endpoint, mergedOptions);
        
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.detail || `HTTP ${response.status}`);
        }

        return await response.json();
    } catch (error) {
        console.error(`API call failed for ${endpoint}:`, error);
        throw error;
    }
}

// Load dashboard data
async function loadDashboardData() {
    try {
        showToast('Veriler yükleniyor...', 'info', 2000);
        
        // Load all dashboard data in one call
        const dashboardData = await makeApiCall('/api/user/dashboard-data');
        
        // Update account stats
        updateAccountStats(dashboardData.account);
        
        // Update API status
        updateApiStatus(dashboardData.api_status);
        
        // Update positions
        renderPositions(dashboardData.positions);
        
        // Update recent activity
        renderRecentActivity(dashboardData.stats);
        
        // Update profile info
        updateProfileInfo(dashboardData.profile);
        
        console.log('Dashboard data loaded successfully');
        
    } catch (error) {
        console.error('Failed to load dashboard data:', error);
        showToast('Veriler yüklenirken hata oluştu: ' + error.message, 'error');
        
        // Show fallback data
        updateAccountStats({
            totalBalance: 0,
            availableBalance: 0,
            unrealizedPnl: 0,
            message: 'Veri yüklenemedi'
        });
    }
}

// Update account statistics
function updateAccountStats(accountData) {
    const totalBalance = document.getElementById('total-balance');
    const totalPnl = document.getElementById('total-pnl');
    const totalTrades = document.getElementById('total-trades');
    const winRate = document.getElementById('win-rate');
    
    if (totalBalance) {
        totalBalance.textContent = formatCurrency(accountData.totalBalance || 0);
    }
    
    if (totalPnl) {
        const pnl = parseFloat(accountData.unrealizedPnl || 0);
        totalPnl.textContent = formatCurrency(pnl);
        totalPnl.className = `stat-value ${pnl >= 0 ? 'profit' : 'loss'}`;
    }
    
    if (totalTrades) {
        totalTrades.textContent = accountData.totalTrades || '0';
    }
    
    if (winRate) {
        winRate.textContent = formatPercentage(accountData.winRate || 0);
    }
}

// Update API status
function updateApiStatus(apiStatus) {
    const apiStatusIndicator = document.getElementById('api-status-indicator');
    const manageApiBtn = document.getElementById('manage-api-btn');
    const tradingSettings = document.getElementById('trading-settings');
    const controlSection = document.getElementById('control-section');
    
    if (apiStatus.hasApiKeys && apiStatus.isConnected) {
        // API connected
        apiStatusIndicator.innerHTML = `
            <i class="fas fa-check-circle"></i>
            <span>API bağlantısı aktif</span>
        `;
        apiStatusIndicator.className = 'api-status-indicator connected';
        
        manageApiBtn.innerHTML = `
            <i class="fas fa-edit"></i>
            API Ayarlarını Düzenle
        `;
        
        tradingSettings.style.display = 'block';
        controlSection.style.display = 'block';
        apiConnected = true;
        
        // Load trading pairs
        loadTradingPairs();
        
    } else if (apiStatus.hasApiKeys && !apiStatus.isConnected) {
        // API error
        apiStatusIndicator.innerHTML = `
            <i class="fas fa-exclamation-triangle"></i>
            <span>API bağlantı hatası</span>
        `;
        apiStatusIndicator.className = 'api-status-indicator error';
        
        manageApiBtn.innerHTML = `
            <i class="fas fa-edit"></i>
            API Ayarlarını Düzenle
        `;
        
        tradingSettings.style.display = 'none';
        controlSection.style.display = 'none';
        apiConnected = false;
        
    } else {
        // No API keys
        apiStatusIndicator.innerHTML = `
            <i class="fas fa-key"></i>
            <span>API anahtarları gerekli</span>
        `;
        apiStatusIndicator.className = 'api-status-indicator error';
        
        manageApiBtn.innerHTML = `
            <i class="fas fa-plus"></i>
            API Anahtarlarını Ekle
        `;
        
        tradingSettings.style.display = 'none';
        controlSection.style.display = 'none';
        apiConnected = false;
    }
}

// Update profile info
function updateProfileInfo(profile) {
    if (profile.subscription) {
        const statusText = document.getElementById('status-message-text');
        if (statusText) {
            const daysRemaining = profile.subscription.daysRemaining || 0;
            if (daysRemaining <= 0) {
                statusText.textContent = 'Abonelik süresi dolmuş. Lütfen yenileyin.';
                statusText.style.color = 'var(--danger)';
            } else if (daysRemaining <= 3) {
                statusText.textContent = `Abonelik ${daysRemaining} gün sonra sona erecek.`;
                statusText.style.color = 'var(--warning)';
            } else {
                statusText.textContent = `Abonelik aktif (${daysRemaining} gün kaldı)`;
                statusText.style.color = 'var(--success)';
            }
        }
    }
}

// Load trading pairs
async function loadTradingPairs() {
    try {
        const pairs = await makeApiCall('/api/bot/trading-pairs');
        const symbolSelect = document.getElementById('symbol-select');
        
        if (symbolSelect && pairs) {
            symbolSelect.innerHTML = '';
            pairs.forEach(pair => {
                const option = document.createElement('option');
                option.value = pair.symbol;
                option.textContent = `${pair.baseAsset}/${pair.quoteAsset}`;
                if (pair.popular) {
                    option.textContent += ' ⭐';
                }
                symbolSelect.appendChild(option);
            });
        }
    } catch (error) {
        console.error('Failed to load trading pairs:', error);
    }
}

// Bot control functions
async function startBot() {
    if (!apiConnected) {
        showToast('Önce API anahtarlarınızı yapılandırın', 'error');
        return;
    }
    
    try {
        const startBtn = document.getElementById('start-bot-btn');
        startBtn.disabled = true;
        startBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Başlatılıyor...';
        
        const botConfig = {
            symbol: document.getElementById('symbol-select').value,
            timeframe: document.getElementById('timeframe-select').value,
            leverage: parseInt(document.getElementById('leverage-select').value),
            order_size: parseFloat(document.getElementById('order-size').value),
            stop_loss: parseFloat(document.getElementById('stop-loss').value),
            take_profit: parseFloat(document.getElementById('take-profit').value)
        };
        
        const response = await makeApiCall('/api/bot/start', {
            method: 'POST',
            body: JSON.stringify(botConfig)
        });
        
        if (response.success) {
            botRunning = true;
            updateBotStatus(true);
            showToast('Bot başarıyla başlatıldı!', 'success');
            startDataRefresh();
        } else {
            throw new Error(response.message || 'Bot başlatılamadı');
        }
    } catch (error) {
        console.error('Failed to start bot:', error);
        showToast(`Bot başlatma hatası: ${error.message}`, 'error');
    } finally {
        const startBtn = document.getElementById('start-bot-btn');
        startBtn.disabled = false;
        startBtn.innerHTML = '<i class="fas fa-play"></i> Bot\'u Başlat';
    }
}

async function stopBot() {
    try {
        const stopBtn = document.getElementById('stop-bot-btn');
        stopBtn.disabled = true;
        stopBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Durduruluyor...';
        
        const response = await makeApiCall('/api/bot/stop', {
            method: 'POST'
        });
        
        if (response.success) {
            botRunning = false;
            updateBotStatus(false);
            showToast('Bot başarıyla durduruldu!', 'success');
            stopDataRefresh();
        } else {
            throw new Error(response.message || 'Bot durdurulamadı');
        }
    } catch (error) {
        console.error('Failed to stop bot:', error);
        showToast(`Bot durdurma hatası: ${error.message}`, 'error');
    } finally {
        const stopBtn = document.getElementById('stop-bot-btn');
        stopBtn.disabled = false;
        stopBtn.innerHTML = '<i class="fas fa-stop"></i> Bot\'u Durdur';
    }
}

// Update bot status UI
function updateBotStatus(isRunning) {
    const statusIndicator = document.getElementById('status-indicator');
    const statusText = document.getElementById('status-text');
    const startBtn = document.getElementById('start-bot-btn');
    const stopBtn = document.getElementById('stop-bot-btn');
    
    if (isRunning) {
        statusIndicator.className = 'status-indicator active';
        statusText.textContent = 'Çalışıyor';
        startBtn.disabled = true;
        stopBtn.disabled = false;
    } else {
        statusIndicator.className = 'status-indicator inactive';
        statusText.textContent = 'Durduruldu';
        startBtn.disabled = false;
        stopBtn.disabled = true;
    }
}

// Data refresh functions
function startDataRefresh() {
    if (refreshInterval) {
        clearInterval(refreshInterval);
    }
    
    refreshInterval = setInterval(async () => {
        try {
            await loadDashboardData();
        } catch (error) {
            console.error('Data refresh error:', error);
        }
    }, 30000); // Refresh every 30 seconds
}

function stopDataRefresh() {
    if (refreshInterval) {
        clearInterval(refreshInterval);
        refreshInterval = null;
    }
}

// API management functions
async function saveApiKeys() {
    const apiKey = document.getElementById('api-key').value.trim();
    const apiSecret = document.getElementById('api-secret').value.trim();
    
    if (!apiKey || !apiSecret) {
        showToast('API Key ve Secret alanları gerekli', 'error');
        return;
    }
    
    try {
        const saveBtn = document.getElementById('save-api-btn');
        saveBtn.disabled = true;
        saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Test ediliyor...';
        
        const response = await makeApiCall('/api/bot/api-keys', {
            method: 'POST',
            body: JSON.stringify({
                api_key: apiKey,
                api_secret: apiSecret,
                testnet: false
            })
        });
        
        if (response.success) {
            showToast('API anahtarları başarıyla kaydedildi!', 'success');
            closeModal('api-modal');
            
            // Reload dashboard data
            setTimeout(() => {
                loadDashboardData();
            }, 1000);
        } else {
            throw new Error(response.message || 'API anahtarları kaydedilemedi');
        }
    } catch (error) {
        console.error('API keys save failed:', error);
        showToast(`API kaydı başarısız: ${error.message}`, 'error');
    } finally {
        const saveBtn = document.getElementById('save-api-btn');
        saveBtn.disabled = false;
        saveBtn.innerHTML = '<i class="fas fa-save"></i> Kaydet ve Test Et';
    }
}

// Modal functions
function showModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.add('show');
    }
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.remove('show');
    }
}

// Payment functions
async function loadPaymentInfo() {
    try {
        const appInfo = await window.configLoader.getAppInfo();
        
        const paymentAmount = document.getElementById('payment-amount');
        const paymentAddress = document.getElementById('payment-address-text');
        
        if (paymentAmount) {
            paymentAmount.textContent = `$${appInfo.bot_price}/Ay`;
        }
        
        if (paymentAddress) {
            paymentAddress.textContent = appInfo.payment_address || 'Ödeme adresi yüklenemedi';
        }
    } catch (error) {
        console.error('Failed to load payment info:', error);
        showToast('Ödeme bilgileri yüklenemedi', 'error');
    }
}

async function confirmPayment() {
    const transactionHash = document.getElementById('transaction-hash').value.trim();
    
    if (!transactionHash) {
        showToast('İşlem hash\'i gerekli', 'error');
        return;
    }
    
    try {
        const confirmBtn = document.getElementById('confirm-payment-btn');
        confirmBtn.disabled = true;
        confirmBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Bildiriliyor...';
        
        // Save payment notification to Firebase
        const paymentData = {
            user_id: currentUser.uid,
            user_email: currentUser.email,
            transaction_hash: transactionHash,
            amount: await window.configLoader.getBotPrice(),
            status: 'pending',
            created_at: firebase.database.ServerValue.TIMESTAMP
        };
        
        const paymentsRef = database.ref('payment_notifications');
        await paymentsRef.push(paymentData);
        
        showToast('Ödeme bildirimi gönderildi! 24 saat içinde kontrol edilecek.', 'success');
        closeModal('purchase-modal');
        
        // Clear form
        document.getElementById('transaction-hash').value = '';
        
    } catch (error) {
        console.error('Payment confirmation failed:', error);
        showToast('Ödeme bildirimi gönderilemedi: ' + error.message, 'error');
    } finally {
        const confirmBtn = document.getElementById('confirm-payment-btn');
        confirmBtn.disabled = false;
        confirmBtn.innerHTML = '<i class="fas fa-check"></i> Ödeme Bildir';
    }
}

// Support functions
async function sendSupportMessage() {
    const subject = document.getElementById('support-subject').value;
    const message = document.getElementById('support-message').value.trim();
    
    if (!subject || !message) {
        showToast('Konu ve mesaj alanları gerekli', 'error');
        return;
    }
    
    try {
        const sendBtn = document.getElementById('send-support-btn');
        sendBtn.disabled = true;
        sendBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Gönderiliyor...';
        
        const supportData = {
            user_id: currentUser.uid,
            user_email: currentUser.email,
            subject: subject,
            message: message,
            status: 'open',
            created_at: firebase.database.ServerValue.TIMESTAMP
        };
        
        const supportRef = database.ref('support_messages');
        await supportRef.push(supportData);
        
        showToast('Destek talebiniz gönderildi! En kısa sürede yanıtlanacak.', 'success');
        closeModal('support-modal');
        
        // Clear form
        document.getElementById('support-subject').value = '';
        document.getElementById('support-message').value = '';
        
    } catch (error) {
        console.error('Support message failed:', error);
        showToast('Destek talebi gönderilemedi: ' + error.message, 'error');
    } finally {
        const sendBtn = document.getElementById('send-support-btn');
        sendBtn.disabled = false;
        sendBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Gönder';
    }
}

// Copy to clipboard
async function copyToClipboard(text) {
    try {
        await navigator.clipboard.writeText(text);
        showToast('Kopyalandı!', 'success', 2000);
    } catch (error) {
        console.error('Copy failed:', error);
        showToast('Kopyalama başarısız', 'error');
    }
}

// Logout function
async function logout() {
    if (!confirm('Çıkış yapmak istediğinizden emin misiniz?')) {
        return;
    }
    
    try {
        await auth.signOut();
        showToast('Çıkış yapılıyor...', 'info');
        setTimeout(() => {
            window.location.href = '/login.html';
        }, 1000);
    } catch (error) {
        console.error('Logout error:', error);
        showToast('Çıkış yapılırken hata oluştu', 'error');
    }
}

// Initialize dashboard
async function initializeDashboard() {
    try {
        console.log('Initializing dashboard...');
        
        // Initialize Firebase
        const firebaseInitialized = await initializeFirebase();
        if (!firebaseInitialized) {
            throw new Error('Firebase initialization failed');
        }
        
        // Check authentication
        const isAuthenticated = await checkAuth();
        if (!isAuthenticated) {
            return;
        }
        
        // Load payment info
        await loadPaymentInfo();
        
        // Load dashboard data
        await loadDashboardData();
        
        // Setup event listeners
        setupEventListeners();
        
        // Hide loading screen and show dashboard
        const loadingScreen = document.getElementById('loading-screen');
        const dashboard = document.getElementById('dashboard');
        
        if (loadingScreen) {
            loadingScreen.style.display = 'none';
        }
        if (dashboard) {
            dashboard.classList.remove('hidden');
        }
        
        showToast('Dashboard başarıyla yüklendi!', 'success', 3000);
        console.log('Dashboard initialized successfully');
        
    } catch (error) {
        console.error('Dashboard initialization failed:', error);
        
        const loadingScreen = document.getElementById('loading-screen');
        if (loadingScreen) {
            loadingScreen.innerHTML = `
                <div class="loading-content">
                    <div class="loading-logo">
                        <i class="fas fa-exclamation-triangle" style="color: var(--danger);"></i>
                        <span>Hata</span>
                    </div>
                    <p>Dashboard başlatılırken hata oluştu</p>
                    <button class="btn btn-primary" onclick="location.reload()" style="margin-top: 1rem;">
                        <i class="fas fa-redo"></i>
                        Tekrar Dene
                    </button>
                </div>
            `;
        }
    }
}

// Setup event listeners
function setupEventListeners() {
    // Mobile menu
    const hamburgerMenu = document.getElementById('hamburger-menu');
    const mobileMenu = document.getElementById('mobile-menu');
    const mobileMenuClose = document.getElementById('mobile-menu-close');
    
    hamburgerMenu?.addEventListener('click', () => {
        mobileMenu.classList.add('show');
    });
    
    mobileMenuClose?.addEventListener('click', () => {
        mobileMenu.classList.remove('show');
    });
    
    // API management
    const manageApiBtn = document.getElementById('manage-api-btn');
    const mobileApiBtn = document.getElementById('mobile-api-btn');
    
    manageApiBtn?.addEventListener('click', () => {
        showModal('api-modal');
    });
    
    mobileApiBtn?.addEventListener('click', () => {
        mobileMenu.classList.remove('show');
        showModal('api-modal');
    });
    
    // API form
    const apiForm = document.getElementById('api-form');
    apiForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        saveApiKeys();
    });
    
    // Bot controls
    const startBotBtn = document.getElementById('start-bot-btn');
    const stopBotBtn = document.getElementById('stop-bot-btn');
    
    startBotBtn?.addEventListener('click', startBot);
    stopBotBtn?.addEventListener('click', stopBot);
    
    // Purchase
    const mobilePurchaseBtn = document.getElementById('mobile-purchase-btn');
    const confirmPaymentBtn = document.getElementById('confirm-payment-btn');
    const copyAddressBtn = document.getElementById('copy-address-btn');
    
    mobilePurchaseBtn?.addEventListener('click', () => {
        mobileMenu.classList.remove('show');
        showModal('purchase-modal');
    });
    
    confirmPaymentBtn?.addEventListener('click', confirmPayment);
    
    copyAddressBtn?.addEventListener('click', () => {
        const address = document.getElementById('payment-address-text').textContent;
        copyToClipboard(address);
    });
    
    // Support
    const mobileSupportBtn = document.getElementById('mobile-support-btn');
    const sendSupportBtn = document.getElementById('send-support-btn');
    
    mobileSupportBtn?.addEventListener('click', () => {
        mobileMenu.classList.remove('show');
        showModal('support-modal');
    });
    
    sendSupportBtn?.addEventListener('click', sendSupportMessage);
    
    // Logout
    const mobileLogoutBtn = document.getElementById('mobile-logout-btn');
    mobileLogoutBtn?.addEventListener('click', logout);
    
    // Timeframe change
    const timeframeSelect = document.getElementById('timeframe-select');
    timeframeSelect?.addEventListener('change', updateTPSLRecommendations);
}

// Start the application
document.addEventListener('DOMContentLoaded', initializeDashboard);

// Global functions for HTML onclick events
window.setTPSL = function(sl, tp) {
    document.getElementById('stop-loss').value = sl;
    document.getElementById('take-profit').value = tp;
    showToast(`TP/SL ayarlandı: SL ${sl}% | TP ${tp}%`, 'success');
};

window.showToast = function(message, type = 'info', duration = 5000) {
    const toast = document.getElementById('toast');
    const icon = toast.querySelector('.toast-icon');
    const messageEl = document.getElementById('toast-message');
    
    const icons = {
        success: 'fas fa-check-circle',
        error: 'fas fa-exclamation-circle',
        warning: 'fas fa-exclamation-triangle',
        info: 'fas fa-info-circle'
    };
    
    const colors = {
        success: 'var(--success)',
        error: 'var(--danger)',
        warning: 'var(--warning)',
        info: 'var(--info)'
    };
    
    icon.className = `toast-icon ${icons[type] || icons.info}`;
    icon.style.color = colors[type] || colors.info;
    messageEl.textContent = message;
    
    toast.classList.add('show');
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, duration);
};

window.formatCurrency = function(amount, currency = 'USDT') {
    const num = parseFloat(amount) || 0;
    const sign = num >= 0 ? '+' : '';
    return `${sign}${num.toLocaleString('tr-TR', { 
        minimumFractionDigits: 2, 
        maximumFractionDigits: 2 
    })} ${currency}`;
};

window.formatPercentage = function(value) {
    const num = parseFloat(value) || 0;
    const sign = num >= 0 ? '+' : '';
    return `${sign}${num.toFixed(1)}%`;
};

window.renderPositions = function(positions) {
    const container = document.getElementById('positions-container');
    
    if (!positions || positions.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-chart-line"></i>
                <h3>Açık Pozisyon Yok</h3>
                <p>Bot başlatıldığında pozisyonlar burada görünecek</p>
            </div>
        `;
        return;
    }
    
    const positionsHTML = positions.map(position => {
        const pnlClass = position.unrealizedPnl >= 0 ? 'profit' : 'loss';
        const sideClass = position.positionSide.toLowerCase();
        const pnlPercentage = ((position.unrealizedPnl / (parseFloat(position.positionAmt) * parseFloat(position.entryPrice))) * 100).toFixed(2);
        
        return `
            <div class="position-card">
                <div class="position-header">
                    <span class="position-symbol">${position.symbol}</span>
                    <span class="position-side ${sideClass}">${position.positionSide}</span>
                </div>
                <div class="position-stats">
                    <div class="position-stat">
                        <div class="position-stat-value">${Math.abs(position.positionAmt)}</div>
                        <div class="position-stat-label">Miktar</div>
                    </div>
                    <div class="position-stat">
                        <div class="position-stat-value">$${parseFloat(position.entryPrice).toFixed(2)}</div>
                        <div class="position-stat-label">Giriş</div>
                    </div>
                    <div class="position-stat">
                        <div class="position-stat-value">$${parseFloat(position.markPrice).toFixed(2)}</div>
                        <div class="position-stat-label">Güncel</div>
                    </div>
                    <div class="position-stat">
                        <div class="position-stat-value ${pnlClass}">
                            ${formatCurrency(position.unrealizedPnl)}
                            <br>
                            <span style="font-size: 0.75rem;">(${formatPercentage(pnlPercentage)})</span>
                        </div>
                        <div class="position-stat-label">P&L</div>
                    </div>
                </div>
                <button class="btn btn-danger btn-full btn-sm" onclick="closePosition('${position.symbol}', '${position.positionSide}')">
                    <i class="fas fa-times"></i>
                    Pozisyonu Kapat
                </button>
            </div>
        `;
    }).join('');
    
    container.innerHTML = positionsHTML;
};

window.renderRecentActivity = function(stats) {
    const container = document.getElementById('activity-list');
    
    // Mock recent activity data for demo
    const mockTrades = [
        {
            side: 'BUY',
            symbol: 'BTCUSDT',
            quoteQty: 35.50,
            pnl: 2.15,
            time: new Date(Date.now() - 1000 * 60 * 30).toISOString() // 30 min ago
        },
        {
            side: 'SELL',
            symbol: 'ETHUSDT', 
            quoteQty: 42.30,
            pnl: -1.80,
            time: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString() // 2 hours ago
        },
        {
            side: 'BUY',
            symbol: 'BNBUSDT',
            quoteQty: 28.75,
            pnl: 3.45,
            time: new Date(Date.now() - 1000 * 60 * 60 * 6).toISOString() // 6 hours ago
        }
    ];
    
    if (!mockTrades || mockTrades.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-history"></i>
                <h3>Henüz İşlem Yok</h3>
                <p>Bot başladığında işlemler burada görünecek</p>
            </div>
        `;
        return;
    }
    
    const tradesHTML = mockTrades.map(trade => {
        const sideClass = trade.side === 'BUY' ? 'buy' : 'sell';
        const pnlClass = trade.pnl >= 0 ? 'profit' : 'loss';
        const date = new Date(trade.time).toLocaleString('tr-TR', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
        
        return `
            <div class="activity-item">
                <div class="activity-icon ${sideClass}">
                    <i class="fas fa-${trade.side === 'BUY' ? 'arrow-up' : 'arrow-down'}"></i>
                </div>
                <div class="activity-content">
                    <div class="activity-title">
                        ${trade.side} ${trade.symbol}
                    </div>
                    <div class="activity-subtitle">
                        ${date} • ${formatCurrency(trade.quoteQty)}
                    </div>
                </div>
                <div class="activity-pnl ${pnlClass}">
                    ${formatCurrency(trade.pnl)}
                </div>
            </div>
        `;
    }).join('');
    
    container.innerHTML = tradesHTML;
};

window.updateTPSLRecommendations = function() {
    const timeframe = document.getElementById('timeframe-select').value;
    const recommendations = window.tpslRecommendations?.[timeframe] || [
        { sl: 0.3, tp: 0.6, label: 'Güvenli' },
        { sl: 0.5, tp: 1.0, label: 'Dengeli' },
        { sl: 1.0, tp: 2.0, label: 'Agresif' }
    ];
    
    const timeframeNames = {
        '5m': '5 Dakika',
        '15m': '15 Dakika', 
        '30m': '30 Dakika',
        '1h': '1 Saat',
        '4h': '4 Saat'
    };
    
    document.getElementById('timeframe-recommendations').textContent = 
        `${timeframeNames[timeframe] || timeframe} için Öneriler`;
    
    const grid = document.querySelector('.recommendation-grid');
    if (grid) {
        grid.innerHTML = recommendations.map(rec => `
            <div class="recommendation-item" onclick="setTPSL(${rec.sl}, ${rec.tp})">
                <div class="recommendation-value">SL: ${rec.sl}% | TP: ${rec.tp}%</div>
                <div class="recommendation-label">${rec.label}</div>
            </div>
        `).join('');
    }
};

window.closePosition = async function(symbol, positionSide) {
    if (!confirm(`${symbol} ${positionSide} pozisyonunu kapatmak istediğinizden emin misiniz?`)) {
        return;
    }
    
    try {
        showToast('Pozisyon kapatılıyor...', 'info');
        
        const response = await makeApiCall('/api/user/close-position', {
            method: 'POST',
            body: JSON.stringify({ symbol, positionSide })
        });
        
        if (response.success) {
            showToast('Pozisyon başarıyla kapatıldı!', 'success');
            // Reload data
            setTimeout(() => {
                loadDashboardData();
            }, 1500);
        } else {
            throw new Error(response.message || 'Pozisyon kapatılamadı');
        }
    } catch (error) {
        console.error('Failed to close position:', error);
        showToast(`Pozisyon kapatma hatası: ${error.message}`, 'error');
    }
};

// TP/SL Recommendations data
window.tpslRecommendations = {
    '5m': [
        { sl: 0.2, tp: 0.4, label: 'Güvenli' },
        { sl: 0.3, tp: 0.6, label: 'Dengeli' },
        { sl: 0.5, tp: 1.0, label: 'Agresif' }
    ],
    '15m': [
        { sl: 0.3, tp: 0.6, label: 'Güvenli' },
        { sl: 0.5, tp: 1.0, label: 'Dengeli' },
        { sl: 1.0, tp: 2.0, label: 'Agresif' }
    ],
    '30m': [
        { sl: 0.5, tp: 1.0, label: 'Güvenli' },
        { sl: 0.8, tp: 1.6, label: 'Dengeli' },
        { sl: 1.5, tp: 3.0, label: 'Agresif' }
    ],
    '1h': [
        { sl: 1.0, tp: 2.0, label: 'Güvenli' },
        { sl: 1.5, tp: 3.0, label: 'Dengeli' },
        { sl: 2.5, tp: 5.0, label: 'Agresif' }
    ],
    '4h': [
        { sl: 2.0, tp: 4.0, label: 'Güvenli' },
        { sl: 3.0, tp: 6.0, label: 'Dengeli' },
        { sl: 5.0, tp: 10.0, label: 'Agresif' }
    ]
};