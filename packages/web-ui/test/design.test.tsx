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
  LoadingSkeleton,
  ThemeSwitcher,
  UserBlock,
} from '../src';
import { LoginForm } from '../src/auth';
import { renderWithI18n } from './i18n-wrapper';

const ar = resources.ar;
const themeLabels = { label: 'المظهر', system: 'حسب النظام', light: 'فاتح', dark: 'داكن' };

it('NFR-022 loading placeholders announce one localized status and contain no active controls', () => {
  render(<LoadingSkeleton label="جار التحميل" rows={4} />);
  expect(screen.getByRole('status')).toHaveTextContent('جار التحميل');
  expect(document.querySelectorAll('[data-slot="skeleton-row"]')).toHaveLength(4);
  expect(screen.queryByRole('button')).toBeNull();
});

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

describe('NFR-022 compact preferences', () => {
  it('keeps the theme choices behind a named trigger, showing the active mode and a check', async () => {
    render(<ThemeSwitcher value="dark" onChange={() => {}} labels={themeLabels} />);
    const trigger = screen.getByRole('button', { name: 'المظهر' });
    expect(trigger.querySelector('.lucide-moon')).toBeInTheDocument();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(trigger);
    const items = await screen.findAllByRole('menuitemradio');
    expect(items.map((item) => item.textContent)).toEqual(['حسب النظام', 'فاتح', 'داكن']);
    for (const [i, icon] of ['monitor', 'sun', 'moon'].entries()) {
      expect(items[i]?.querySelector('.lucide-' + icon)).toBeInTheDocument();
      expect(items[i]).toHaveAttribute('aria-checked', String(i === 2));
    }
    expect(items[2]?.querySelector('.lucide-check')).toBeInTheDocument();
  });

  it('supports keyboard selection, Escape and focus return', async () => {
    const onChange = vi.fn();
    render(<ThemeSwitcher value="light" onChange={onChange} labels={themeLabels} />);
    const trigger = screen.getByRole('button', { name: 'المظهر' });
    trigger.focus();
    await userEvent.keyboard('{Enter}');
    await screen.findByRole('menuitemradio', { name: 'داكن' });
    await userEvent.keyboard('{End}{Enter}');
    expect(onChange).toHaveBeenCalledWith('dark');
    await userEvent.click(trigger);
    await userEvent.keyboard('{Escape}');
    expect(trigger).toHaveFocus();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['ar', 'en', 'English'],
    ['en', 'ar', 'العربية'],
  ] as const)('offers only the destination language from %s', async (value, destination, name) => {
    const onChange = vi.fn();
    render(
      <LanguageSwitcher
        value={value}
        onChange={onChange}
        labels={{ label: 'اللغة', ar: 'العربية', en: 'English' }}
      />,
    );
    const button = screen.getByRole('button', { name });
    expect(button).toHaveAttribute('lang', destination);
    expect(button).toHaveTextContent(name);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await userEvent.click(button);
    expect(onChange).toHaveBeenCalledWith(destination);
  });
});

describe('NFR-022 brand and layouts', () => {
  it.each(['ops', 'admin'] as const)(
    'FR-002 NFR-022 displays one brand mark for %s at every width',
    (app) => {
      renderWithI18n(
        <AuthLayout
          brandName="استجابة"
          brandLabel={ar.web.brand.mark}
          title={ar.web[app].title}
          description="وصف"
          accessNote="ملاحظة"
        >
          <LoginForm app={app} onSubmit={async () => {}} />
        </AuthLayout>,
      );
      expect(screen.getAllByRole('img')).toHaveLength(1);
    },
  );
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

  it('NFR-022 closes compact navigation with Escape and restores the menu button focus', async () => {
    render(
      <AppShell
        brand={{ name: 'استجابة', subtitle: 'الإدارة', markLabel: 'شعار' }}
        navLabel="القائمة"
        title="البلاغات"
        user={<span>user</span>}
        nav={<a href="#reports">reports</a>}
      >
        content
      </AppShell>,
    );
    const trigger = screen.getByRole('button', { name: 'القائمة' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const link = screen.getByRole('link', { name: 'reports' });
    link.focus();
    await userEvent.keyboard('{Escape}');
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(trigger);
    await userEvent.click(link);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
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
