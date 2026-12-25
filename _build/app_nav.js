/* 导航修正：返回键按层级上一级，而不是一律回首页 */
'use strict';
(function () {
  if (typeof document === 'undefined') return;
  var lvl = 0; // 0 选年级 1 专项菜单 2 专项练习
  function label(t) { var b = document.querySelector('#view-tb .back-btn'); if (b) b.textContent = t; }
  if (typeof tbRenderBooks === 'function') {
    var oBooks = tbRenderBooks;
    tbRenderBooks = function () { lvl = 0; label('← 书院'); oBooks(); };
  }
  if (typeof tbCenterMenu === 'function') {
    var oMenu = tbCenterMenu;
    tbCenterMenu = function () { lvl = 1; label('← 选年级'); oMenu(); };
  }
  if (typeof tbMode === 'function') {
    var oMode = tbMode;
    tbMode = function () { lvl = 2; label('← 换专项'); oMode(); };
  }
  document.addEventListener('click', function (e) {
    var tbBack = e.target.closest && e.target.closest('#view-tb .back-btn');
    if (tbBack) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (lvl >= 2) tbCenterMenu(); else if (lvl === 1) tbRenderBooks(); else showView('home');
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
