# AI_CONTEXT.md：我的素材收藏資料庫 多 AI 協作速查卡

網站名稱是「我的素材收藏資料庫」，手機圖示和「分享」清單用短名「素材收藏」。原名「設計資料庫」，儲存庫、網址和改版指南檔名都沿用舊名，不可改。

兩個資料庫共用一個網站、一個 Supabase 專案：遊戲設計資料庫、道具服打版資料庫，另有兩邊共用的素材收藏，以及 cosplay 製作單和戲劇表演。網頁放在 GitHub Pages，資料放在 Supabase。

## 1. 不可違反的鐵則

1. **個資不進程式庫**：完整規則見 `AGENTS.md` 最上方。
2. **舊資料完全相容**：不可改名或刪除既有資料表、欄位、瀏覽器儲存名稱（`gamedb.v2`、`costume-` 開頭的項目）。加欄位只能新增，而且程式在欄位不存在時不能壞。
3. **純前端、零編譯、同層部署**：所有 `.html`、`.js` 放在根目錄，不用 npm 或打包工具。第三方程式庫放在本站的 `lib-*.js`，不從外部網站載入。
4. **金鑰只放 `config.js`**：只能放專案網址和 `sb_publishable_` 公開金鑰。`sb_secret_`、`service_role`、資料庫密碼絕對不可出現在任何檔案。
5. **每張資料表都要開保護**：新表一律加進 `資料庫建置.sql` 第 5 節的清單（開 RLS、只給登入者、只放行 `is_app_admin()`）。**絕對不可 `disable row level security`、`grant … to anon`，或把圖片空間改成公開。** 唯一例外（使用者 2027-01-01 同意）：`遊戲讀取劇本.sql` 的 `active_game_script()`，遊戲不登入只能讀 `gamescriptlive:遊戲代號` 這一列裡的劇本。不可擴大它能讀的範圍，也不可照這個例子再開別的；這一列不可放真實個資。
6. **不用共用密碼**：每個人用自己的帳號登入，不可在程式裡寫通行碼。
7. **每頁都要登入檢查**：新頁面用 `<html class="locked">`，依序載入 `config.js`、`lib-supabase.js`、`auth.js`，等 `DB.ready` 之後才讀資料。`登入.html` 是唯一例外。
8. **安全政策（CSP）**：每頁開頭都有一行 `Content-Security-Policy`，禁止行內程式，所以 JS 要寫在 `.js` 檔，不可用 `onclick="…"`。
9. **顯示使用者輸入的文字要跳脫**：用 `esc()` 或 `textContent`。
10. **不編造資料**：尺寸表、打版公式要有來源；不確定就問使用者。
11. **AI 預設不能連資料庫**：使用者只在建立時短暫授權，已取消。要改資料表，就把 SQL 更新到 `資料庫建置.sql`，先用白話說明影響，由使用者決定自己貼到 Supabase 執行，或再次短暫授權。不可要求使用者提供密碼或私密金鑰。

## 2. 檔案

