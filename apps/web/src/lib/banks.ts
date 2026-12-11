export const SID_TO_SLUG: Record<string, string> = {
  "6": "gi-liver",
  "3": "breast",
  "7": "dermatopathology",
  "11": "hematopathology",
};

export const SLUG_TO_SID: Record<string, number> = {
  "gi-liver": 6,
  breast: 3,
  dermatopathology: 7,
  hematopathology: 11,
};

export const BANK_LABELS: Record<string, string> = {
  "gi-liver": "GI / liver",
  breast: "Breast",
  dermatopathology: "Dermatopathology",
  hematopathology: "Hematopathology",
};

export const SUBSPECIALTIES = [
  { sid: 1, name: "Autopsy & forensics", slug: "autopsy-forensics", fields: [] as string[] },
  { sid: 2, name: "Bone, joints & soft tissue", slug: "bone-soft-tissue", fields: ["soft-tissue-bone"] },
  { sid: 3, name: "Breast", slug: "breast", fields: ["breast"] },
  { sid: 4, name: "Clinical pathology", slug: "clinical-pathology", fields: ["hematopathology"] },
  { sid: 5, name: "Cytopathology", slug: "cytopathology", fields: ["cytopathology"] },
  { sid: 6, name: "GI / liver", slug: "gi-liver", fields: ["gastrointestinal", "liver-pancreas"] },
  { sid: 7, name: "Dermatopathology", slug: "dermatopathology", fields: ["dermatopathology"] },
  { sid: 8, name: "GU / adrenal", slug: "gu-adrenal", fields: ["genitourinary"] },
  { sid: 9, name: "Gyn", slug: "gyn", fields: ["gynecologic"] },
  { sid: 10, name: "Head & neck", slug: "head-neck", fields: ["head-neck"] },
  { sid: 11, name: "Hematopathology", slug: "hematopathology", fields: ["hematopathology"] },
  { sid: 12, name: "Informatics / digital pathology", slug: "informatics", fields: [] as string[] },
  { sid: 13, name: "Medical renal", slug: "medical-renal", fields: ["genitourinary"] },
  { sid: 14, name: "Neuropathology", slug: "neuropathology", fields: ["neuropathology"] },
  { sid: 15, name: "Stains (IHC & special) / molecular", slug: "stains-molecular", fields: [] as string[] },
  { sid: 16, name: "Thoracic", slug: "thoracic", fields: ["pulmonary"] },
];

export function slugForSid(sid: string | number | null | undefined): string | null {
  if (sid === null || sid === undefined || sid === "") return null;
  return SID_TO_SLUG[String(sid)] || null;
}

export function sidForField(field: string): number | null {
  const match = SUBSPECIALTIES.find((sub) => sub.fields.includes(field) && SID_TO_SLUG[String(sub.sid)]);
  return match ? match.sid : null;
}
