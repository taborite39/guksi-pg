import type { NextRequest } from "next/server";
import ExcelJS from "exceljs";
import { requireProf } from "@/lib/auth";
import { listStudents } from "@/lib/prof";

/** 학생 진행 현황 엑셀 내려받기 */
export async function GET(req: NextRequest) {
  const ok = requireProf(req);
  if (ok !== true) return ok;
  const students = await listStudents();

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("학생 진행 현황");
  ws.columns = [
    { header: "학번", key: "no", width: 14 },
    { header: "이름", key: "name", width: 12 },
    { header: "자격", key: "cert", width: 22 },
    { header: "푼 문제", key: "solved", width: 10 },
    { header: "정답률(%)", key: "rate", width: 11 },
    { header: "최근 7일", key: "week", width: 10 },
    { header: "남은 오답", key: "wrong", width: 10 },
    { header: "마지막 접속", key: "last", width: 22 },
    { header: "주의", key: "alerts", width: 50 },
  ];
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF22325A" } };
  for (const s of students) {
    const row = ws.addRow({
      no: s.studentNo,
      name: s.name,
      cert: s.cert ?? "",
      solved: s.solved,
      rate: s.rate,
      week: s.week,
      wrong: s.wrongOpen,
      last: s.lastSeen ? new Date(s.lastSeen).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "",
      alerts: s.alerts.join(" / "),
    });
    if (s.alerts.length) row.getCell("alerts").font = { color: { argb: "FFC0392B" }, bold: true };
  }
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent("학생진행현황.xlsx")}`,
    },
  });
}