| 檔案 | 用途 |
|---|---|
| `index.html` | 所有資料庫的共用入口（使用者 2027-01-01 決定：共用入口、資料不搬）。老庄、全人、TRIZ、AI 新知、機器人是別的網站，這裡只放連結，各自登入；個案等據點資料不可搬進來 |
| `nav.js`、`nav.css` | 全站導覽列，除了登入頁每頁都有，含「登出」。新頁面加進 `nav.js` 的 `PAGES`。各頁自己的分頁（例如打版工具）放在頁面標題旁，不要混在一起 |
| `登入.html`、`login.js` | 登入 |
| `auth.js` | 登入檢查、`DB.all()` 分頁讀取、`DB.run()` 執行並丟出錯誤 |
| `遊戲設計資料庫.html`、`game.js`、`game.css` | 角色、謎題、試玩紀錄的畫面。欄位定義在 `game.js` 的 `const T=`。一定先選遊戲（`#games` 是遊戲清單），四個分頁只顯示那款遊戲的資料，新增時自動歸到那款；資料的 `game` 是空的就列在「還沒歸到遊戲」。種類、系列存在 `app_settings` 的 `gamecats`（`{遊戲名稱:{kind,series}}`），在「新增遊戲、設定分類」修改 |
| `game-script.js` | 遊戲設計頁的「劇本」分頁（`#script`、`#script=編號`）：一幕一頁，有台詞、圖片、背景音樂、音效，版本可保存、換回、刪除。全部在 `app_settings`：`gamescript:編號` 是正在修改的內容，`gamescriptver:劇本:版本` 是保存的版本（存好後不再改），`gamesound:`／`gamesoundpart:` 是切段的檔案（聲音，以及遊戲劇本檔用的圖片、模型）（單檔 10 MB、總量 60 MB，不可隨意調高），格式看 `body()`；圖片在 `game-images` 的 `gamescript/`。**圖片和聲音由各版本共用，只能用 `sweep()` 刪**，它會先確認沒有任何劇本或版本在用。換回版本前一定先自動保存現在的內容。匯入的遊戲劇本檔（.json）是同一種資料，多了 `play`（劇本）和 `files`（檔案名稱），畫面在 `game-play.js`；`gamescriptform:遊戲代號` 是欄位表，`gamescriptlive:遊戲代號` 是遊戲正在用的那一份。**`gamescriptlive:` 不用登入就讀得到，只能用 `GamePlay.pack(…, true)` 產生**，正在用的版本不能刪。劇本、圖片、聲音**不可放進程式庫** |
| `game-play.js` | 遊戲劇本檔（`format: game-script` 第 2 版）的整理、檢查和編輯畫面，不碰雲端。所有格子照欄位表自動產生，**不可把格子名稱、劇本內容或原版內容寫進程式**。`check()` 的規則和遊戲的 `script.js` 相同，要改就兩邊一起改。自己放的檔案在草稿和版本裡只存 `file:編號`，下載或給遊戲用時才把內容放回劇本，所以不用公開圖片空間。欄位表裡 `memo: true` 的格子（個性、祕密等）不可公開：`pack()` 會拿掉，`遊戲讀取劇本.sql` 也會再拿掉一次；新增註記欄位時兩邊都要加 |
| `store.js` | 遊戲資料的雲端讀寫、圖片、備份、還原。加欄位要同時改 `COLS`、`T` 和 SQL |
| `道具服打版資料庫.html`、`app.js`、`data.js`、`engine.js`、`dress.js`、`view3d.js`、`output.js`、`costume.css` | 打版工具：尺寸表、版型公式、3D、PDF／SVG |
| `sculpt-core.js`、`sculpt-model.js`、`sculpt.js`、`flat-worker.js` | 圖片建模、拆片、展平 |
| `photos.js` | 道具服試穿照：匯入（ZIP 或圖片，檔名開頭 `01_`～`14_` 對應 `dress.js` 的 `src.file`）、滑鼠移過去的縮圖、放大。照片存在 `game-images` 的 `costume/款式id.jpg`，**不可放進程式庫** |
| `mypatterns.js` | 「截圖做版型」分頁（`#shots`）和版型庫的「我的版型」。一個版型是 `app_settings` 的一列，key 為 `pattern:編號`，格式看 `clean()`；原圖和縮圖在 `game-images` 的 `patterns/`。**網站不會看圖**：把素材截圖合成 PDF，使用者連同 `ask()` 的說明傳給 AI，再貼回 JSON。版型＝現有公式 `pat.t`＋選項 `pat.p`，數字以身高 165 公分、歐碼 38 為準，`params()` 依身形換算；`app.js` 的 `mn()`、`refit()`、`useMine()` 負責套用，帶入打版工具新版時要保留。**刪素材的順序不可改**：版型、原圖、縮圖都寫入並重新讀回確認後，才刪素材；還有其他用途的素材只記 `used`，不刪。截圖和縮圖**不可放進程式庫** |
| `素材收藏.html`、`materials.js`、`materials.css` | 素材收藏：連結、圖片、標籤、筆記。一筆素材是 `app_settings` 的一列，key 為 `material:編號`，內容格式看 `clean()`；`uses` 是全部用途（`use` 是第一個，給舊資料用），`used` 是「已用在哪裡」，由其他資料庫的「待用素材」寫入（目前有 TRIZ 的 `materials-pick.js`），這兩個欄位改格式要兩邊一起改；`#m=編號` 直接打開一筆；圖片在 `game-images` 的 `materials/`。`#add=`（書籤按鈕）、`#u=`（iPhone 捷徑）、`#shared`（安卓分享）是使用者手機和瀏覽器裡已設定好的入口，**檔名和這三個寫法都不可改**。這頁的 CSP 多放行 `i.ytimg.com`，只用來顯示 YouTube 封面 |
| `batch.js` | 素材收藏的批次存連結、批次存截圖、取消這次匯入。LINE 記錄和 YouTube 匯出檔只在瀏覽器裡讀，**只可存連結，不可存對話或人名**。`#batch`、`#shots`、`#use=用途` 是首頁用的入口。影片名稱向 YouTube 查詢（CSP 多放行 `www.youtube.com`），只送影片網址 |
| `cosplay製作.html`、`cosplay.js`、`cosplay.css` | cosplay 製作單：參考圖、部件（看到的、推算的、材料、做法、安全、對應版型）、進度。一份是 `app_settings` 的一列，key 為 `cosplay:編號`，格式看 `clean()`；圖片在 `game-images` 的 `cosplay/`。**網站不會看圖**：使用者把圖傳給 AI，AI 依頁面上「複製給 AI 的說明」（`prompt()`）的格式產生 `.json`，使用者再匯入。分析檔與角色圖只給使用者，**不可放進程式庫** |
| `cosplay-patterns.js` | cosplay 版型：羽織、制服外套、百褶裙、襪套／靴套、草履、假髮、刀劍。寫法和 `dress.js` 相同，打版頁與 cosplay 頁都會載入 |
| `戲劇表演.html`、`stage.js`、`stage.css` | 戲劇表演：場景圖、字幕、音樂、AI 寫劇本。一齣戲是 `app_settings` 的一列，key 為 `stage:編號`，格式看 `clean()`；場景圖在 `game-images` 的 `stage/`。音樂檔在使用者瀏覽器的 IndexedDB（`stage-music`，名稱不可改），因為圖片空間只收 5 MB 以下的圖片。**做好的演出檔**（含音樂）壓縮後切段存在 `app_settings`：`stagefile:編號` 是說明、`stagepart:編號:段` 是內容，總量上限 200 MB（免費資料庫共 500 MB，超過整個網站可能被暫停服務，不可調高）。匯入演出檔只讀資料（`unpack()`），不可執行或原樣保存別人的 html。字幕直接存成文字（一行一句，寫法看 `stage-player.js` 的 `cues()`），`script()` 負責把整份劇本分場。**網站不會自己寫劇本**：`prompt()` 產生說明，使用者貼給 AI 再貼回來。劇本、圖片、音樂、演出檔**不可放進程式庫** |
| `stage-player.js` | 演出播放器和操作台。網站播放與下載的演出檔共用同一份，整份會寫進演出檔，所以不可依賴其他檔案、不可連網。演出畫面不套用 80% 縮小 |
| `looks.js` | 打版頁的 cosplay 角色：讀製作單、提供角色清單，並在 3D 圖旁顯示角色原始圖（`#ref`）。角色部件的按鈕與分組在 `app.js` 的 `cosPick()`；新增 cosplay 版型時，把 id 加進 `GROUPS` 和 `COS` |
| `manifest.webmanifest`、`sw.js`、`logo.svg`、`logo-*.png`（遊戲、道具服、cosplay、戲劇四頁的分頁圖示另用 `tab-*.svg`，方便在瀏覽器分辨） | 讓安卓手機可以安裝素材收藏並出現在「分享」清單。安裝後打開的是首頁。分享可收圖片、.txt、.csv，一次最多 50 個。`sw.js` 只接分享內容，不快取網頁，不可加快取 |
| `cloud-bridge.js` | 打版工具的雲端接頭：提供 `window.claude.use('db'／'user'／'downloads')`，改接 `costume_records` |
| `設定與備份.html`、`settings.js` | 填寫人與遊戲名稱、備份、還原 |
| `AI交接紀錄.html`、`handoff.js` | 開工指令，讀改版指南顯示紀錄 |
| `資料庫建置.sql`、`加入使用者.sql` | 在 Supabase 的 SQL Editor 執行。第二個檔案裡的 email 只在 Supabase 裡填，不可存回來 |
| `遊戲讀取劇本.sql` | 讓遊戲讀取使用中的那一份劇本，由使用者自己貼到 Supabase 執行。最後一行是復原方法 |
| `check-privacy.mjs` | 自動個資檢查 |

