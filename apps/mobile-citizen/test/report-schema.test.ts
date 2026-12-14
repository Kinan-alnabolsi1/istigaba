// S6 sync: CreateManualReportRequest.description is trimmed and at most 4000 code points (S6-D2).
import {
  DESCRIPTION_MAX_LENGTH,
  createReportSchema,
} from '../src/features/reports/schemas/report.schema';

const translate = (key: string) => key;
const schema = createReportSchema(translate);

function values(description: string) {
  return { report_type_id: 1, description, location_text: '', location: null, is_anonymous: false };
}

describe('FR-007 manual report description length', () => {
  it('FR-007 accepts exactly 4000 characters', () => {
    expect(DESCRIPTION_MAX_LENGTH).toBe(4000);
    expect(schema.safeParse(values('ب'.repeat(DESCRIPTION_MAX_LENGTH))).success).toBe(true);
  });

  it('FR-007 rejects 4001 characters with the shared too-long message', () => {
    const result = schema.safeParse(values('ب'.repeat(DESCRIPTION_MAX_LENGTH + 1)));
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['description']);
    expect(result.error?.issues[0]?.message).toBe('validation:tooLong');
  });

  it('FR-007 the limit applies to the trimmed text', () => {
    const padded = `  ${'ب'.repeat(DESCRIPTION_MAX_LENGTH)}  `;
    expect(schema.safeParse(values(padded)).success).toBe(true);
  });

  it('FR-007 counts code points, so an emoji is one character', () => {
    expect(schema.safeParse(values('😀'.repeat(DESCRIPTION_MAX_LENGTH))).success).toBe(true);
    expect(schema.safeParse(values('😀'.repeat(DESCRIPTION_MAX_LENGTH + 1))).success).toBe(false);
  });

  it('FR-007 still rejects an empty description', () => {
    const result = schema.safeParse(values('   '));
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('validation:required');
  });
});
