// Runs before first paint so the page never flashes the wrong theme.
try {
  const { theme } = JSON.parse(localStorage.getItem('balagha-site')) ?? {};
  if (theme === 'dark' || theme === 'light') document.documentElement.dataset.theme = theme;
} catch { /* no saved theme: the system setting applies */ }
