import { resources } from '@istigaba/i18n';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  AppShell,
  AuthLayout,
  BrandMark,
  LanguageSwitcher,
  PasswordField,
  ThemeSwitcher,
  UserBlock,
} from '../src';
import { LoginForm } from '../src/auth';
import { renderWithI18n } from './i18n-wrapper';

const ar = resources.ar;
const themeLabels = { label: 'المظهر', system: 'حسب النظام', light: 'فاتح', dark: 'داكن' };

describe('NFR-022 PasswordField eye toggle (design fix)', () => {
  it('NFR-022 shows Eye while hidden and EyeOff while visible, with i18n labels and aria-pressed', async () => {
    render(
      <PasswordField
        label="كلمة المرور"
        showLabel="إظهار كلمة المرور"
        hideLabel="إخفاء كلمة المرور"
      />,
    );
    const input = screen.getByLabelText('كلمة المرور');
    const toggle = screen.getByRole('button', { name: 'إظهار كلمة المرور' });

    expect(input).toHaveAttribute('type', 'password');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(toggle.querySelector('svg')).toHaveClass('lucide-eye');

    await userEvent.click(toggle);

    expect(input).toHaveAttribute('type', 'text');
    const hide = screen.getByRole('button', { name: 'إخفاء كلمة المرور' });
    expect(hide).toHaveAttribute('aria-pressed', 'true');
    expect(hide.querySelector('svg')).toHaveClass('lucide-eye-off');
  });

  it('NFR-022 the toggle sits inside the 40 px field at the inline end with a 40x40 hit area', () => {
    render(<PasswordField label="p" showLabel="s" hideLabel="h" />);
    const toggle = screen.getByRole('button', { name: 's' });
    const input = screen.getByLabelText('p');

    expect(toggle.className).toMatch(/\bsize-10\b/);
    expect(toggle.className).toMatch(/\babsolute\b/);
    expect(toggle.className).toMatch(/\bend-0\b/);
    expect(input.className).toMatch(/\bh-10\b/);
    // Room for the toggle on the logical end side, so it mirrors in RTL.
    expect(input.className).toMatch(/\bpe-10\b/);
  });
});

describe('NFR-022 ThemeSwitcher radiogroup', () => {
  it('NFR-022 is a radiogroup of system, light and dark with Monitor, Sun and Moon icons', () => {
    render(<ThemeSwitcher value="system" onChange={() => {}} labels={themeLabels} />);

    const group = screen.getByRole('radiogroup', { name: 'المظهر' });
    const radios = screen.getAllByRole('radio');
    expect(group).toBeInTheDocument();
    expect(radios.map((r) => r.getAttribute('aria-label'))).toEqual(['حسب النظام', 'فاتح', 'داكن']);
    expect(radios.map((r) => r.querySelector('svg')?.getAttribute('class'))).toEqual([
      expect.stringContaining('lucide-monitor'),
      expect.stringContaining('lucide-sun'),
      expect.stringContaining('lucide-moon'),
    ]);
    // Each option carries a visible tooltip with the same text.
    for (const r of radios) expect(r.textContent).toContain(r.getAttribute('aria-label'));
  });

  it('NFR-022 marks the selected option with aria-checked and selected-state tokens, not colour alone', () => {
    render(<ThemeSwitcher value="dark" onChange={() => {}} labels={themeLabels} />);
    const dark = screen.getByRole('radio', { name: 'داكن' });
    const light = screen.getByRole('radio', { name: 'فاتح' });

    expect(dark).toHaveAttribute('aria-checked', 'true');
    expect(light).toHaveAttribute('aria-checked', 'false');
    expect(dark.className).toContain('bg-surface-selected');
    expect(dark.className).toContain('border-selected-border');
    // Roving tab stop: only the selected option is in the tab order.
    expect(dark).toHaveAttribute('tabindex', '0');
    expect(light).toHaveAttribute('tabindex', '-1');
  });

  it('NFR-022 selects with a click and moves with arrow keys', async () => {
    const onChange = vi.fn();
    render(<ThemeSwitcher value="system" onChange={onChange} labels={themeLabels} />);

    await userEvent.click(screen.getByRole('radio', { name: 'داكن' }));
    expect(onChange).toHaveBeenLastCalledWith('dark');

    screen.getByRole('radio', { name: 'حسب النظام' }).focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(onChange).toHaveBeenLastCalledWith('light');
  });
});

