(() => {
  document.querySelectorAll('.terminal-copy').forEach(button => {
    button.addEventListener('click', async () => {
      const code = button.parentElement?.querySelector('code');
      if (!code || !navigator.clipboard) return;
      try {
        await navigator.clipboard.writeText(code.textContent);
        button.textContent = RsspressoI18n.t('cliCopied');
        setTimeout(() => { button.textContent = RsspressoI18n.t('cliCopy'); }, 2000);
      } catch {
        button.textContent = RsspressoI18n.t('cliCopyFailed');
      }
    });
  });
})();
