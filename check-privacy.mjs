// 個資檢查：node check-privacy.mjs　（開審核單前必跑，GitHub 也會自動跑）
// 找 email、手機、身分證字號、私密金鑰、不該放進來的檔案類型，以及提交紀錄裡的私人信箱。
// 找不到「姓名、地址」這類內容，所以人工逐行檢查還是要做。
import { execFileSync } from 'child_process';
import fs from 'fs';
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1e8 });
const okMail = /@(users\.noreply\.github\.com|anthropic\.com|github\.com|example\.(com|org))$/i;
const MAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const RULES = [
  ['手機號碼', /(?<!\d)09\d{2}[- ]?\d{3}[- ]?\d{3}(?!\d)/g],
  ['身分證字號', /(?<![A-Za-z0-9])[A-Z][12]\d{8}(?!\d)/g],
  ['私密金鑰', /sb_secret_[A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|postgres(ql)?:\/\/[^\s:]+:[^\s@]+@/g],
  ['舊式 Supabase 金鑰', /eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}/g]
];
const bad = [];
for (const f of git('-c', 'core.quotePath=false', 'ls-files', '-z', '--cached', '--others', '--exclude-standard').split('\0').filter(Boolean)) {
  if (/\.(xlsx?|docx?|csv|pdf|zip|heic|jpe?g)$/i.test(f) || /備份.*\.json$|匯入.*\.json$/.test(f)) bad.push([f, '', '這類檔案可能含個資，不可放進程式庫']);
  if (/^lib-.*\.js$/.test(f) || !fs.existsSync(f)) continue; // 第三方程式庫，由下載來源負責
  fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    for (const m of line.match(MAIL) || []) if (!okMail.test(m)) bad.push([f, i + 1, 'email']);
    for (const [n, re] of RULES) if (line.match(re)) bad.push([f, i + 1, n]);
  });
}
let log = '';
try { log = git('log', '--format=%h %ae %ce'); } catch { /* 還沒有提交 */ }
for (const l of log.split('\n').filter(Boolean)) {
  const [h, ...m] = l.split(' ');
  if (m.some(x => !okMail.test(x))) bad.push(['提交 ' + h, '', '提交紀錄含私人信箱，請到 GitHub 開啟「Keep my email addresses private（隱藏我的 email）」']);
}
// 只說位置，不把找到的內容印出來，避免寫進公開的檢查紀錄
for (const [f, n, why] of bad) console.log(`✕ ${f}${n ? ' 第 ' + n + ' 行' : ''}：${why}`);
console.log(bad.length ? `找到 ${bad.length} 處，請先處理再開審核單。` : '個資檢查通過（姓名、地址仍需人工逐行檢查）。');
process.exit(bad.length ? 1 : 0);
