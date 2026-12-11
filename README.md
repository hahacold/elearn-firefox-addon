# e等公務園學習小幫手 (Firefox 擴充插件 & 油猴腳本)

針對行政院人事行政總處「**e等公務園+學習平臺**」（`elearn.hrd.gov.tw`）客製開發的自動化輔助擴充功能。  
徹底解決繁瑣的手動除錯流程，自動在背景解除**視窗脫焦監控**、**定時閒置提醒**與**多開視窗限制**。

---

## 🚀 核心功能與原理

1. **關閉視窗脫焦監控（Anti-VisibilityChange & Blur）**
   * **原理**：網站原先將 `visibilitychange` 事件委派給匿名函式監聽 `<div id="content">`，當使用者切換分頁、縮小視窗或覆蓋視窗時觸發暫停。
   * **小幫手作法**：
     * 攔截 `EventTarget.prototype.addEventListener`，直接拒絕 `visibilitychange` 與頁面失焦 `blur` 監聽器的註冊。
     * 動態覆寫 `document.hidden`（固定回傳 `false`）與 `document.visibilityState`（固定回傳 `'visible'`）。
     * 捕獲階段阻止失焦事件冒泡，確保切換分頁或背景播放時課程持續累計時數。

2. **瓦解視窗閒置監控（Anti-Idle / moj_warning 破壞）**
   * **原理**：課程播放架構（如 `pathtree.php`）透過 `co_alter_minute`（每約 25 分鐘）設定 `moj_time_obj` 計時器，呼叫 `moj_warning_start` / `moj_warning_dialog` 跳出「閱讀閒置提醒，請點擊確定，未回應將於OO秒後自動登出」。
   * **小幫手作法**：
     * 破壞 `moj_warning_start` 與 `moj_warning_dialog` 函式定義，將其替換為空函式。
     * 監控 `moj_time_obj` 變數賦值，在計時器註冊的瞬間立即執行 `clearTimeout` 銷毀計時。
     * 循環巡檢機制，確保前端框架重載時立即瓦解閒置偵測。

3. **解除多重視窗/多開課程限制（Multi-Window Bypass）**
   * **原理**：網站於 `manifest.js` 中透過 `setInterval` 定時輪詢，偵測是否有其他分頁或課程同時開啟。
   * **小幫手作法**：
     * 深度攔截 `window.setInterval`，自動分析函式字串，當偵測到多開檢查或閒置警報代碼時，自動降級為無害的空定時器，允許背景同時進行多堂課程。

4. **自動確認「閱讀閒置提醒」漏網彈窗**
   * **原理**：若有特定頁面透過特殊 DOM 節點跳出確認框，外掛提供 MutationObserver 與智慧掃描，自動點擊「確定 / 確認 / 繼續學習」按鈕，並自動確認 `window.confirm` 原生視窗。

5. **影片播畢自動跳下一單元（選用輔助）**
   * 當 HTML5 影片播放完畢（`ended` 事件），延遲 3 秒後自動尋找並點擊課程目錄中的「下一單元」按鈕。

---

## 📦 檔案結構

```text
elearn-firefox-addon/
├── manifest.json            # Firefox WebExtension V3 設定檔 (包含 all_frames 與權限)
├── content.js               # 內容腳本：於 document_start 第一時間將核心代碼注入各框架
├── inject.js                # 核心注入腳本：在網頁主執行環境 (Main World) 覆寫 API
├── icons/                   # 16x16, 48x48, 128x128 插件圖示
├── popup/                   # 插件彈出視窗介面 (包含功能總開關、細項切換與即時統計)
│   ├── popup.html
│   ├── popup.css
│   └── popup.js
├── elearn-bypass.user.js     # 亦支援油猴腳本 (Tampermonkey / Violentmonkey 格式)
└── README.md
```

此外，已打包好的現成安裝包位於：
* `C:\Users\Simon\.gemini\antigravity\scratch\elearn-firefox-addon.xpi`
* `C:\Users\Simon\.gemini\antigravity\scratch\elearn-firefox-addon.zip`

---

## 🛠️ 安裝與使用方式

提供以下兩種最簡便的使用方式：

### 方式一：直接在 Firefox 載入擴充套件（推薦、功能最完整）

1. 開啟 **Firefox 瀏覽器**。
2. 在網址列輸入：`about:debugging#/runtime/this-firefox` 並按下 Enter。
3. 點選頁面右上方的「**載入暫時的附加元件...**」（Load Temporary Add-on...）。
4. 選擇資料夾路徑中的 `manifest.json`：
   ```text
   C:\Users\Simon\.gemini\antigravity\scratch\elearn-firefox-addon\manifest.json
   ```
   （或者直接選取 `elearn-firefox-addon.zip` 或 `elearn-firefox-addon.xpi`）。
5. 載入完成！Firefox 工具列會出現小幫手圖示。
6. 打開 [e等公務園+學習平臺](https://elearn.hrd.gov.tw/) 進入課程，點擊插件圖示即可看到「防護運作中」以及即時攔截統計次數。

> **提示**：Firefox 官方為了安全性，一般版 Firefox 在重啟瀏覽器後會卸載暫時擴充元件。若需要瀏覽器重啟後依然永久常駐，可採用「方式二」。

---

### 方式二：使用 Tampermonkey / Violentmonkey 油猴腳本（重開機永久常駐）

如果您習慣在 Firefox 中使用 **Tampermonkey（篡改猴）** 或 **Violentmonkey（暴力猴）**：

1. 開啟已安裝 Tampermonkey / Violentmonkey 的 Firefox。
2. 開啟擴充套件圖示，點選「**建立新腳本**」。
3. 將資料夾中的 `elearn-bypass.user.js` 內容全部複製並貼上取代編輯器內容。
4. 按下 `Ctrl + S` 儲存腳本。
5. 以後每次打開 `elearn.hrd.gov.tw`，腳本都會自動在所有分頁與 iframe 中生效，重啟瀏覽器依然有效！
