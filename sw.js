// 只做一件事：接住安卓手機「分享」過來的內容，暫存在這支手機，再打開素材收藏頁。
// 不快取任何網頁，所以網站更新後不會看到舊版。
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'POST' || new URL(e.request.url).href !== new URL('share-in', self.registration.scope).href) return;
  e.respondWith((async function () {
    var d = await e.request.formData(), got = d.getAll('files').filter(function (f) { return f && f.size; }), files = got.slice(0, 50);
    await caches.delete('materials-share');
    var c = await caches.open('materials-share');
    for (var i = 0; i < files.length; i++) await c.put('share/' + i, new Response(files[i], { headers: { 'content-type': files[i].type } }));
    await c.put('share/text', new Response(JSON.stringify({ n: files.length, more: got.length - files.length, title: d.get('title') || '', text: d.get('text') || '', url: d.get('url') || '' })));
    return Response.redirect(new URL('素材收藏.html#shared', self.registration.scope).href, 303);
  })());
});
