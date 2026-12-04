(() => {
  document.querySelectorAll('[data-mcp-guide]').forEach(guide => {
    const tabs = [...guide.querySelectorAll('[data-mcp-tab]')];
    const panels = [...guide.querySelectorAll('[data-mcp-panel]')];
    if (!tabs.length || !panels.length) return;

    function activate(tab, moveFocus = false) {
      const selectedClient = tab.dataset.mcpTab;
      tabs.forEach(item => {
        const selected = item === tab;
        item.setAttribute('aria-selected', String(selected));
        item.tabIndex = selected ? 0 : -1;
      });
      panels.forEach(panel => { panel.hidden = panel.dataset.mcpPanel !== selectedClient; });
      if (moveFocus) tab.focus();
    }

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => activate(tab));
      tab.addEventListener('keydown', event => {
        let nextIndex;
        if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = tabs.length - 1;
        else return;
        event.preventDefault();
        activate(tabs[nextIndex], true);
      });
    });

    guide.querySelectorAll('[data-mcp-copy-config]').forEach(button => {
      button.addEventListener('click', async () => {
        const config = button.closest('.config-code-block')?.querySelector('[data-mcp-config]')?.textContent;
        if (!config || !navigator.clipboard) return;
        const label = RsspressoI18n.t('mcpCopyConfig');
        try {
          await navigator.clipboard.writeText(config);
          button.textContent = RsspressoI18n.t('copied');
        } catch {
          button.textContent = RsspressoI18n.t('cliCopyFailed');
        }
        window.setTimeout(() => { button.textContent = label; }, 2000);
      });
    });
  });
})();
