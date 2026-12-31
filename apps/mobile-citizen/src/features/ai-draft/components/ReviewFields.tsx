// Fields of the draft review (FR-015, FR-016, FR-009; design 11-ai-review):
// - DraftInfoBanner: sparkles + "Draft from your voice message." (bold) + "Edit any field…". The
//   text-draft wording has no design (needs review).
// - TypeSelect: "name · category" with a chevron; opens a sheet with the manual report types
//   (purpose=manual_report, SOS excluded, D-25). The sheet has no design (needs review). A null type
//   reads "Not determined".
// - SeverityChips: Low / Medium / High / Critical, the selected chip filled with a check icon (never
//   colour alone; critical uses the destructive surface as on the page). A null severity selects
//   nothing and reads "Not determined" (Q8).
// - DeviceLocationLine: pin + the attached point (isolated LTR) or "will not be attached".
// - HideIdentityField: eye-off, "Hide my identity", the design's subtitle and a switch.
import {
  Check,
  ChevronDown,
  EyeOff,
  MapPin,
  Sparkles,
  SwitchRow,
  Text,
  useTokens,
  X,
} from '@istigaba/ui';
import { toFormErrors } from '@istigaba/mobile-auth';
import { useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isolateLtr } from '../../../lib/format';
import { useMessageText } from '../../../lib/messages';
import { useReportTypes } from '../../reports';
import type { DeviceLocation } from '../hooks/useDeviceLocation';
import { SEVERITY_LEVELS, type ReviewType, type SeverityLevel } from '../schemas/review.schema';

export function DraftInfoBanner({ mode }: { mode: 'text' | 'voice' }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const lead = t(
    mode === 'voice' ? 'mobile:aiDraft.review.bannerVoice' : 'mobile:aiDraft.review.bannerText',
  );
  return (
    <View
      className="flex-row items-start gap-3 rounded-lg p-4"
      style={{ backgroundColor: tokens['callout-info-bg'] }}
    >
      <Sparkles size={20} color={tokens['callout-info-fg']} strokeWidth={2} />
      <Text variant="body" className="flex-1 text-start" style={{ color: tokens.foreground }}>
        <Text variant="body" weight={700}>
          {lead}
        </Text>{' '}
        {t('mobile:aiDraft.review.bannerBody')}
      </Text>
    </View>
  );
}

function FieldLabel({ children }: { children: string }) {
  const tokens = useTokens();
  return (
    <Text variant="label" className="text-start" style={{ color: tokens['text-secondary'] }}>
      {children}
    </Text>
  );
}

function FieldError({ message, testID }: { message: string | undefined; testID?: string }) {
  const tokens = useTokens();
  if (!message) return null;
  return (
    <Text
      variant="caption"
      className="text-start"
      style={{ color: tokens['danger-text'] }}
      {...(testID ? { testID } : {})}
    >
      {message}
    </Text>
  );
}

