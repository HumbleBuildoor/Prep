// Loaded before the app, and on its own. If the app's code cannot start (a file that will not load, a mistake in a release),
// the page would sit on "Loading…" for ever. This says so and offers the two ways out. It never touches the household's data.
(function () {
  'use strict';
  var main = document.getElementById('main'), KEY = 'prep.guard';
  var waiting = function () { return !!main && main.textContent.trim() === 'Loading…'; };
  var refetch = function (list) { return Promise.all(list.map(function (u) { return fetch(u, { cache: 'reload' }).catch(function () { return null; }); })); };

  // The second half of "Get the latest version": this start has no offline copy in the way, so the files are fetched for real.
  var again = null;
  try { again = JSON.parse(sessionStorage.getItem(KEY) || 'null'); sessionStorage.removeItem(KEY); } catch (e) { /* no session storage */ }
  if (again && again.length && !(navigator.serviceWorker && navigator.serviceWorker.controller)) { refetch(again).then(function () { location.reload(); }); return; }

  function latest(btn, say) {
    btn.disabled = true; btn.textContent = 'Getting it…';
    fetch('./sw.js?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).catch(function () { return ''; }).then(function (text) {
      var list = [];
      try { list = JSON.parse('[' + ((text.match(/const FILES = \[([\s\S]*?)\];/) || [])[1] || '') + ']'); } catch (e) { /* handled below */ }
      if (!list.length) {      // never drop the offline copy with nothing to replace it
        btn.disabled = false; btn.textContent = 'Get the latest version';
        say.textContent = 'Could not reach the server. Nothing was changed. Try again with a better connection.'; return;
      }
      var controlled = !!(navigator.serviceWorker && navigator.serviceWorker.controller), jobs = [];
      try { if (navigator.serviceWorker) jobs.push(navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); })); } catch (e) { /* ignore */ }
      try { if (window.caches) jobs.push(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf('prep-') === 0; }).map(function (k) { return caches.delete(k); })); })); } catch (e) { /* ignore */ }
      Promise.all(jobs).catch(function () { /* ignore */ }).then(function () {
        var later = false;
        if (controlled) { try { sessionStorage.setItem(KEY, JSON.stringify(list)); later = true; } catch (e) { /* fetch here, which is better than nothing */ } }
        return later ? null : refetch(list);
      }).then(function () { location.reload(); });
    });
  }

  function show(why, slow) {
    if (!waiting()) return;      // the app drew something: it is running
    main.innerHTML = '<div class="wrap"><div class="card crash" role="alert"><h2></h2><p class="note">Your data is still on this phone. Nothing was deleted.</p>' +
      '<div class="actions start"><button class="btn primary" type="button">Get the latest version</button><button class="btn" type="button">Reload</button></div>' +
      '<p class="note crash-say"></p><p class="crash-why"></p></div></div>';
    main.querySelector('h2').textContent = slow ? 'Prep is slow to start' : 'Prep could not start';
    main.querySelector('.crash-why').textContent = why;
    var bs = main.querySelectorAll('button'), say = main.querySelector('.crash-say');
    bs[0].onclick = function () { latest(bs[0], say); };
    bs[1].onclick = function () { location.reload(); };
  }

  window.addEventListener('error', function (e) {
    var t = e.target, file = t && t !== window && /^(SCRIPT|LINK)$/.test(t.tagName || '');
    if (t && t !== window && !file) return;      // a picture that did not load is not the app failing to start
    var why = file ? 'A file did not load: ' + String(t.src || t.href).split('/').pop() : String(e.message || 'An error with no message');
    setTimeout(function () { show(why, false); }, 800);
  }, true);
  window.addEventListener('unhandledrejection', function (e) { var r = e.reason; setTimeout(function () { show(String((r && r.message) || r || 'An error with no message'), false); }, 800); });
  setTimeout(function () { show('Nothing was drawn after 15 seconds.', true); }, 15000);
})();
