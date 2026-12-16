// Theme management

export function setupTheme() {
  const themeToggle = document.getElementById('theme-toggle') as HTMLButtonElement;
  const html = document.documentElement;
  
  // Load saved theme
  const savedTheme = localStorage.getItem('kanban-theme') || 'dark';
  html.setAttribute('data-theme', savedTheme);
  updateThemeButton(savedTheme);
  
  themeToggle?.addEventListener('click', () => {
    const currentTheme = html.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', newTheme);
    localStorage.setItem('kanban-theme', newTheme);
    updateThemeButton(newTheme);
  });
}

function updateThemeButton(theme: string) {
  const themeToggle = document.getElementById('theme-toggle') as HTMLButtonElement;
  if (themeToggle) {
    themeToggle.textContent = theme === 'dark' ? '☀️ Light' : '🌙 Dark';
  }
}
