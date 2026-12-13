/**
 * Schema Auditor - Authentication Controller
 * Handles split-screen login and signup, independent password visibility toggling,
 * live 8-character and confirmation matching validation, and tenant session management.
 */

(() => {
  const api = (window.AUDITOR_API_URL || `${window.location.protocol}//${window.location.hostname}:8000`).replace(/\/+$/, '');

  // DOM Elements
  const messageEl = document.querySelector('#auth-message');
  const loginForm = document.querySelector('#login');
  const signupForm = document.querySelector('#signup');
  const loginBtn = document.querySelector('#login-button');
  const signupBtn = document.querySelector('#signup-button');
  
  const loginTab = document.querySelector('#login-tab');
  const signupTab = document.querySelector('#signup-tab');
  const adminTab = document.querySelector('#admin-tab');
  const jellyIndicator = document.querySelector('.tab-jelly-indicator');
  const formScroll = document.querySelector('#auth-form-scroll');

  const headingEl = document.querySelector('#form-heading');
  const subheadingEl = document.querySelector('#form-subheading');

  const gotoSignupBtn = document.querySelector('#goto-signup');
  const gotoLoginBtn = document.querySelector('#goto-login');
  const toggleAdminLink = document.querySelector('#toggle-admin-link');

  // Password fields and checklist
  const signupPassword = document.querySelector('#signup-password');
  const signupConfirm = document.querySelector('#signup-confirm-password');
  const reqLength = document.querySelector('#req-length');
  const reqMatch = document.querySelector('#req-match');

  let currentMode = 'login'; // 'login' | 'signup' | 'admin'

  /**
   * Display status or error alert
   */
  function setMessage(text, type = '') {
    if (!messageEl) return;
    if (!text) {
      messageEl.textContent = '';
      messageEl.className = '';
      messageEl.style.display = 'none';
      return;
    }
    messageEl.textContent = text;
    messageEl.className = type;
    messageEl.style.display = 'block';
  }

  /**
   * Position the soft-white jelly indicator under the active tab
   */
  let jellyTimer = null;
  function updateJellyIndicator(withStretch = false) {
    if (!jellyIndicator) return;
    const activeTab = document.querySelector('.auth-tabs .tab-btn.active');
    if (!activeTab) return;
    const left = activeTab.offsetLeft;
    const width = activeTab.offsetWidth;
    jellyIndicator.style.width = `${width}px`;

    if (withStretch && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      jellyIndicator.classList.add('is-stretching');
      jellyIndicator.style.transform = `translateX(${left}px) scaleX(1.06) scaleY(0.94)`;
      clearTimeout(jellyTimer);
      jellyTimer = setTimeout(() => {
        jellyIndicator.style.transform = `translateX(${left}px) scaleX(1) scaleY(1)`;
        jellyIndicator.classList.remove('is-stretching');
      }, 140);
    } else {
      jellyIndicator.style.transform = `translateX(${left}px) scaleX(1) scaleY(1)`;
    }
  }

  function triggerStepTransition(element) {
    if (!element) return;
    element.classList.remove('is-step-entering');
    void element.offsetWidth;
    element.classList.add('is-step-entering');
  }

  /**
   * Set authentication mode (login, signup, admin)
   */
  function setMode(mode) {
    const modeChanged = currentMode !== mode;
    currentMode = mode;
    setMessage('');

    const isSignup = mode === 'signup';
    const isAdmin = mode === 'admin';

    // Toggle forms
    if (loginForm) loginForm.hidden = isSignup;
    if (signupForm) signupForm.hidden = !isSignup;

    // Reset internal scroll position without shifting outer container
    if (formScroll) formScroll.scrollTop = 0;

    // Toggle tabs
    if (loginTab) {
      loginTab.classList.toggle('active', mode === 'login');
      loginTab.setAttribute('aria-selected', mode === 'login');
    }
    if (signupTab) {
      signupTab.classList.toggle('active', isSignup);
      signupTab.setAttribute('aria-selected', isSignup);
    }
    if (adminTab) {
      adminTab.classList.toggle('active', isAdmin);
      adminTab.setAttribute('aria-selected', isAdmin);
    }

    updateJellyIndicator(modeChanged);
    if (modeChanged) {
      triggerStepTransition(document.querySelector('.auth-heading-area'));
      triggerStepTransition(isSignup ? signupForm : loginForm);
    }

    // Dynamic titles and button labels
    if (isSignup) {
      if (headingEl) headingEl.textContent = 'Create workspace';
      if (subheadingEl) subheadingEl.textContent = 'Set up your organization for declarative MongoDB schema auditing.';
      if (signupBtn) signupBtn.querySelector('.btn-text').textContent = 'Create workspace';
      document.title = 'Create Account \u00B7 Schema Auditor';
    } else if (isAdmin) {
      if (headingEl) headingEl.textContent = 'Admin console sign in';
      if (subheadingEl) subheadingEl.textContent = 'Sign in with privileged platform administrator credentials.';
      if (loginBtn) loginBtn.querySelector('.btn-text').textContent = 'Sign in as admin';
      document.title = 'Admin Sign In \u00B7 Schema Auditor';
      const emailInput = loginForm?.querySelector('input[name="email"]');
      if (emailInput) emailInput.focus();
    } else {
      if (headingEl) headingEl.textContent = 'Welcome back';
      if (subheadingEl) subheadingEl.textContent = 'Sign in to review and audit your MongoDB migrations.';
      if (loginBtn) loginBtn.querySelector('.btn-text').textContent = 'Sign in';
      document.title = 'Sign In \u00B7 Schema Auditor';
    }
  }

  /**
   * Clear login inputs and reset button text
   */
  function clearForms() {
    if (loginForm) loginForm.reset();
    if (signupForm) signupForm.reset();
    if (loginBtn) {
      loginBtn.disabled = false;
      const textEl = loginBtn.querySelector('.btn-text');
      if (textEl) textEl.textContent = currentMode === 'admin' ? 'Sign in as admin' : 'Sign in';
    }
    if (signupBtn) {
      signupBtn.disabled = false;
      const textEl = signupBtn.querySelector('.btn-text');
      if (textEl) textEl.textContent = 'Create workspace';
    }
    validateSignupPasswords(false);
  }

  /**
   * Independent password visibility toggles
   */
  function setupPasswordToggles() {
    const toggleBtns = document.querySelectorAll('.password-toggle-btn');
    toggleBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const targetId = btn.getAttribute('data-target');
        const input = document.getElementById(targetId);
        if (!input) return;

        const isPassword = input.type === 'password';
        input.type = isPassword ? 'text' : 'password';

        const eyeIcon = btn.querySelector('.eye-icon');
        const eyeOffIcon = btn.querySelector('.eye-off-icon');

        if (eyeIcon && eyeOffIcon) {
          eyeIcon.style.display = isPassword ? 'none' : 'block';
          eyeOffIcon.style.display = isPassword ? 'block' : 'none';
        }

        const actionText = isPassword ? 'Hide password' : 'Show password';
        btn.setAttribute('aria-label', actionText);
        btn.setAttribute('title', actionText);
        input.focus();
      });
    });
  }

  /**
   * Validate signup passwords in real-time
   * Minimum 8 characters & password matching
   */
  function validateSignupPasswords(showDirty = true) {
    if (!signupPassword || !signupConfirm) return true;

    const pwd = signupPassword.value;
    const confirm = signupConfirm.value;

    const isLengthMet = pwd.length >= 8;
    const isMatchMet = pwd.length > 0 && pwd === confirm;

    // Length check
    if (reqLength) {
      reqLength.classList.toggle('met', isLengthMet);
      if (showDirty && pwd.length > 0 && !isLengthMet) {
        reqLength.classList.add('unmet-dirty');
      } else {
        reqLength.classList.remove('unmet-dirty');
      }
    }

    // Match check
    if (reqMatch) {
      reqMatch.classList.toggle('met', isMatchMet);
      if (showDirty && confirm.length > 0 && !isMatchMet) {
        reqMatch.classList.add('unmet-dirty');
      } else {
        reqMatch.classList.remove('unmet-dirty');
      }
    }

    signupPassword.classList.toggle('is-invalid', showDirty && pwd.length > 0 && !isLengthMet);
    signupConfirm.classList.toggle('is-invalid', showDirty && confirm.length > 0 && !isMatchMet);

    return isLengthMet && isMatchMet;
  }

  /**
   * Wire input events for live validation
   */
  if (signupPassword && signupConfirm) {
    signupPassword.addEventListener('input', () => validateSignupPasswords(true));
    signupConfirm.addEventListener('input', () => validateSignupPasswords(true));
  }

  // Navigation / Mode Switch event listeners
  if (loginTab) loginTab.addEventListener('click', () => setMode('login'));
  if (signupTab) signupTab.addEventListener('click', () => setMode('signup'));
  if (adminTab) adminTab.addEventListener('click', () => setMode('admin'));
  if (gotoSignupBtn) gotoSignupBtn.addEventListener('click', () => setMode('signup'));
  if (gotoLoginBtn) gotoLoginBtn.addEventListener('click', () => setMode('login'));
  if (toggleAdminLink) {
    toggleAdminLink.addEventListener('click', () => {
      setMode(currentMode === 'admin' ? 'login' : 'admin');
    });
  }

  window.addEventListener('pageshow', clearForms);

  // Form submission handler
  for (const form of document.querySelectorAll('form')) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();

      const isSignup = form.id === 'signup';
      const submitBtn = isSignup ? signupBtn : loginBtn;
      const btnTextEl = submitBtn?.querySelector('.btn-text');
      const originalText = btnTextEl?.textContent || (isSignup ? 'Create workspace' : 'Sign in');

      // Client-side signup validation
      if (isSignup) {
        const formData = new FormData(form);
        const name = (formData.get('display_name') || '').toString().trim();
        const org = (formData.get('organization_name') || '').toString().trim();
        const email = (formData.get('email') || '').toString().trim();
        const pwd = (formData.get('password') || '').toString();
        const confirm = (formData.get('confirm_password') || '').toString();

        if (!name) {
          setMessage('Please enter your full name.', 'error');
          form.querySelector('input[name="display_name"]')?.focus();
          return;
        }

        if (!org) {
          setMessage('Please enter your workspace or organization name.', 'error');
          form.querySelector('input[name="organization_name"]')?.focus();
          return;
        }

        if (!email || !email.includes('@')) {
          setMessage('Please enter a valid work email address.', 'error');
          form.querySelector('input[name="email"]')?.focus();
          return;
        }

        if (pwd.length < 8) {
          setMessage('Password must be at least 8 characters long.', 'error');
          signupPassword?.focus();
          validateSignupPasswords(true);
          return;
        }

        if (pwd !== confirm) {
          setMessage('Passwords do not match. Please re-enter your confirmation password.', 'error');
          signupConfirm?.focus();
          validateSignupPasswords(true);
          return;
        }
      }

      // Enter loading state
      if (submitBtn) submitBtn.disabled = true;
      if (btnTextEl) {
        btnTextEl.innerHTML = `<span class="spinner" aria-hidden="true"></span> ${isSignup ? 'Creating workspace...' : 'Signing in...'}`;
      }
      setMessage('Working...', 'working');

      try {
        // Collect form data (excluding confirm_password so API contract is cleanly preserved)
        const entries = Object.fromEntries(new FormData(form));
        delete entries.confirm_password;

        const response = await fetch(`${api}/api/auth/${form.id}`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(entries),
        });

        const body = await response.json();

        if (!response.ok) {
          setMessage(body.detail || 'Could not complete this request.', 'error');
          if (submitBtn) submitBtn.disabled = false;
          if (btnTextEl) btnTextEl.textContent = originalText;
          return;
        }

        // Successful authentication
        setMessage('Success! Redirecting...', 'success');
        form.reset();
        
        // Preserve redirect routing: admin role -> admin.html, standard user -> index.html
        const targetUrl = body.user && body.user.role === 'admin' ? 'admin.html' : 'index.html';
        location.replace(targetUrl);
      } catch (err) {
        setMessage('Network error. Please check your connection and try again.', 'error');
        if (submitBtn) submitBtn.disabled = false;
        if (btnTextEl) btnTextEl.textContent = originalText;
      }
    });
  }

  // Initialize interactive features
  setupPasswordToggles();

  // Check URL hash for initial mode
  const hash = window.location.hash.toLowerCase();
  if (hash === '#signup') {
    setMode('signup');
  } else if (hash === '#admin') {
    setMode('admin');
  } else {
    setMode('login');
  }

  window.addEventListener('resize', updateJellyIndicator, { passive: true });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(updateJellyIndicator);
  }
})();
