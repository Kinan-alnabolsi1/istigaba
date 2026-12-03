// Field unit types (S2 Q13): the four values of the DBML note on field_units.unit_type, stored as Arabic
// text. Clients offer these in selects; the API accepts any contract-valid unit_type (string, max 50), so
// a UI must still show and keep a stored value that is not in this list.
// Checked against docs/erd_v1.1.dbml by test/field-units.test.ts.

export const FIELD_UNIT_TYPES = ['شرطة', 'دفاع مدني', 'إسعاف', 'مرور'] as const;

export type FieldUnitType = (typeof FIELD_UNIT_TYPES)[number];
