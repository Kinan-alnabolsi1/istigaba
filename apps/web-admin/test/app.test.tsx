import { resources } from '@istigaba/i18n';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import { useLanguageStore } from '../src/stores/language.store';
import { useThemeStore } from '../src/stores/theme.store';
import { resetApp } from './helpers';

beforeEach(() => {
  resetApp('/');
  useLanguageStore.getState().setLanguage('ar');
  useThemeStore.getState().setPreference('system');
});

describe('NFR-022 web-admin shell', () => {
  it('NFR-022 renders the System Administration shell in Arabic, right-to-left, by default', async () => {
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: resources.ar.web.admin.title }),
    ).toBeInTheDocument();
    // S1: signed out, the shell shows the login page.
    expect(
      await screen.findByRole('heading', { name: resources.ar.web.admin.loginTitle }),
    ).toBeInTheDocument();
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');
  });

  it('NFR-022 switches to English left-to-right', async () => {
    render(<App />);
    await userEvent.click(await screen.findByRole('button', { name: resources.ar.language.en }));

    expect(
      await screen.findByRole('heading', { name: resources.en.web.admin.title }),
    ).toBeInTheDocument();
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('NFR-022 switches between light and dark themes and marks the choice without colour alone', async () => {
    render(<App />);
    const trigger = await screen.findByRole('button', { name: resources.ar.theme.label });
    await userEvent.click(trigger);
    const dark = await screen.findByRole('menuitemradio', { name: resources.ar.theme.dark });
    await userEvent.click(dark);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(trigger.querySelector('.lucide-moon')).toBeInTheDocument();
    expect(localStorage.getItem('istigaba-theme')).toBe('dark');

    await userEvent.click(trigger);
    expect(screen.getByRole('menuitemradio', { name: resources.ar.theme.dark })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await userEvent.click(screen.getByRole('menuitemradio', { name: resources.ar.theme.light }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('NFR-022 web-admin marks <html> with data-app="admin" and links the favicons', async () => {
    const { readFileSync } = await import('node:fs');
    const html = readFileSync(`${process.cwd()}/index.html`, 'utf8');

    expect(html).toMatch(/<html[^>]*data-app="admin"/);
    expect(html).toContain('href="/favicon.ico"');
    expect(html).toContain('href="/favicon-32.png"');
  });
});
