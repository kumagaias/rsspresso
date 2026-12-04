(() => {
  document.querySelectorAll('.terminal-copy').forEach(button => {
    button.addEventListener('click', async () => {
      const code = button.parentElement?.querySelector('code');
      if (!code || !navigator.clipboard) return;
      try {
        let command = code.textContent;
        if (button.dataset.accountCli) {
          const token = document.getElementById('api-token')?.textContent || '';
          if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new Error('Token unavailable');
          command = command.replaceAll('{{TOKEN}}', token);
        }
        await navigator.clipboard.writeText(command);
        button.textContent = RsspressoI18n.t('cliCopied');
        setTimeout(() => { button.textContent = RsspressoI18n.t('cliCopy'); }, 2000);
      } catch {
        button.textContent = RsspressoI18n.t('cliCopyFailed');
      }
    });
  });
})();