打版工具在使用者的 Claude 頁面另有一份。從那邊帶入新版時，只覆蓋打版用的 `.js` 和 `costume.css`（原名 `style.css`，最後要保留 `.locked` 那行），不要覆蓋 `道具服打版資料庫.html` 和 `cloud-bridge.js`。覆蓋後要重新檢查個資。「打版」頁的款式分類（`app.js` 的 `GROUPS`、`costume.css` 的 `.grps`／`.opts`）和電腦 80% 顯示只在這個網站有，帶入新版時要保留；新增款式時把 id 加進 `GROUPS`。`app.js` 裡呼叫 `Photos` 的三處也要保留。cosplay 頁用 `#open=` 帶款式和尺寸過來（`app.js` 的 `incoming()`），以及 `R.arm`（人台手臂角度）、`R.tint`（指定顏色）也要保留。

## 3. 資料表

`app_admins`（可用名單，角色 owner／editor，只能在 Supabase 後台改）、`app_settings`（設定 `people`、`games`、`gamecats`，以及 `gamescript:`／`gamescriptver:`／`gamescriptform:`／`gamescriptlive:`／`gamesound:`／`gamesoundpart:` 開頭的遊戲劇本、 `material:` 開頭的素材、`pattern:` 開頭的我的版型、`cosplay:` 開頭的製作單、`stage:` 開頭的戲、`stagefile:`／`stagepart:` 開頭的演出檔；讀設定時要指定 key，不要整張讀）、`game_characters`、`game_puzzles`、`game_playtests`、`game_character_puzzle`、`game_playtest_puzzle`、`game_playtest_character`、`costume_records`。圖片在不公開的 `game-images`，用 6 小時有效的網址顯示。

## 4. 免費版要注意

- Supabase 免費專案一週沒人使用會暫停，擁有者到後台按「Restore project（恢復專案）」。
- 免費版沒有自動備份，大量修改前後請使用者到「設定與備份」下載一份。
- 後台的「Allow new users to sign up（允許新使用者註冊）」要保持關閉。

## 5. 收工前檢查

1. `node check-privacy.mjs`
2. 每個改過的 `.js` 跑 `node --check 檔名.js`
3. 實際打開改過的頁面看一次，電腦和手機寬度都要看
4. 改版指南補一列
