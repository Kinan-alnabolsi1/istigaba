import { Card, CardTitle } from '@istigaba/web-ui';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, Pie, PieChart, XAxis, YAxis } from 'recharts';

type Kind = 'category' | 'severity' | 'source' | 'status';
const order = {
  severity: ['critical', 'high', 'medium', 'low', 'unclassified'],
  status: [
    'received',
    'under_review',
    'assigned',
    'en_route',
    'on_site',
    'mission_completed',
    'closed',
  ],
  source: ['manual', 'ai_bot', 'sos'],
  category: [] as string[],
};
export function Distribution({
  kind,
  values = {},
}: {
  kind: Kind;
  values?: Record<string, number> | undefined;
}) {
  const { t, i18n } = useTranslation();
  const names: string[] = order[kind];
  const rows = Object.entries(values).sort(([a, n], [b, m]) =>
    kind === 'category' ? m - n : names.indexOf(a) - names.indexOf(b),
  );

  const total = rows.reduce((sum, [, n]) => sum + n, 0);
  const ring = kind === 'source' || kind === 'severity';
  const series = rows.map(([name, n], index) => ({
    name,
    n,
    label: kind === 'category' || !names.includes(name) ? name : t(`reports:${kind}.${name}`),
    fill:
      kind === 'severity' && names.includes(name) && name !== 'unclassified'
        ? `var(--sev-${name}-solid)`
        : kind === 'severity'
          ? 'var(--chart-6)'
          : kind === 'source'
            ? `var(--chart-${(index % 6) + 1})`
            : 'var(--chart-1)',
    share: total ? Math.round((n * 1000) / total) / 10 : 0,
  }));
  return (
    <Card className="min-w-0 gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <CardTitle>{t(`web:ops.stats.by_${kind}`)}</CardTitle>
        <span className="text-xs text-muted-foreground">{t('web:ops.stats.share')}</span>
      </div>
      <div className="flex flex-1 flex-wrap items-center gap-x-5 gap-y-2">
        {ring && total > 0 && (
          <div className="relative mx-auto grid size-36 place-items-center" dir="ltr" aria-hidden>
            <PieChart width={144} height={144} accessibilityLayer={false}>
              <Pie
                data={series}
                dataKey="n"
                innerRadius={48}
                outerRadius={67}
                startAngle={90}
                endAngle={-270}
                isAnimationActive={false}
                stroke="var(--card)"
                strokeWidth={2}
              />
            </PieChart>
            <span className="absolute text-2xl font-bold tabular-nums">{total}</span>
          </div>
        )}
        <ul className="min-w-0 flex-1 basis-52 space-y-3 text-sm">
          {series.map(({ name, n, label, fill, share }) => (
            <li key={name} className="flex items-center gap-2">
              {ring && (
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: fill }}
                  aria-hidden
                />
              )}
              <bdi className="min-w-0 flex-1 wrap-anywhere">{label}</bdi>
              {!ring && (
                <div aria-hidden className="min-w-0 flex-1" dir="ltr">
                  <BarChart
                    responsive
                    style={{ width: '100%', height: 12 }}
                    data={[{ n }]}
                    layout="vertical"
                    margin={{ top: 0, bottom: 0, left: 0, right: 0 }}
                    accessibilityLayer={false}
                  >
                    <XAxis
                      type="number"
                      hide
                      domain={[0, total || 1]}
                      reversed={i18n.dir() === 'rtl'}
                    />
                    <YAxis type="category" hide />
                    <Bar
                      dataKey="n"
                      barSize={9}
                      radius={4}
                      isAnimationActive={false}
                      fill={fill}
                      background={{ fill: 'var(--chart-track)', radius: 4 }}
                    />
                  </BarChart>
                </div>
              )}
              <strong className="min-w-7 text-end tabular-nums">{n}</strong>
              <span className="w-14 text-end text-xs tabular-nums text-muted-foreground">
                <bdi dir="ltr">{share}%</bdi>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
