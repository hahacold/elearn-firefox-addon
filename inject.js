/**
 * e等公務園學習小幫手 - 核心注入腳本 (Main World Inject Script)
 * 作用於網頁實際執行環境 (包含 pathtree.php 與各 iframe)，
 * 徹底解除視窗脫焦 (VisibilityChange)、定時閒置提醒 (moj_warning)、多重視窗限制等監控機制。
 */

(function () {
  'use strict';

  // 避免重複注入
  if (window.__ELEARN_HELPER_INJECTED__) {
    return;
  }
  window.__ELEARN_HELPER_INJECTED__ = true;

  console.log('[e等公務園學習小幫手] 核心腳本已啟動，環境:', window.location.href);

  // 預設配置
  const config = {
    enabled: true,
    enableVisibilityBypass: true,     // 視窗脫焦防護 (防 visibilitychange, blur)
    enableIdleBypass: true,           // 視窗閒置防護 (清除 moj_time_obj 與 moj_warning)
    enableMultiWindowBypass: true,    // 多重視窗防護 (阻斷 manifest.js 輪詢檢查)
    enableAutoConfirmModal: true,     // 自動確認/關閉閒置提醒彈窗
    enableAutoNext: false,            // 影片完畢自動下一單元 (選用)
    preventVideoPause: true           // 防止背景播放時被中斷
  };

  // 統計數據
  const stats = {
    visibilityBlocked: 0,
    idleTimersCleared: 0,
    modalsConfirmed: 0,
    multiWindowBlocked: 0
  };

  function sendStatsUpdate() {
    window.postMessage({
      type: 'ELEARN_STATS_UPDATE',
      stats: stats
    }, '*');
  }

  // 接收來自 content script 的設定更新
  window.addEventListener('message', function (event) {
    if (event.data && event.data.type === 'ELEARN_UPDATE_CONFIG') {
      Object.assign(config, event.data.config);
      console.log('[e等公務園學習小幫手] 配置已同步更新:', config);
    }
  });

  // =========================================================================
  // 1. 關閉視窗脫焦監控 (VisibilityChange / Blur / Focusout 偽裝)
  // =========================================================================
  if (config.enableVisibilityBypass) {
    // 偽裝 document.hidden 與 visibilityState
    try {
      Object.defineProperty(document, 'hidden', {
        get: () => false,
        configurable: true
      });
      Object.defineProperty(document, 'visibilityState', {
        get: () => 'visible',
        configurable: true
      });
      Object.defineProperty(document, 'webkitHidden', {
        get: () => false,
        configurable: true
      });
      Object.defineProperty(document, 'webkitVisibilityState', {
        get: () => 'visible',
        configurable: true
      });
    } catch (e) {
      console.warn('[e等公務園學習小幫手] 覆寫 visibilityState 失敗:', e);
    }

    // 偽裝 hasFocus 為始終聚焦
    try {
      document.hasFocus = function () {
        return true;
      };
    } catch (e) {}

    // 攔截 addEventListener：阻擋 visibilitychange 與頁面/容器 blur 事件註冊
    const originalAddEventListener = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (config.enabled && config.enableVisibilityBypass) {
        if (type === 'visibilitychange' || type === 'webkitvisibilitychange') {
          stats.visibilityBlocked++;
          sendStatsUpdate();
          console.log('[e等公務園學習小幫手] 成功阻擋 visibilitychange 監聽器註冊，目標:', this);
          return;
        }

        if (type === 'blur' || type === 'focusout') {
          // 若監聽對象為 window, document, 或是課程外層容器 #content
          if (
            this === window ||
            this === document ||
            (this instanceof Element && (this.id === 'content' || this.tagName === 'BODY' || this.tagName === 'HTML'))
          ) {
            stats.visibilityBlocked++;
            sendStatsUpdate();
            console.log('[e等公務園學習小幫手] 成功阻擋 blur/focusout 監聽器註冊，目標:', this);
            return;
          }
        }
      }
      return originalAddEventListener.apply(this, arguments);
    };

    // 阻斷屬性設定 (例如 document.onvisibilitychange = ...)
    try {
      ['onvisibilitychange', 'onwebkitvisibilitychange'].forEach((prop) => {
        Object.defineProperty(document, prop, {
          get: () => null,
          set: () => {
            console.log(`[e等公務園學習小幫手] 阻擋 document.${prop} 賦值`);
          },
          configurable: true
        });
      });

      ['onblur', 'onfocusout'].forEach((prop) => {
        Object.defineProperty(window, prop, {
          get: () => null,
          set: () => {
            console.log(`[e等公務園學習小幫手] 阻擋 window.${prop} 賦值`);
          },
          configurable: true
        });
      });
    } catch (e) {}

    // 捕獲階段阻止任何原生 visibilitychange / blur 事件冒泡傳遞
    ['visibilitychange', 'webkitvisibilitychange', 'blur'].forEach((eventName) => {
      window.addEventListener(
        eventName,
        function (e) {
          if (config.enabled && config.enableVisibilityBypass) {
            e.stopImmediatePropagation();
            e.stopPropagation();
          }
        },
        true
      );
      document.addEventListener(
        eventName,
        function (e) {
          if (config.enabled && config.enableVisibilityBypass) {
            e.stopImmediatePropagation();
            e.stopPropagation();
          }
        },
        true
      );
    });
  }

  // =========================================================================
  // 2. 關閉視窗閒置監控 (moj_warning_start / moj_warning_dialog / moj_time_obj)
  // =========================================================================
  const noop = function () {
    console.log('[e等公務園學習小幫手] 已攔截並阻絕 moj 警告函式觸發');
  };

  function neutralizeMoj() {
    // 1. 破壞 moj_warning_start 函式
    try {
      Object.defineProperty(window, 'moj_warning_start', {
        get: () => noop,
        set: () => {
          console.log('[e等公務園學習小幫手] 阻擋嘗試設定 moj_warning_start');
        },
        configurable: true
      });
    } catch (e) {
      window.moj_warning_start = noop;
    }

    // 2. 破壞 moj_warning_dialog 函式
    try {
      Object.defineProperty(window, 'moj_warning_dialog', {
        get: () => noop,
        set: () => {
          console.log('[e等公務園學習小幫手] 阻擋嘗試設定 moj_warning_dialog');
        },
        configurable: true
      });
    } catch (e) {
      window.moj_warning_dialog = noop;
    }

    // 3. 攔截 moj_time_obj 計時器，任何賦值皆立即 clearTimeout
    try {
      let _timerId = null;
      Object.defineProperty(window, 'moj_time_obj', {
        get: () => _timerId,
        set: (val) => {
          if (config.enabled && config.enableIdleBypass && val) {
            clearTimeout(val);
            _timerId = null;
            stats.idleTimersCleared++;
            sendStatsUpdate();
            console.log('[e等公務園學習小幫手] 立即清除 moj_time_obj 閒置計時器 (ID:', val, ')');
          } else {
            _timerId = val;
          }
        },
        configurable: true
      });
    } catch (e) {
      if (typeof window.moj_time_obj !== 'undefined') {
        clearTimeout(window.moj_time_obj);
      }
    }

    // 4. 將閒置週期參數 co_alter_minute 調至極大值
    try {
      let _minute = 999999;
      Object.defineProperty(window, 'co_alter_minute', {
        get: () => _minute,
        set: (val) => {
          console.log('[e等公務園學習小幫手] 攔截 co_alter_minute 賦值:', val, '，重設為極大值');
          _minute = 999999;
        },
        configurable: true
      });
    } catch (e) {}
  }

  neutralizeMoj();

  // =========================================================================
  // 3. 多重視窗限制解除 (阻斷 manifest.js 的多開偵測 setInterval)
  // =========================================================================
  const originalSetInterval = window.setInterval;
  window.setInterval = function (handler, timeout, ...args) {
    if (config.enabled && typeof handler === 'function') {
      const code = handler.toString();

      // 檢查是否為閒置提醒或多開視窗檢測的輪詢函式
      const isMonitoring =
        (config.enableIdleBypass && (code.includes('co_alter_minute') || code.includes('moj_warning'))) ||
        (config.enableMultiWindowBypass &&
          (code.includes('多重視窗') ||
            (code.includes('manifest') && (code.includes('window') || code.includes('interval'))) ||
            (code.includes('checkMulti') || code.includes('isMultiWindow'))));

      if (isMonitoring) {
        stats.multiWindowBlocked++;
        sendStatsUpdate();
        console.log('[e等公務園學習小幫手] 成功阻斷多開或閒置監控的 setInterval 輪詢！');
        // 傳回空函式，避免阻礙後續可能的 clearInterval
        return originalSetInterval(() => {}, timeout || 10000);
      }
    }
    return originalSetInterval.apply(this, arguments);
  };

  // =========================================================================
  // 4. 攔截原生彈窗與自動點擊「閱讀閒置提醒」確定按鈕
  // =========================================================================
  // 攔截 window.confirm 與 window.alert
  const originalConfirm = window.confirm;
  window.confirm = function (message) {
    if (config.enabled && config.enableAutoConfirmModal && typeof message === 'string') {
      if (message.includes('閒置') || message.includes('登出') || message.includes('繼續學習') || message.includes('確定')) {
        console.log('[e等公務園學習小幫手] 自動確認原生 confirm 彈窗:', message);
        stats.modalsConfirmed++;
        sendStatsUpdate();
        return true;
      }
    }
    return originalConfirm.apply(this, arguments);
  };

  const originalAlert = window.alert;
  window.alert = function (message) {
    if (config.enabled && config.enableAutoConfirmModal && typeof message === 'string') {
      if (message.includes('閒置') || message.includes('登出') || message.includes('提醒')) {
        console.log('[e等公務園學習小幫手] 自動忽略原生 alert 警告彈窗:', message);
        stats.modalsConfirmed++;
        sendStatsUpdate();
        return;
      }
    }
    return originalAlert.apply(this, arguments);
  };

  // 尋找並自動點擊網頁中的閒置提醒確認按鈕
  function autoDismissIdleModals() {
    if (!config.enabled || !config.enableAutoConfirmModal) return;

    const bodyText = document.body ? document.body.innerText : '';
    const idleKeywords = ['閱讀閒置提醒', '未回應將於', '自動登出', '閒置提醒', '是否繼續學習'];
    const hasIdleText = idleKeywords.some((kw) => bodyText.includes(kw));

    if (hasIdleText) {
      console.log('[e等公務園學習小幫手] 偵測到閒置提醒文字，正在定位確認按鈕...');
      // 搜尋確認按鈕
      const buttons = document.querySelectorAll(
        'button, input[type="button"], input[type="submit"], a.btn, .btn, .confirm, .swal2-confirm, .ui-dialog-buttonpane button'
      );
      for (const btn of buttons) {
        const text = (btn.innerText || btn.value || '').trim();
        if (text.includes('確定') || text.includes('確認') || text.includes('繼續學習') || text.includes('OK')) {
          console.log('[e等公務園學習小幫手] 已自動點擊閒置確認按鈕:', btn);
          btn.click();
          stats.modalsConfirmed++;
          sendStatsUpdate();
          break;
        }
      }
    }
  }

  // =========================================================================
  // 5. 影片播放防暫停與自動下一單元輔助
  // =========================================================================
  function setupVideoHelpers() {
    const videos = document.querySelectorAll('video');
    videos.forEach((video) => {
      if (video.__elearn_bound__) return;
      video.__elearn_bound__ = true;

      // 監聽播放結束事件 (自動下一單元)
      video.addEventListener('ended', function () {
        if (!config.enabled || !config.enableAutoNext) return;
        console.log('[e等公務園學習小幫手] 偵測到影片播放完畢，準備在 3 秒後跳轉下一單元...');
        setTimeout(() => {
          findAndClickNextUnit();
        }, 3000);
      });
    });
  }

  function findAndClickNextUnit() {
    // 常見下一單元按鈕特徵
    const nextSelectors = [
      '#btnNext',
      '.btn-next',
      'a[title="下一單元"]',
      'a[title="下一個"]',
      'button[title="下一單元"]',
      '.next-step',
      '#next_item',
      '.course-next'
    ];

    for (const sel of nextSelectors) {
      const el = document.querySelector(sel);
      if (el && el.offsetParent !== null) {
        console.log('[e等公務園學習小幫手] 找到下一單元按鈕，點擊:', el);
        el.click();
        return;
      }
    }

    // 若按鈕文字含有「下一單元」或「下一個」
    const links = document.querySelectorAll('a, button');
    for (const link of links) {
      const t = (link.innerText || '').trim();
      if ((t.includes('下一單元') || t.includes('下一個') || t.includes('繼續學習')) && link.offsetParent !== null) {
        console.log('[e等公務園學習小幫手] 依文字找到下一單元連結，點擊:', link);
        link.click();
        return;
      }
    }
  }

  // =========================================================================
  // 6. 定期維護檢查 (每一秒巡邏一次，確保監控代碼無縫瓦解)
  // =========================================================================
  setInterval(() => {
    if (!config.enabled) return;

    if (config.enableIdleBypass) {
      // 確保 moj_time_obj 始終被清除
      if (typeof window.moj_time_obj !== 'undefined' && window.moj_time_obj) {
        clearTimeout(window.moj_time_obj);
        window.moj_time_obj = null;
      }

      // 確保 moj 警告函式不被重新覆蓋
      if (typeof window.moj_warning_start === 'function' && window.moj_warning_start !== noop) {
        window.moj_warning_start = noop;
      }
      if (typeof window.moj_warning_dialog === 'function' && window.moj_warning_dialog !== noop) {
        window.moj_warning_dialog = noop;
      }
    }

    if (config.enableAutoConfirmModal) {
      autoDismissIdleModals();
    }

    setupVideoHelpers();
  }, 1500);

  // 初次執行彈窗檢查與影片掛載
  document.addEventListener('DOMContentLoaded', () => {
    neutralizeMoj();
    autoDismissIdleModals();
    setupVideoHelpers();
  });

  console.log('[e等公務園學習小幫手] 防護機制已全數部署完畢！');
})();
