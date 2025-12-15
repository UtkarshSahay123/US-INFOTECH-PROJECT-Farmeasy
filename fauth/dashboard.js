// ============================================
// DASHBOARD FUNCTIONALITY
// ============================================

class FarmerDashboard {
    constructor() {
        this.currentUserKey = 'currentFarmer';
        this.init();
    }

    init() {
        const farmer = this.getCurrentFarmer();
        
        if (!farmer) {
            // Redirect to login if not authenticated
            window.location.href = 'index.html';
            return;
        }

        this.displayFarmerInfo(farmer);
        this.setupLogout();
    }

    getCurrentFarmer() {
        const data = localStorage.getItem(this.currentUserKey);
        return data ? JSON.parse(data) : null;
    }

    displayFarmerInfo(farmer) {
        // Welcome message
        document.getElementById('welcomeMessage').textContent = `Welcome, ${farmer.fullName}!`;
        document.getElementById('farmerName').textContent = farmer.fullName;

        // Personal Information
        document.getElementById('infoFullName').textContent = farmer.fullName;
        document.getElementById('infoEmail').textContent = farmer.email;
        document.getElementById('infoPhone').textContent = farmer.phone;

        // Farm Details
        document.getElementById('infoLocation').textContent = farmer.farmLocation;
        document.getElementById('infoCrops').textContent = farmer.primaryCrops;
        document.getElementById('infoSize').textContent = `${farmer.farmSize} acres`;
    }

    setupLogout() {
        document.getElementById('logoutBtn').addEventListener('click', () => {
            localStorage.removeItem(this.currentUserKey);
            window.location.href = 'index.html';
        });
    }
}

// Initialize dashboard when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    new FarmerDashboard();
});