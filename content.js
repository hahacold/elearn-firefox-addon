/**
 * e等公務園學習小幫手 - 內容腳本 (Content Script)
 * 運行於各頁面與所有 iframe (包含 pathtree.php) 的 document_start 階段。
 * 負責將核心防護腳本注入至頁面主執行環境 (Main World)，並進行設定同步。
 */

(function () {
  'use strict';

  // 取得 Firefox WebExtension API
  const api = typeof browser !== 'undefined' ? browser : chrome;

  // 1. 同步立即注入核心 inject.js，確保比網頁任何腳本更早執行
  function injectMainScript() {
    try {
      const script = document.createElement('script');
      script.src = api.runtime.getURL('inject.js');
      script.async = false;
      const target = document.head || document.documentElement;
      if (target) {
        target.insertBefore(script, target.firstChild);
        script.onload = function () {
          script.remove();
        };
      }
    } catch (e) {
      console.error('[e等公務園學習小幫手] 注入核心腳本失敗:', e);
    }
  }

  // 立即執行注入
  injectMainScript();

  // 2. 非同步讀取已儲存的設定並同步至 Main World
  api.storage.local.get(
    {
      enabled: true,
      enableVisibilityBypass: true,
      enableIdleBypass: true,
      enableMultiWindowBypass: true,
      enableAutoConfirmModal: true,
      enableAutoNext: false,
      preventVideoPause: true
    },
    (savedConfig) => {
      window.postMessage(
        {
          type: 'ELEARN_UPDATE_CONFIG',
          config: savedConfig
        },
        '*'
      );
    }
  );

  // 3. 監聽來自 popup 的設定變更通知
  api.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'CONFIG_CHANGED') {
      window.postMessage(
        {
          type: 'ELEARN_UPDATE_CONFIG',
          config: message.config
        },
        '*'
      );
      sendResponse({ status: 'ok' });
    } else if (message.type === 'GET_PAGE_STATUS') {
      sendResponse({
        url: window.location.href,
        isPathtree: window.location.href.includes('pathtree.php'),
        isTop: window.self === window.top
      });
    }
    return true;
  });

  // 4. 轉發 Main World 的統計數據至擴充功能儲存庫
  window.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'ELEARN_STATS_UPDATE') {
      api.storage.local.set({ latestStats: event.data.stats });
    }
  });
})();
