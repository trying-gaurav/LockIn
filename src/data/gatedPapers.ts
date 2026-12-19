export function buildGatedQuestionImageUrl(
  paperId: string,
  rawImg: string
): string {
  const trimmed = String(rawImg || "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("/api/")) {
    return trimmed;
  }
  const clean = trimmed.replace(/^\/+/, "").replace(/^images?\//i, "");
  return `/api/paper-image?id=${encodeURIComponent(paperId)}&file=${encodeURIComponent(clean)}`;
}

export function mapSubjectPayloadToQuestions(
  meta: GatedPaperMeta,
  payload: GatedSubjectPayload,
  paperId = "main/2026/02-apr-s1"
): GatedQuestionPublic[] {
  const canonicalSubject = normalizeGatedSubjectName(payload.subject);
  const mcqRule = parseClientMarkingRule(meta.marking?.mcq, 4, -1);
  const numRule = parseClientMarkingRule(meta.marking?.num, 4, -1);
  const multiRule = parseClientMarkingRule(
    meta.marking?.multi ?? meta.marking?.mcq,
    4,
    -2
  );

  return (Array.isArray(payload.questions) ? payload.questions : []).map((q) => {
    const rule =
      q.type === "num" ? numRule : q.type === "multi" ? multiRule : mcqRule;
    return {
      id: buildGatedQuestionKey(canonicalSubject, q.n),
      n: q.n,
      subject: canonicalSubject,
      section: q.section,
      type: q.type,
      img: buildGatedQuestionImageUrl(paperId, q.img),
      chapter: q.chapter,
      marksCorrect: rule.correct,
      marksWrong: rule.wrong,
    };
  });
}
