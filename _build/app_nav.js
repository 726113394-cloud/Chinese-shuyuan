/* 导航修正：左上角返回键按层级返回；诗词详情/非书架返回书架 */
'use strict';
(function () {
  if (typeof document === 'undefined') return;
  document.addEventListener('click', function (e) {
    var tbBack = e.target.closest && e.target.closest('#view-tb .back-btn');
    if (tbBack) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (typeof window.tbBack === 'function') window.tbBack();
      else showView('home');
      return;
    }
    var pmBack = e.target.closest && e.target.closest('#view-poem .back-btn');
    if (pmBack && typeof pmDetailId !== 'undefined') {
      if (pmDetailId || (typeof pmTab !== 'undefined' && pmTab !== 'shelf')) {
        e.preventDefault(); e.stopImmediatePropagation();
        pmDetailId = null;
        if (typeof setPmTab === 'function') setPmTab('shelf'); else if (typeof renderShelf === 'function') renderShelf();
      }
    }
  }, true);
})();
