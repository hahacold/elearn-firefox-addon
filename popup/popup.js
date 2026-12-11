/**
 * e等公務園學習小幫手 - 彈出式選單邏輯 (Popup Script)
 */

(function () {
  'use strict';

  const api = typeof browser !== 'undefined' ? browser : chrome;

  const fields = [
    'enabled',
    'enableVisibilityBypass',
    'enableIdleBypass',
    'enableMultiWindowBypass',
    'enableAutoConfirmModal',
    'enableAutoNext'
  ];

  const statusBadge = document.getElementById('statusBadge');
  const masterSwitch = document.getElementById('enabled');

  // 更新介面狀態標籤
  function updateBadge(isEnabled) {
    if (isEnabled) {
      statusBadge.textContent = '防護運作中';
      statusBadge.className = 'badge active';
    } else {
      statusBadge.textContent = '防護已暫停';
      statusBadge.className = 'badge inactive';
    }
  }

  // 讀取設定並套用至開關
  function loadSettings() {
    api.storage.local.get(
      {
        enabled: true,
        enableVisibilityBypass: true,
        enableIdleBypass: true,
        enableMultiWindowBypass: true,
        enableAutoConfirmModal: true,
        enableAutoNext: false,
        latestStats: {
          visibilityBlocked: 0,
          idleTimersCleared: 0,
          modalsConfirmed: 0,
          multiWindowBlocked: 0
        }
      },
      (data) => {
        fields.forEach((id) => {
          const el = document.getElementById(id);
          if (el && typeof data[id] !== 'undefined') {
            el.checked = data[id];
          }
        });

        updateBadge(data.enabled);
        updateStatsDisplay(data.latestStats);
      }
    );
  }

  // 更新即時統計數字
  function updateStatsDisplay(stats) {
    if (!stats) return;
    document.getElementById('statVisibility').textContent = stats.visibilityBlocked || 0;
    document.getElementById('statIdle').textContent = stats.idleTimersCleared || 0;
    document.getElementById('statModals').textContent = stats.modalsConfirmed || 0;
    document.getElementById('statMulti').textContent = stats.multiWindowBlocked || 0;
  }

  // 儲存設定並通知作用中的分頁
  function saveSettings() {
    const newConfig = {};
    fields.forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        newConfig[id] = el.checked;
      }
    });

    api.storage.local.set(newConfig, () => {
      updateBadge(newConfig.enabled);

      // 發送訊息給目前瀏覽中符合條件的所有分頁
      api.tabs.query({ url: ['*://*.hrd.gov.tw/*', '*://*.kcg.gov.tw/*'] }, (tabs) => {
        tabs.forEach((tab) => {
          api.tabs.sendMessage(tab.id, {
            type: 'CONFIG_CHANGED',
            config: newConfig
          }).catch(() => {
            // 忽略未注入或已關閉的分頁錯誤
          });
        });
      });
    });
  }

  // 綁定各個開關的 change 事件
  fields.forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('change', () => {
        saveSettings();
      });
    }
  });

  // 定期更新統計數字
  setInterval(() => {
    api.storage.local.get('latestStats', (data) => {
      if (data && data.latestStats) {
        updateStatsDisplay(data.latestStats);
      }
    });
  }, 1000);

  // 初始化
  document.addEventListener('DOMContentLoaded', loadSettings);
})();