function TypeSheet({
  visible,
  selectedId,
  onSelect,
  onClose,
}: {
  visible: boolean;
  selectedId: number | undefined;
  onSelect: (type: ReviewType) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const types = useReportTypes();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 justify-end" style={{ backgroundColor: tokens.scrim }}>
        <SafeAreaView
          edges={['bottom']}
          testID="review-type-sheet"
          className="max-h-[80%] rounded-t-2xl bg-card"
        >
          <View className="flex-row items-center gap-2 border-b border-border px-4 py-3">
            <Text variant="title-sm" accessibilityRole="header" className="flex-1 text-start">
              {t('mobile:aiDraft.review.chooseType')}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('mobile:aiDraft.review.closeTypes')}
              onPress={onClose}
              hitSlop={8}
              className="min-h-11 min-w-11 items-center justify-center"
            >
              <X size={22} color={tokens.foreground} strokeWidth={2} />
            </Pressable>
          </View>
          <ScrollView
            accessibilityRole="radiogroup"
            accessibilityLabel={t('mobile:aiDraft.review.type')}
            contentContainerClassName="gap-2 p-4"
          >
            {types.error ? (
              <Text variant="body" className="text-start" style={{ color: tokens['danger-text'] }}>
                {text(toFormErrors(types.error, 'other').form ?? { key: 'errors:unknown_error' })}
              </Text>
            ) : null}
            {!types.data && !types.error ? (
              <ActivityIndicator color={tokens['callout-info-fg']} />
            ) : null}
            {(types.data ?? []).map((type) => {
              const selected = type.id === selectedId;
              const label = t('mobile:aiDraft.review.typeValue', {
                name: type.name,
                category: type.category,
              });
              return (
                <Pressable
                  key={type.id}
                  accessibilityRole="radio"
                  accessibilityLabel={label}
                  accessibilityState={{ selected, checked: selected }}
                  onPress={() =>
                    onSelect({ id: type.id, name: type.name, category: type.category })
                  }
                  className={`min-h-12 flex-row items-center gap-2 rounded-input-m border px-4 ${
                    selected ? 'border-primary bg-surface-tint' : 'border-border bg-card'
                  }`}
                >
                  <Text variant="body-lg" className="flex-1 text-start">
                    {label}
                  </Text>
                  {selected ? <Check size={18} color={tokens.primary} strokeWidth={2.5} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

export function TypeSelect({
  value,
  onChange,
  error,
  disabled,
  controlRef,
}: {
  value: ReviewType | null;
  onChange: (type: ReviewType) => void;
  error: string | undefined;
  disabled: boolean;
  /** The picker button, which gets the accessibility focus when Confirm needs a type. */
  controlRef: Ref<View>;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const [open, setOpen] = useState(false);
  const shown = value
    ? t('mobile:aiDraft.review.typeValue', { name: value.name, category: value.category })
    : t('mobile:aiDraft.review.notDetermined');
  const border = error ? 'border-2 border-destructive' : 'border border-input';
  return (
    <View className="gap-1.5">
      <FieldLabel>{t('mobile:aiDraft.review.type')}</FieldLabel>
      <Pressable
        ref={controlRef}
        testID="review-type-select"
        accessibilityRole="button"
        accessibilityLabel={`${t('mobile:aiDraft.review.type')}: ${shown}`}
        accessibilityState={{ disabled }}
        {...(error ? { accessibilityHint: error } : {})}
        disabled={disabled}
        onPress={() => setOpen(true)}
        className={`min-h-14 flex-row items-center gap-2 rounded-input-m bg-card px-4 ${border}`}
      >
        <Text
          testID="review-type-select-value"
          variant="body-lg"
          className="flex-1 text-start"
          style={value ? undefined : { color: tokens['text-secondary'] }}
        >
          {shown}
        </Text>
        <ChevronDown size={20} color={tokens['text-secondary']} strokeWidth={2} />
      </Pressable>
      <FieldError message={error} testID="review-type-error" />
      {/* Mounted only while open: the type list is requested when the citizen asks for it. */}
      {open ? (
        <TypeSheet
          visible
          selectedId={value?.id}
          onClose={() => setOpen(false)}
          onSelect={(type) => {
            onChange(type);
            setOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}

/** From this text size four labels no longer fit beside each other: the chips go two by two. */
const LARGE_FONT_SCALE = 1.3;

export function SeverityChips({
  value,
  onChange,
  error,
  disabled,
  controlRef,
}: {
  value: SeverityLevel | null;
  onChange: (level: SeverityLevel) => void;
  error: string | undefined;
  disabled: boolean;
  /** The selected chip, or the first one: it gets the accessibility focus. */
  controlRef: Ref<View>;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const chipWidth = useWindowDimensions().fontScale >= LARGE_FONT_SCALE ? 'w-[48%]' : 'flex-1';
  return (
    <View className="gap-1.5">
      <FieldLabel>{t('mobile:aiDraft.review.severity')}</FieldLabel>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t('mobile:aiDraft.review.severity')}
        className="flex-row flex-wrap gap-2"
      >
        {SEVERITY_LEVELS.map((level) => {
          const selected = level === value;
          const filled =
            level === 'critical'
              ? 'border-destructive bg-destructive'
              : 'border-primary bg-primary';
          const color = selected
            ? tokens[level === 'critical' ? 'destructive-foreground' : 'primary-foreground']
            : tokens.foreground;
          return (
            <Pressable
              key={level}
              {...(level === (value ?? SEVERITY_LEVELS[0]) ? { ref: controlRef } : {})}
              testID={`review-severity-${level}`}
              accessibilityRole="radio"
              accessibilityLabel={t(`mobile:reports.severity.${level}`)}
              accessibilityState={{ selected, checked: selected, disabled }}
              disabled={disabled}
              onPress={() => onChange(level)}
              className={`min-h-12 ${chipWidth} flex-row items-center justify-center gap-1 rounded-input-m border px-1 ${
                selected ? filled : 'border-input bg-card'
              }`}
            >
              {selected ? <Check size={14} color={color} strokeWidth={2.5} /> : null}
              <Text variant="label" weight={700} numberOfLines={1} style={{ color }}>
                {t(`mobile:reports.severity.${level}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {value === null ? (
        <Text
          testID="review-severity-unknown"
          variant="caption"
          className="text-start"
          style={{ color: tokens['text-secondary'] }}
        >
          {t('mobile:aiDraft.review.notDetermined')}
        </Text>
      ) : null}
      <FieldError message={error} />
    </View>
  );
}

export function DeviceLocationLine({
  location,
  onAttach,
  onRemove,
  disabled,
}: {
  location: DeviceLocation;
  onAttach: () => void;
  onRemove: () => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const hasPoint = location.kind === 'found';
  const actionLabel = hasPoint
    ? t('mobile:reports.form.removeLocation')
    : t('mobile:aiDraft.review.attachLocation');
  let line: string;
  if (location.kind === 'found') {
    const coords = isolateLtr(
      `${location.point.latitude.toFixed(4)}, ${location.point.longitude.toFixed(4)}`,
    );
    line = t('mobile:aiDraft.review.deviceLocation', { coords });
  } else if (location.kind === 'off') {
    line = t('mobile:aiDraft.review.deviceLocationOff');
  } else {
    line = t('mobile:aiDraft.review.deviceLocating');
  }
  return (
    <View className="gap-1">
      <View className="flex-row items-start gap-2">
        <MapPin
          size={18}
          color={tokens['text-secondary']}
          strokeWidth={2}
          style={{ marginTop: 2 }}
        />
        <Text
          variant="caption"
          className="flex-1 text-start"
          style={{ color: tokens['text-secondary'] }}
        >
          {line}
        </Text>
      </View>
      {location.kind === 'off' || hasPoint ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={hasPoint ? onRemove : onAttach}
          hitSlop={8}
          className="min-h-11 justify-center self-start ps-7"
        >
          <Text variant="label" weight={600} style={{ color: tokens.primary }}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function HideIdentityField({
  value,
  onChange,
  error,
  controlRef,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
  error: string | undefined;
  /** The error line: the switch itself comes from the shared row, which has no ref. */
  controlRef: Ref<View>;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <View className="gap-1.5">
      <View className="flex-row items-center gap-3 rounded-lg border border-border bg-card p-4">
        <EyeOff size={22} color={tokens['text-secondary']} strokeWidth={2} />
        <View className="flex-1">
          <SwitchRow
            label={t('mobile:aiDraft.review.anonymous')}
            description={t('mobile:aiDraft.review.anonymousBody')}
            value={value}
            onValueChange={onChange}
            testID="review-anonymous-switch"
          />
        </View>
      </View>
      {error ? (
        <View ref={controlRef} accessible testID="review-anonymous-error">
          <FieldError message={error} />
        </View>
      ) : null}
    </View>
  );
}

/** "Discard draft": a destructive text button under the confirm button (design 11). */
export function DiscardButton({
  label,
  onPress,
  busy,
  disabled,
}: {
  label: string;
  onPress: () => void;
  busy: boolean;
  disabled: boolean;
}) {
  const tokens = useTokens();
  const inactive = busy || disabled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      className="min-h-12 flex-row items-center justify-center gap-2"
    >
      {busy ? <ActivityIndicator color={tokens['danger-text']} /> : null}
      <Text
        variant="button-mobile"
        weight={700}
        numberOfLines={1}
        style={{ color: tokens[disabled ? 'text-disabled' : 'danger-text'] }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
