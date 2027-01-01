// 道具服打版工具的雲端接頭。
// 打版工具（app.js、sculpt.js）原本用 window.claude.use('db' | 'user' | 'downloads') 存紀錄和下載，
// 這個檔案提供同樣的介面，改接 Supabase 的 costume_records，所以打版工具的程式不用另外改一份。
window.claude = (function () {
  'use strict';
  var TABLE = 'costume_records', subs = [];
  async function refresh() {
    try {
      var rows = await DB.all(TABLE, [['at', 'desc'], ['id']]);
      var docs = rows.map(function (r) { return { id: r.id, data: function () { return { kind: r.kind, name: r.name, at: r.at, s: r.s }; } }; });
      subs.forEach(function (s) { s.ok({ docs: docs }); });
    } catch (e) { subs.forEach(function (s) { if (s.bad) s.bad(e); }); }
  }
  var col = {
    onSnapshot: function (ok, bad) { subs.push({ ok: ok, bad: bad }); refresh(); },
    doc: function (id) {
      return {
        set: async function (r) { await DB.run(DB.client.from(TABLE).upsert({ id: id, kind: r.kind, name: r.name, at: r.at, s: r.s })); await refresh(); },
        delete: async function () { await DB.run(DB.client.from(TABLE).delete().eq('id', id)); await refresh(); }
      };
    }
  };
  var parts = {
    db: { collection: function () { return col; } },
    user: { id: async function () { return DB.user && DB.user.id; } },
    downloads: { save: async function (f) {
      var a = document.createElement('a'), u = URL.createObjectURL(f.data instanceof Blob ? f.data : new Blob([f.data]));
      a.href = u; a.download = f.filename; a.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
    } }
  };
  return { use: async function (n) { await DB.ready; return parts[n] || null; } };
})();
