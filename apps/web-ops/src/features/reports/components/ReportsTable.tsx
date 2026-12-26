// Reports table (design p03). Rows open the detail page; nothing here mutates a report.
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@istigaba/web-ui';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { ReportSummary } from '../api/reports.api';
import { formatScore, formatTime, formatWaiting, shortRef } from '../lib/format';
import { ReporterLabel } from './ReporterLabel';
import { SeverityBadge } from './SeverityBadge';
import { StatusBadge } from './StatusBadge';

export function ReportsTable({ reports }: { reports: ReportSummary[] }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const none = t('web:ops.list.none');

  return (
    <Table wide aria-label={t('web:ops.list.title')}>
      <TableHeader>
        <TableRow>
          {(
            [
              'colPriority',
              'colReport',
              'colSeverity',
              'colStatus',
              'colArea',
              'colReporter',
              'colSource',
              'colWaiting',
              'colCreated',
            ] as const
          ).map((key) => (
            <TableHead key={key} className="text-start">
              {t(`web:ops.list.${key}`)}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {reports.map((r) => (
          <TableRow
            key={r.id}
            tabIndex={0}
            className="cursor-pointer focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
            onClick={() => void navigate(`/reports/${r.id}`)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void navigate(`/reports/${r.id}`);
            }}
          >
            <TableCell
              mobileLabel={t('web:ops.list.colPriority')}
              className="font-bold tabular-nums text-base"
            >
              {formatScore(r.priority_score, i18n.language) ?? none}
            </TableCell>
            <TableCell mobileLabel={t('web:ops.list.colReport')}>
              <div className="font-bold">{r.report_type.name}</div>
              <div className="text-xs text-muted-foreground">
                {r.report_type.category} · <bdi>{shortRef(r.id)}</bdi>
              </div>
            </TableCell>
            <TableCell mobileLabel={t('web:ops.list.colSeverity')}>
              <SeverityBadge severity={r.severity} />
            </TableCell>
            <TableCell mobileLabel={t('web:ops.list.colStatus')}>
              <StatusBadge status={r.status} />
            </TableCell>
            <TableCell mobileLabel={t('web:ops.list.colArea')}>
              {r.administrative_area ?? none}
            </TableCell>
            <TableCell mobileLabel={t('web:ops.list.colReporter')}>
              <ReporterLabel reporter={r.reporter} />
            </TableCell>
            <TableCell mobileLabel={t('web:ops.list.colSource')}>
              {t(`reports:source.${r.source}`)}
            </TableCell>
            <TableCell mobileLabel={t('web:ops.list.colWaiting')} className="tabular-nums">
              {formatWaiting(r.waiting_seconds) ?? none}
            </TableCell>
            <TableCell mobileLabel={t('web:ops.list.colCreated')} className="tabular-nums">
              {formatTime(r.created_at, i18n.language)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
