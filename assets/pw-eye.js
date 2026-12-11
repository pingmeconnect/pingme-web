/* PingMe: show/hide "eye" button for every password box.
   Display only. It changes the box between hidden and visible text and
   never reads, stores or sends the password. Sign-in logic is untouched. */
(function () {
  var EYE = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M17.9 17.9A10.4 10.4 0 0 1 12 19C5 19 1 12 1 12a18.5 18.5 0 0 1 5.1-5.9M9.9 5.2A9.9 9.9 0 0 1 12 5c7 0 11 7 11 7a18.6 18.6 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2M1 1l22 22"/></svg>';
  var ta = function () { return (document.documentElement.lang || '').toLowerCase().indexOf('ta') === 0; };
  function label(shown) {
    if (ta()) return shown ? 'கடவுச்சொல்லை மறை' : 'கடவுச்சொல்லைக் காட்டு';
    return shown ? 'Hide password' : 'Show password';
  }
  function css() {
    if (document.getElementById('pwEyeCss')) return;
    var s = document.createElement('style');
    s.id = 'pwEyeCss';
    s.textContent =
      '.pw-eye-wrap{position:relative;display:block;width:100%;flex:1 1 auto;min-width:0}' +
      '.pw-eye-wrap>input{width:100%;padding-right:48px!important}' +
      'button.pw-eye-btn{all:unset;box-sizing:border-box!important;position:absolute!important;top:50%;right:4px!important;left:auto!important;transform:translateY(-50%)!important;' +
      'width:40px!important;height:40px!important;min-width:0!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important;box-shadow:none!important;' +
      'display:flex!important;align-items:center;justify-content:center;border-radius:10px!important;cursor:pointer;color:#4b5d80!important;-webkit-tap-highlight-color:transparent}' +
      'button.pw-eye-btn:hover{color:#1d4ed8!important;background:#eef4ff!important}' +
      'button.pw-eye-btn:focus-visible{outline:2px solid #2563eb;outline-offset:1px}' +
      'button.pw-eye-btn[aria-pressed="true"]{color:#1d4ed8!important}';
    document.head.appendChild(s);
  }
  function add(input) {
    if (input.dataset.pwEye || input.type !== 'password') return;
    input.dataset.pwEye = '1';
    if (!input.id) input.id = 'pw' + Math.random().toString(36).slice(2, 8);
    var wrap = document.createElement('span');
    wrap.className = 'pw-eye-wrap';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'pw-eye-btn';
    b.setAttribute('aria-controls', input.id);
    var set = function (shown) {
      input.type = shown ? 'text' : 'password';
      b.innerHTML = shown ? EYE_OFF : EYE;
      b.setAttribute('aria-pressed', String(shown));
      b.setAttribute('aria-label', label(shown));
      b.title = label(shown);
    };
    set(false);
    b.addEventListener('mousedown', function (e) { e.preventDefault(); }); /* keep the keyboard open on phones */
    b.addEventListener('click', function () {
      var start = input.selectionStart, end = input.selectionEnd;
      set(input.type === 'password');
      if (document.activeElement === input && start != null) { try { input.setSelectionRange(start, end); } catch (e) {} }
    });
    /* hide again before the form is sent, so the browser treats it as a password */
    if (input.form) input.form.addEventListener('submit', function () { set(false); }, true);
    wrap.appendChild(b);
    /* keep the eye centred on the box even when the box has outer margins */
    var place = function () { if (input.offsetHeight) b.style.top = (input.offsetTop + input.offsetHeight / 2) + 'px'; };
    place();
    if (window.ResizeObserver) new ResizeObserver(place).observe(input);
    input.addEventListener('focus', place);
  }
  function scan(root) {
    var list = (root.querySelectorAll ? root : document).querySelectorAll('input[type="password"]');
    for (var i = 0; i < list.length; i++) add(list[i]);
  }
  function start() {
    css();
    scan(document);
    if (window.MutationObserver) new MutationObserver(function (m) {
      for (var i = 0; i < m.length; i++) for (var j = 0; j < m[i].addedNodes.length; j++) {
        var n = m[i].addedNodes[j];
        if (n.nodeType !== 1) continue;
        if (n.matches && n.matches('input[type="password"]')) add(n); else scan(n);
      }
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
