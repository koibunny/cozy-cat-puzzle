// Keep this entry compatible with older WebViews so update guidance can render.
(function () {
  function failed(state, title, message) {
    var loading = document.getElementById('loading');
    document.getElementById('play-area').setAttribute('data-startup', state);
    loading.hidden = false;
    loading.innerHTML = '<p>' + title + '</p><p style="font-size:13px;max-width:260px;line-height:1.7;padding:0 16px">' + message + '</p><button id="startup-retry" class="modal-primary">重新打开</button>';
    var buttons = document.querySelectorAll('main button');
    for (var i = 0; i < buttons.length; i++) buttons[i].disabled = buttons[i].id !== 'startup-retry';
    document.getElementById('startup-retry').onclick = function () { location.reload(); };
  }
  if (typeof HTMLScriptElement.supports !== 'function' || !HTMLScriptElement.supports('importmap') ||
      typeof window.structuredClone !== 'function' || typeof window.PointerEvent !== 'function') {
    failed('unsupported', '需要更新浏览器', '请更新系统 WebView 或浏览器，再重新打开游戏。');
    return;
  }
  var entry = document.createElement('script');
  entry.type = 'module';entry.src = '/src/app.mjs';
  entry.onerror = function () { failed('load-failed', '小猫还没能到齐', '游戏资源没有加载完整，请重新打开。'); };
  document.body.appendChild(entry);
}());
