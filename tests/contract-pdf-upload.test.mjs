import test from "node:test";
import assert from "node:assert/strict";
import {
  PDF_LIMITS,
  validatePdfFile,
  formatPdfPages,
  buildContractTask
} from "../contract-pdf-upload-core.mjs";

test("accepts a PDF within the file-size limit", () => {
  assert.equal(validatePdfFile({ name: "contract.pdf", type: "application/pdf", size: 1024 }), true);
});

test("rejects non-PDF files and oversized PDFs", () => {
  assert.throws(() => validatePdfFile({ name: "contract.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", size: 100 }), /PDF 파일만/);
  assert.throws(() => validatePdfFile({ name: "large.pdf", type: "application/pdf", size: PDF_LIMITS.maxBytes + 1 }), /15MB 이하/);
});

test("preserves page boundaries and rejects image-only scanned PDFs", () => {
  assert.equal(formatPdfPages(["첫 페이지 내용", "둘째 페이지 내용"]), "[페이지 1]\\n첫 페이지 내용\\n\\n[페이지 2]\\n둘째 페이지 내용");
  assert.throws(() => formatPdfPages(["", "   "]), /스캔본은 OCR/);
});

test("rejects extracted text beyond the safe request budget", () => {
  assert.throws(() => formatPdfPages(["123456"], 5), /초과합니다/);
});

test("builds an idempotent contract-review task and supplies a default instruction", () => {
  const first = buildContractTask("", "ABKO-contract.pdf", 2, "[페이지 1]\\n본문");
  assert.match(first, /실질적인 법률·상업상 위험/);
  assert.match(first, /ABKO-contract.pdf/);
  assert.equal(buildContractTask(first, "ABKO-contract.pdf", 2, "본문"), first);
});
