const API_BASE = '/api/v1';

function getToken() {
    return localStorage.getItem('token');
}

function getHeaders() {
    const token = getToken();
    const headers = {
        'Content-Type': 'application/json'
    };
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
}

function checkAuth() {
    if (!getToken()) {
        window.location.href = '/login.html';
        return false;
    }
    return true;
}

function logout() {
    localStorage.clear();
    window.location.href = '/login.html';
}

// Global user profile helper
async function fetchUserProfile() {
    try {
        const res = await fetch(`${API_BASE}/users/profile`, {
            headers: getHeaders()
        });
        const result = await res.json();
        if (result.success) {
            return result.data;
        }
    } catch (err) {
        console.error('Failed to fetch user profile:', err);
    }
    return null;
}

// Wire navigation bar buttons
document.addEventListener('DOMContentLoaded', () => {
    // Only wire navigation if a footer nav exists
    const nav = document.querySelector('nav');
    if (nav) {
        const buttons = nav.querySelectorAll('button');
        if (buttons.length >= 4) {
            // Mapping of button text/icon to pages
            const pages = ['/index.html', '/routes.html', '/safety.html', '/profile.html'];
            buttons.forEach((btn, index) => {
                // Remove existing click events or add ours
                btn.addEventListener('click', (e) => {
                    e.preventDefault();
                    window.location.href = pages[index];
                });
                
                // Highlight active page based on window location
                const currentPage = window.location.pathname;
                const targetPage = pages[index];
                
                // If current page matches, highlight
                const isCurrent = currentPage === targetPage || (currentPage === '/' && targetPage === '/index.html');
                const iconContainer = btn.querySelector('div');
                const label = btn.querySelector('span:not(.material-symbols-outlined)');
                const icon = btn.querySelector('.material-symbols-outlined');
                
                if (isCurrent) {
                    btn.className = "flex flex-col items-center justify-center gap-1 text-primary group";
                    if (iconContainer) iconContainer.className = "bg-secondary rounded-full px-5 py-1.5 transition-all duration-300 group-active:scale-90";
                    if (label) label.className = "text-label-md font-bold";
                    if (icon) icon.style.fontVariationSettings = "'FILL' 1";
                } else {
                    btn.className = "flex flex-col items-center justify-center gap-1 text-on-surface-variant group hover:text-primary transition-colors";
                    if (iconContainer) iconContainer.className = "px-5 py-1.5 transition-all group-active:scale-90";
                    if (label) label.className = "text-label-md font-label-md";
                    if (icon) icon.style.fontVariationSettings = "'FILL' 0";
                }
            });
        }
    }
    
    // Wire up user profile images if they exist
    const profileImgs = document.querySelectorAll('img[alt="Profile"], img[alt="Ananya\'s Profile"]');
    if (profileImgs.length > 0) {
        const cachedUser = localStorage.getItem('user');
        if (cachedUser) {
            const user = JSON.parse(cachedUser);
            profileImgs.forEach(img => {
                if (user.avatarUrl) {
                    img.src = user.avatarUrl;
                }
            });
        }
    }
});
