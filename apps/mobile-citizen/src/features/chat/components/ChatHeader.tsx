// The header of design 12: back arrow, "Operations room", "<type> report · #7D1C2B8E" under it (wraps,
// never cut) and the report status pill at the end (dot + label, never colour alone). The short id is
// isolated left to right so it keeps its order in the Arabic line.
import type { Schema } from '@istigaba/api-types';
import { useTranslation } from 'react-i18next';
import { BackHeader } from '../../../components/BackHeader';
import { shortId, StatusBadge } from '../../my-reports';

const LRI = '⁦';
const PDI = '⁩';

export function ChatHeader({
  report,
  onBack,
}: {
  report?: Pick<Schema<'CitizenReport'>, 'id' | 'status' | 'report_type'> | undefined;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const subtitle = report
    ? `${t('mobile:chat.typeReport', { type: report.report_type.name })} · ${LRI}#${shortId(report.id)}${PDI}`
    : undefined;
  return (
    <BackHeader
      title={t('mobile:chat.title')}
      subtitle={subtitle}
      action={report ? <StatusBadge status={report.status} /> : undefined}
      onBack={onBack}
    />
  );
}
