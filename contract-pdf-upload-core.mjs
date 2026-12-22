export const PDF_LIMITS = Object.freeze({
  maxBytes: 15 * 1024 * 1024,
  maxPages: 100,
  maxTextChars: 48000
});

export function validatePdfFile(file) {
  if (!file || typeof file !== "object") throw new Error("PDF 파일을 선택해 주세요.");
  const name = String(file.name || "");
  const type = String(file.type || "").toLowerCase();
  if (!/\\.pdf$/i.test(name) && type !== "application/pdf") {
    throw new Error("PDF 파일만 첨부할 수 있습니다.");
  }
  if (Number(file.size) > PDF_LIMITS.maxBytes) {
    throw new Error("PDF 파일은 15MB 이하만 첨부할 수 있습니다.");
  }
  return true;
}

export function formatPdfPages(pages, maxChars = PDF_LIMITS.maxTextChars) {
  if (!Array.isArray(pages) || pages.length === 0) throw new Error("PDF 페이지를 읽지 못했습니다.");
  const chunks = pages.map((page, index) => {
    const text = String(page || "").replace(/[\\t ]+/g, " ").replace(/\\n{3,}/g, "\\n\\n").trim();
    return text ? "[페이지 " + (index + 1) + "]\\n" + text : "";
  }).filter(Boolean);
  const result = chunks.join("\\n\\n");
  if (!result.trim()) throw new Error("PDF에서 텍스트를 추출하지 못했습니다. 스캔본은 OCR 처리가 필요합니다.");
  if (result.length > maxChars) {
    throw new Error("추출된 본문이 " + maxChars.toLocaleString("ko-KR") + "자를 초과합니다. 계약서를 나누어 첨부해 주세요.");
  }
  return result;
}

export function buildContractTask(instruction, fileName, pageCount, extractedText) {
  const base = String(instruction || "").trim() ||
    "첨부한 계약서 전체를 검토하고, 실질적인 법률·상업상 위험과 필요한 수정 조항만 정리한 실무 검토 의견을 작성해 주세요.";
  const marker = "[계약서 PDF 원문: " + String(fileName || "첨부파일") + "]";
  if (base.includes(marker)) return base;
  return base + "\\n\\n" + marker + "\\n총 " + Number(pageCount || 0) +
    "페이지에서 추출한 본문입니다. 아래 원문 전체를 검토 대상으로 삼으세요.\\n\\n" +
    String(extractedText || "");
}
