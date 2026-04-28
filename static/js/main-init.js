/**
 * NoteVault — Main page initialization
 *
 * F5 fix: extracted from inline <script> in index.html so the page
 * complies with CSP script-src (which intentionally omits 'unsafe-inline').
 * This script must remain free of user-supplied data to stay safe.
 */
(function () {
  'use strict';

  // User menu dropdown toggle
  const menuBtn  = document.getElementById('user-menu-btn');
  const dropdown = document.getElementById('user-dropdown');
  if (menuBtn && dropdown) {
    menuBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      dropdown.classList.toggle('hidden');
    });
    document.addEventListener('click', function () {
      dropdown.classList.add('hidden');
    });
  }
}());
