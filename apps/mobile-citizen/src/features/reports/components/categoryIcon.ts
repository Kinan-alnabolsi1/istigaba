// Icon per FR-008 category. Categories are stored Arabic data (S2 Q12); any other category, e.g. one
// an admin adds later, gets the generic icon.
import { Car, FileText, Flame, HeartPulse, Shield, type LucideIcon } from '@istigaba/ui';

/** The FR-008 security category; the home "Security report" card opens step 1 on it. */
export const SECURITY_CATEGORY = 'البلاغات الأمنية';

const ICONS: Record<string, LucideIcon> = {
  'الطوارئ المدنية': Flame,
  'الحوادث المرورية': Car,
  [SECURITY_CATEGORY]: Shield,
  'المخاطر الصحية': HeartPulse,
};

export function categoryIcon(category: string): LucideIcon {
  return ICONS[category] ?? FileText;
}
