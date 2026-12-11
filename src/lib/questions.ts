import "server-only";
import q2021 from "@/data/q2021.json";
import q2022 from "@/data/q2022.json";
import q2023 from "@/data/q2023.json";
import q2025 from "@/data/q2025.json";
import { SUBJECTS } from "./subjects";

/**
 * 문제 데이터: 변환도구의 연도별 JSON을 그대로 읽습니다.
 * 문제를 고치려면 src/data/qYYYY.json을 바꾸고 다시 배포합니다.
 */

type RawYear = {
  year: number;
  allCorrect: string;
  subjects: { name: string; answers: string; items: string[][] }[];
};

export type Question = {
  id: string; // 예: 2025-5-04 (연도-과목번호-문항번호)
  year: number;
  subject: string;
  subjectIdx: number; // 1~8
  no: number;
  text: string;
  box: string;
  options: string[];
  answers: number[]; // 인정 정답 (전원 정답이면 1~4 모두)
  allCorrect: boolean;
  multi: boolean;
  figure: string; // "", "선택(...)", "필요(...)"
  needsFigure: boolean;
};

const CIRCLED: Record<string, number> = { "①": 1, "②": 2, "③": 3, "④": 4 };
const MULTI_RE = /\s*\(복수 정답:\s*([^)]*)\)\s*$/;

function build(): Question[] {
  const out: Question[] = [];
  for (const raw of [q2021, q2022, q2023, q2025] as RawYear[]) {
    for (const s of raw.subjects) {
      const subjectIdx = (SUBJECTS as readonly string[]).indexOf(s.name) + 1;
      if (subjectIdx === 0) continue;
      s.items.forEach((it, i) => {
        const no = i + 1;
        let text = it[0];
        const a = s.answers[i];
        let answers: number[] = [];
        let multi = false;
        const allCorrect = a === "0";
        if (allCorrect) answers = [1, 2, 3, 4];
        else answers = [Number(a)];
        const m = text.match(MULTI_RE);
        if (m) {
          const extra = [...m[1]].map((c) => CIRCLED[c]).filter(Boolean);
          if (extra.length) {
            answers = [...new Set([...answers, ...extra])].sort();
            multi = true;
          }
          text = text.replace(MULTI_RE, "");
        }
        const figure = it[6] ?? "";
        out.push({
          id: `${raw.year}-${subjectIdx}-${String(no).padStart(2, "0")}`,
          year: raw.year,
          subject: s.name,
          subjectIdx,
          no,
          text,
          box: it[1] ?? "",
          options: [it[2], it[3], it[4], it[5]],
          answers,
          allCorrect,
          multi,
          figure,
          needsFigure: figure.startsWith("필요"),
        });
      });
    }
  }
  return out;
}

export const QUESTIONS: Question[] = build();
export const BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]));

/** 원본 그림이 꼭 필요한 문제는 그림을 넣기 전까지 출제하지 않습니다. */
export const PLAYABLE = QUESTIONS.filter((q) => !q.needsFigure);

export function subjectOf(qid: string): string | undefined {
  return BY_ID.get(qid)?.subject;
}

/** 풀기 전 학생에게 보내는 정보 (정답 제외) */
export function publicQuestion(q: Question) {
  return {
    id: q.id,
    year: q.year,
    subject: q.subject,
    no: q.no,
    text: q.text,
    box: q.box,
    options: q.options,
  };
}
export type PublicQuestion = ReturnType<typeof publicQuestion>;
