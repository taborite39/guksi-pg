// 학생 화면과 서버가 함께 쓰는 시험 기본 정보

export const SUBJECTS = [
  "스포츠사회학",
  "스포츠교육학",
  "스포츠심리학",
  "한국체육사",
  "운동생리학",
  "운동역학",
  "스포츠윤리",
  "노인체육론",
] as const;

export type SubjectName = (typeof SUBJECTS)[number];

/** 선택과목 7개 (노인체육론 제외) */
export const COMMON_SUBJECTS = SUBJECTS.slice(0, 7) as readonly SubjectName[];

export type CertKey = "life2" | "senior";

export const CERTS: Record<
  CertKey,
  { label: string; required: SubjectName[]; pick: number; total: number }
> = {
  life2: { label: "생활스포츠지도사 2급", required: [], pick: 5, total: 5 },
  senior: { label: "노인스포츠지도사", required: ["노인체육론"], pick: 4, total: 5 },
};

/** 합격선: 과목별 40% 이상, 전체 평균 60% 이상 */
export const PASS_SUBJECT = 40;
export const PASS_TOTAL = 60;

export function validateSubjects(cert: string, subjects: unknown): string | null {
  if (cert !== "life2" && cert !== "senior") return "자격 종류를 골라 주세요.";
  if (!Array.isArray(subjects)) return "과목을 골라 주세요.";
  const c = CERTS[cert];
  const set = new Set(subjects as string[]);
  for (const r of c.required) if (!set.has(r)) return `${r}은(는) 필수 과목입니다.`;
  const picked = [...set].filter((s) => (COMMON_SUBJECTS as readonly string[]).includes(s));
  if ([...set].some((s) => !(SUBJECTS as readonly string[]).includes(s))) return "알 수 없는 과목이 있습니다.";
  if (cert === "life2" && set.has("노인체육론")) return "생활스포츠지도사 2급은 노인체육론을 고르지 않습니다.";
  if (picked.length !== c.pick) return `선택과목을 ${c.pick}개 골라 주세요. (지금 ${picked.length}개)`;
  return null;
}
