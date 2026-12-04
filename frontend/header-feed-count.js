(() => {
  let count;
  const label = document.getElementById('header-feed-count');
  function showCount() {
    if (!label || !Number.isInteger(count)) return;
    label.textContent = RsspressoI18n.t('catalogReady', { count: new Intl.NumberFormat(RsspressoI18n.language).format(count) });
    label.hidden = false;
  }
  document.addEventListener('rsspresso:language', showCount);
  fetch('/v1/catalog/count?status=active')
    .then(response => response.ok ? response.json() : null)
    .then(data => {
      if (!Number.isInteger(data?.count) || data.count < 0) return;
      count = data.count;
      showCount();
      document.dispatchEvent(new CustomEvent('rsspresso:active-feed-count', { detail: count }));
    }).catch(() => {});
})();
