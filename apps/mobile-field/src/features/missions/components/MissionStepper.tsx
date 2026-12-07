// Mission progress (design 03-07): Assigned / En route / On site / Completed with the server times,
// "—" when a step is not reached. Done steps carry a check, the current step a ringed dot, pending
// steps an empty circle; each step also announces its name, time and state in words, so shape and
// colour are never the only signal.
import { Check, Text, useLang, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { formatDay, formatTime, isSameDay } from '../../../lib/dates';
import type { MissionDetail } from '../api/missions.api';
import { missionSteps, type MissionStep, type StepState } from '../format';

function useStepTime(): (iso: string | null) => string | null {
  const lang = useLang();
  return (iso) => {
    if (!iso) return null;
    const time = formatTime(iso, lang);
    return isSameDay(new Date(iso), new Date()) ? time : `${formatDay(iso, lang)} ${time}`;
  };
}

function Marker({ state }: { state: StepState }) {
  const tokens = useTokens();
  if (state === 'done') {
    return (
      <View className="h-7 w-7 items-center justify-center rounded-full bg-primary">
        <Check size={16} color={tokens['primary-foreground']} strokeWidth={3} />
      </View>
    );
  }
  if (state === 'current') {
    return (
      <View
        className="h-9 w-9 items-center justify-center rounded-full border-4 bg-primary"
        style={{ borderColor: tokens['surface-tint'] }}
      >
        <View
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: tokens['primary-foreground'] }}
        />
      </View>
    );
  }
  return (
    <View className="h-7 w-7 rounded-full border-2 bg-card" style={{ borderColor: tokens.input }} />
  );
}

function StepColumn({
  step,
  first,
  last,
  nextReached,
}: {
  step: MissionStep;
  first: boolean;
  last: boolean;
  nextReached: boolean;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const lang = useLang();
  const time = useStepTime()(step.at);
  const name = t(`mobile:missions.detail.step.${step.name}`);
  const state = t(`mobile:missions.detail.stepState.${step.state}`);
  const reached = step.state !== 'pending';
  const line = (on: boolean) => (on ? tokens.primary : tokens.border);
  return (
    <View
      testID={`mission-step-${step.name}`}
      accessible
      accessibilityLabel={[name, time, state].filter(Boolean).join(lang === 'ar' ? '، ' : ', ')}
      className="flex-1 items-center gap-1"
    >
      <View className="h-9 w-full items-center justify-center">
        {first ? null : (
          <View
            className="absolute h-0.5"
            style={{ start: 0, width: '50%', backgroundColor: line(reached) }}
          />
        )}
        {last ? null : (
          <View
            className="absolute h-0.5"
            style={{ end: 0, width: '50%', backgroundColor: line(nextReached) }}
          />
        )}
        <Marker state={step.state} />
      </View>
      <Text
        variant="caption"
        weight={reached ? 700 : 400}
        numberOfLines={1}
        style={{ color: reached ? tokens.foreground : tokens['text-secondary'] }}
      >
        {name}
      </Text>
      <Text
        variant="caption"
        className="text-center"
        style={{ color: tokens['text-secondary'], writingDirection: 'ltr' }}
      >
        {time ?? '—'}
      </Text>
    </View>
  );
}

export function MissionStepper({ mission }: { mission: MissionDetail }) {
  const { t } = useTranslation();
  const steps = missionSteps(mission);
  return (
    <View
      accessibilityRole="list"
      accessibilityLabel={t('mobile:missions.detail.progressLabel')}
      className="flex-row rounded-lg border border-border bg-card px-2 py-3"
    >
      {steps.map((step, index) => (
        <StepColumn
          key={step.name}
          step={step}
          first={index === 0}
          last={index === steps.length - 1}
          nextReached={(steps[index + 1]?.state ?? 'pending') !== 'pending'}
        />
      ))}
    </View>
  );
}
