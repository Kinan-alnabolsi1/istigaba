// Header of the two-step report flow: back arrow, title and "Step n of 2".
import { useTranslation } from 'react-i18next';
import { BackHeader } from '../../../components/BackHeader';

export function ReportFlowHeader({
  title,
  step,
  total,
  onBack,
}: {
  title: string;
  step: number;
  total: number;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  return (
    <BackHeader
      title={title}
      subtitle={t('mobile:reports.form.step', { step, total })}
      onBack={onBack}
    />
  );
}