describe('NFR-022 LanguageSwitcher', () => {
  it('NFR-022 shows the short design labels and keeps the full language names as accessible names', () => {
    render(
      <LanguageSwitcher
        value="ar"
        onChange={() => {}}
        labels={{ label: 'اللغة', ar: 'العربية', en: 'English', arShort: 'عربي', enShort: 'EN' }}
      />,
    );
    const arBtn = screen.getByRole('button', { name: 'العربية' });
    const enBtn = screen.getByRole('button', { name: 'English' });

    expect(arBtn).toHaveTextContent('عربي');
    expect(enBtn).toHaveTextContent('EN');
    expect(arBtn).toHaveAttribute('aria-pressed', 'true');
    expect(arBtn.className).toContain('bg-primary');
    expect(enBtn).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('NFR-022 brand and layouts', () => {
  it('NFR-022 BrandMark is the mobile PNG on a white bordered tile, with explicit size and alt text', () => {
    render(<BrandMark label="استجابة / Istigaba" size={36} />);
    const img = screen.getByRole('img', { name: 'استجابة / Istigaba' });
    const tile = img.parentElement as HTMLElement;

    expect(img.tagName.toLowerCase()).toBe('img');
    expect(img.getAttribute('src')).toMatch(/logo-mark.*\.png/);
    expect(img).toHaveAttribute('width', '36');
    expect(img).toHaveAttribute('height', '36');
    // Same tile as packages/ui Logo.tsx: white, 1 px border, radius xl (14 px), no padding.
    expect(tile.className).toContain('rounded-xl');
    expect(tile.className).toContain('border-border');
    expect(tile.className).toContain('bg-text-on-chrome');
    expect(tile.className).not.toMatch(/\bp-\d/);
  });

  it('NFR-022 AuthLayout puts the hero on the start side and the form in main', () => {
    render(
      <AuthLayout
        brandName="استجابة"
        brandLabel="شعار استجابة"
        title="غرفة العمليات"
        description="وصف"
        accessNote="ملاحظة"
        controls={<span>controls</span>}
      >
        <p>form</p>
      </AuthLayout>,
    );
    const hero = screen.getByRole('complementary');
    const main = screen.getByRole('main');

    expect(hero.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(hero.className).toContain('bg-sidebar');
    expect(screen.getByRole('heading', { level: 1, name: 'غرفة العمليات' })).toBeInTheDocument();
    expect(main).toHaveTextContent('form');
    expect(main).toHaveTextContent('controls');
  });

  it('NFR-022 AppShell has a 228 px sidebar, a 60 px top bar with the page title, and the content', () => {
    render(
      <AppShell
        brand={{ name: 'استجابة', subtitle: 'غرفة العمليات', markLabel: 'شعار' }}
        navLabel="التنقل الرئيسي"
        title="الملف الشخصي"
        subtitle="بياناتك"
        actions={<span>actions</span>}
        user={<span>user</span>}
      >
        <p>content</p>
      </AppShell>,
    );
    const aside = screen.getByRole('complementary');
    const banner = screen.getByRole('banner');

    expect(aside.className).toContain('md:w-[228px]');
    expect(aside.className).toContain('bg-sidebar');
    expect(banner.className).toContain('h-[60px]');
    expect(screen.getByRole('heading', { level: 1, name: 'الملف الشخصي' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'التنقل الرئيسي' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveTextContent('content');
  });

  it('NFR-022 FR-003 UserBlock shows the avatar initial, name and role, and signs out', async () => {
    const onSignOut = vi.fn();
    render(
      <UserBlock
        name="دانة حداد"
        role="مشغل غرفة العمليات"
        signOutLabel="تسجيل الخروج"
        onSignOut={onSignOut}
      />,
    );

    expect(screen.getByText('د')).toBeInTheDocument();
    expect(screen.getByText('دانة حداد')).toBeInTheDocument();
    expect(screen.getByText('مشغل غرفة العمليات')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'تسجيل الخروج' }));
    expect(onSignOut).toHaveBeenCalledOnce();
  });
});

describe('FR-002 LoginForm design copy', () => {
  it('FR-002 uses the console title, subtitle, button and secure-session note from the web namespace', () => {
    renderWithI18n(<LoginForm app="ops" onSubmit={vi.fn()} />);

    expect(screen.getByRole('heading', { name: ar.web.ops.loginTitle })).toBeInTheDocument();
    expect(screen.getByText(ar.web.ops.loginSubtitle)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: ar.web.auth.submit })).toBeInTheDocument();
    expect(screen.getByText(ar.web.ops.secureNote)).toBeInTheDocument();
  });

  it('FR-002 the admin variant has its own title and no secure-session note', () => {
    renderWithI18n(<LoginForm app="admin" onSubmit={vi.fn()} />);

    expect(screen.getByRole('heading', { name: ar.web.admin.loginTitle })).toBeInTheDocument();
    expect(screen.getByText(ar.web.admin.loginSubtitle)).toBeInTheDocument();
    expect(screen.queryByText(ar.web.ops.secureNote)).toBeNull();
  });
});
