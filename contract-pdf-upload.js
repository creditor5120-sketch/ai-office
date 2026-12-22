import { PDF_LIMITS, validatePdfFile, formatPdfPages, buildContractTask } from "./contract-pdf-upload-core.mjs";

const input = document.getElementById("contractPdfInput");
const status = document.getElementById("contractPdfStatus");
const taskInput = document.getElementById("taskInput");
const sendButton = document.getElementById("sendTask");
let attachedDocument = null;
let pdfjsPromise = null;

function setStatus(message, isError = false) {
  if (!status) return;
  status.textContent = message;
  status.style.color = isError ? "#a12622" : "#6e5a43";
}

async function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs");
  }
  const pdfjs = await pdfjsPromise;
  pdfjs.GlobalWorkerOptions.workerSrc =
    "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
  return pdfjs;
}

function pageTextFromItems(items) {
  const rows = new Map();
  for (const item of items || []) {
    const value = String(item?.str || "").trim();
    if (!value) continue;
    const x = Number(item.transform?.[4] || 0);
    const y = Number(item.transform?.[5] || 0);
    const rowKey = Math.round(y / 2) * 2;
    if (!rows.has(rowKey)) rows.set(rowKey, []);
    rows.get(rowKey).push({ x, value });
  }
  return [...rows.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([, row]) => row.sort((a, b) => a.x - b.x).map(item => item.value).join(" "))
    .filter(Boolean)
    .join("\\n");
}

async function extractPdf(file) {
  validatePdfFile(file);
  const pdfjs = await loadPdfJs();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data: bytes }).promise;
  if (pdf.numPages > PDF_LIMITS.maxPages) {
    throw new Error("PDF는 " + PDF_LIMITS.maxPages + "페이지 이하만 첨부할 수 있습니다.");
  }
  const pages = [];
  let totalChars = 0;
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const text = pageTextFromItems(content.items);
    totalChars += text.length;
    if (totalChars > PDF_LIMITS.maxTextChars) {
      throw new Error("추출된 본문이 " + PDF_LIMITS.maxTextChars.toLocaleString("ko-KR") + "자를 초과합니다. 계약서를 나누어 첨부해 주세요.");
    }
    pages.push(text);
  }
  return { pageCount: pdf.numPages, text: formatPdfPages(pages) };
}

if (input && status && taskInput) {
  input.addEventListener("change", async () => {
    const file = input.files?.[0];
    attachedDocument = null;
    if (!file) {
      setStatus("첨부된 PDF가 없습니다.");
      return;
    }
    input.disabled = true;
    if (sendButton) sendButton.disabled = true;
    setStatus("PDF 본문을 추출하고 있습니다. 파일은 브라우저에서 처리됩니다.");
    try {
      const extracted = await extractPdf(file);
      attachedDocument = {
        fileName: file.name,
        pageCount: extracted.pageCount,
        text: extracted.text
      };
      setStatus("첨부 준비 완료: " + file.name + " · " + extracted.pageCount +
        "페이지 · 본문 " + extracted.text.length.toLocaleString("ko-KR") + "자");
    } catch (error) {
      input.value = "";
      setStatus(error?.message || String(error), true);
    } finally {
      input.disabled = false;
      if (sendButton) sendButton.disabled = false;
    }
  });

  function includeAttachmentBeforeSubmit() {
    if (!attachedDocument) return;
    taskInput.value = buildContractTask(
      taskInput.value,
      attachedDocument.fileName,
      attachedDocument.pageCount,
      attachedDocument.text
    );
    setTimeout(() => {
      if (taskInput.value === "") {
        attachedDocument = null;
        input.value = "";
        setStatus("계약서가 업무 지시에 포함되어 전송되었습니다.");
      }
    }, 0);
  }

  if (sendButton) sendButton.addEventListener("click", includeAttachmentBeforeSubmit, true);
  taskInput.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) includeAttachmentBeforeSubmit();
  }, true);
}
