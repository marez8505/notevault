/**
 * NoteVault — Login page initialization
 *
 * F5 fix: extracted from inline <script> in login.html so the page
 * complies with CSP script-src (which intentionally omits 'unsafe-inline').
 * All innerHTML use below is with 100% static, hardcoded SVG path strings —
 * no user data is ever inserted.
 */
(function () {
  'use strict';

  // Toggle password visibility
  const toggle   = document.getElementById('toggle-pwd');
  const pwdField = document.getElementById('password');
  if (toggle && pwdField) {
    toggle.addEventListener('click', function () {
      var isText = pwdField.type === 'text';
      pwdField.type = isText ? 'password' : 'text';
      // innerHTML is safe: both branches are 100% static, hardcoded SVG strings
      document.getElementById('eye-icon').innerHTML = isText
        ? '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>'
        : '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>'
          + '<path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>'
          + '<line x1="1" y1="1" x2="23" y2="23"/>';
    });
  }

  // Show loading state on submit
  var loginForm = document.getElementById('login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', function () {
      var btn = document.getElementById('submit-btn');
      if (btn) {
        btn.textContent = 'Signing in\u2026';
        btn.classList.add('loading');
      }
    });
  }

  // Focus password field if username is already filled (browser autofill)
  window.addEventListener('load', function () {
    var u = document.getElementById('username');
    if (u && u.value) {
      var p = document.getElementById('password');
      if (p) p.focus();
    }
  });
}());
