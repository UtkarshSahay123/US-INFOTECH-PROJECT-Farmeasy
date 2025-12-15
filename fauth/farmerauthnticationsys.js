// ============================================
// FARMER AUTHENTICATION SYSTEM
// ============================================

const API_BASE_URL = resolveApiBase()

function resolveApiBase() {
    const override = window.__API_BASE_URL__ || window.API_BASE_URL || localStorage.getItem('API_BASE_URL')
    if (typeof override === 'string' && override.trim()) {
        return override.trim()
    }
    const { protocol, hostname, port } = window.location
    if (protocol === 'file:' || !hostname) {
        return 'http://localhost:3000'
    }
    const normalizedProtocol = protocol === 'https:' ? 'https:' : 'http:'
    const normalizedHost = hostname || 'localhost'
    const isLocalHost = ['localhost', '127.0.0.1'].includes(normalizedHost)
    if (isLocalHost && port && port !== '3000') {
        return `${normalizedProtocol}//${normalizedHost}:3000`
    }
    if (isLocalHost && !port) {
        return `${normalizedProtocol}//${normalizedHost}:3000`
    }
    return `${normalizedProtocol}//${normalizedHost}${port ? `:${port}` : ''}`
}

function apiFetch(path, options = {}) {
    const target = path.startsWith('http') ? path : `${API_BASE_URL}${path}`
    return fetch(target, options)
}

class FarmerAuth {
    constructor() {
        this.currentUserKey = 'currentFarmer';
        this.tokenKey = 'authToken';
        this.apiBase = '';
        this.setupEventListeners();
    }

    // Setup event listeners for both pages
    setupEventListeners() {
        // Login page events
        const loginForm = document.getElementById('loginForm');
        if (loginForm) {
            loginForm.addEventListener('submit', (e) => this.handleLogin(e));
            document.getElementById('toggleLoginPassword')?.addEventListener('click', (e) => {
                this.togglePasswordVisibility(e, 'loginPassword');
            });
            document.getElementById('goToSignup')?.addEventListener('click', () => {
                window.location.href = 'fsignup.html';
            });
        }

        // Signup page events
        const signupForm = document.getElementById('signupForm');
        if (signupForm) {
            signupForm.addEventListener('submit', (e) => this.handleSignup(e));
            document.getElementById('toggleSignupPassword')?.addEventListener('click', (e) => {
                this.togglePasswordVisibility(e, 'password');
            });
            document.getElementById('toggleConfirmPassword')?.addEventListener('click', (e) => {
                this.togglePasswordVisibility(e, 'confirmPassword');
            });
            document.getElementById('goToLogin')?.addEventListener('click', () => {
                window.location.href = 'flogin.html';
            });
        }
    }

    // Toggle password visibility
    togglePasswordVisibility(event, inputId) {
        event.preventDefault();
        const input = document.getElementById(inputId);
        const isPassword = input.type === 'password';
        input.type = isPassword ? 'text' : 'password';
        event.target.textContent = isPassword ? '🙈' : '👁️';
    }

    // Validate email format
    isValidEmail(email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }

    // Validate password strength
    isValidPassword(password) {
        return password.length >= 6;
    }

    // Handle login
    handleLogin(event) {
        event.preventDefault();
        const errorDiv = document.getElementById('loginError');
        errorDiv.classList.remove('show');
        errorDiv.textContent = '';

        const email = document.getElementById('loginEmail').value.trim();
        const password = document.getElementById('loginPassword').value;
        const rememberMe = document.getElementById('rememberMe').checked;

        // Validation
        if (!email || !password) {
            this.showError(errorDiv, 'Please fill in all fields');
            return;
        }

        if (!this.isValidEmail(email)) {
            this.showError(errorDiv, 'Please enter a valid email address');
            return;
        }

        // Call API login
        apiFetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        })
        .then(async (resp) => {
            if (!resp.ok) {
                const data = await resp.json().catch(() => ({}))
                throw new Error(data.error || 'Login failed')
            }
            return resp.json()
        })
        .then(({ token, user }) => {
            localStorage.setItem(this.tokenKey, token)
            localStorage.setItem(this.currentUserKey, JSON.stringify(user))
            if (rememberMe) localStorage.setItem('rememberEmail', email)
            alert(`Welcome back, ${user.name}!`)
            window.location.href = '../fdashboard/index.html'
        })
        .catch(err => {
            this.showError(errorDiv, err.message)
        })
    }

    // Handle signup
    handleSignup(event) {
        event.preventDefault();
        const errorDiv = document.getElementById('signupError');
        errorDiv.classList.remove('show');
        errorDiv.textContent = '';

        // Get form values
        const fullName = document.getElementById('fullName').value.trim();
        const email = document.getElementById('email').value.trim();
        const phone = document.getElementById('phone').value.trim();
        const farmLocation = document.getElementById('farmLocation').value.trim();
        const primaryCrops = document.getElementById('primaryCrops').value.trim();
        const farmSize = document.getElementById('farmSize').value.trim();
        const username = document.getElementById('username').value.trim();
        const password = document.getElementById('password').value;
        const confirmPassword = document.getElementById('confirmPassword').value;

        // Validation
        if (!fullName || !email || !phone || !farmLocation || !primaryCrops || !farmSize || !username || !password || !confirmPassword) {
            this.showError(errorDiv, 'Please fill in all fields');
            return;
        }

        if (!this.isValidEmail(email)) {
            this.showError(errorDiv, 'Please enter a valid email address');
            return;
        }

        if (!this.isValidPassword(password)) {
            this.showError(errorDiv, 'Password must be at least 6 characters long');
            return;
        }

        if (password !== confirmPassword) {
            this.showError(errorDiv, 'Passwords do not match');
            return;
        }

        const normalizedFarmLocation = farmLocation || 'Location not provided'

        // Call API signup (farmer role)
        apiFetch('/api/auth/signup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                role: 'farmer',
                fullName,
                email,
                password,
                farmLocation: normalizedFarmLocation,
                location: normalizedFarmLocation
            })
        })
        .then(async (resp) => {
            if (!resp.ok) {
                const data = await resp.json().catch(() => ({}))
                throw new Error(data.error || 'Signup failed')
            }
            return resp.json()
        })
        .then(({ token, user }) => {
            localStorage.setItem(this.tokenKey, token)
            localStorage.setItem(this.currentUserKey, JSON.stringify(user))
            alert(`Welcome, ${user.name}! Your account has been created successfully.`)
            window.location.href = '../fdashboard/index.html'
        })
        .catch(err => {
            this.showError(errorDiv, err.message)
        })
    }

    // Show error message
    showError(errorDiv, message) {
        errorDiv.textContent = message;
        errorDiv.classList.add('show');
    }

    // Logout function
    logout() {
        localStorage.removeItem(this.currentUserKey);
        localStorage.removeItem(this.tokenKey);
        window.location.href = 'flogin.html';
    }

    // Get current logged-in farmer
    getCurrentFarmer() {
        const data = localStorage.getItem(this.currentUserKey);
        return data ? JSON.parse(data) : null;
    }
}

// Initialize auth system when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    new FarmerAuth();
});