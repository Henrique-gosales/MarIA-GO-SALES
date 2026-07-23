// Gera PDF a partir de markdown com identidade Go Sales / MarIA.
import jsPDF from "jspdf";

type PDFOpts = {
  title: string;
  subtitle?: string;
  contentMarkdown: string;
  author?: string;
};

// ---- Cores (identidade)
const C = {
  black: [0, 0, 0] as [number, number, number],
  blue: [30, 110, 200] as [number, number, number],   // Go Sales blue
  gold: [212, 175, 55] as [number, number, number],
  gray: [90, 90, 90] as [number, number, number],
  light: [235, 235, 235] as [number, number, number],
};

const PAGE = { w: 210, h: 297, mx: 18, my: 20 };

// Parser markdown -> "linhas" leves (só o essencial para PDF).
type Block =
  | { kind: "h1" | "h2" | "h3"; text: string }
  | { kind: "p"; text: string }
  | { kind: "li"; text: string }
  | { kind: "ol"; text: string; n: number }
  | { kind: "hr" }
  | { kind: "space" };

const parseMarkdown = (md: string): Block[] => {
  const lines = md.replace(/\r/g, "").split("\n");
  const blocks: Block[] = [];
  let olCounter = 0;
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) { blocks.push({ kind: "space" }); olCounter = 0; continue; }
    if (/^---+$/.test(line)) { blocks.push({ kind: "hr" }); olCounter = 0; continue; }
    if (line.startsWith("### ")) { blocks.push({ kind: "h3", text: line.slice(4) }); olCounter = 0; continue; }
    if (line.startsWith("## "))  { blocks.push({ kind: "h2", text: line.slice(3) }); olCounter = 0; continue; }
    if (line.startsWith("# "))   { blocks.push({ kind: "h1", text: line.slice(2) }); olCounter = 0; continue; }
    if (/^\s*[-*•]\s+/.test(line)) { blocks.push({ kind: "li", text: line.replace(/^\s*[-*•]\s+/, "") }); olCounter = 0; continue; }
    const om = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
    if (om) { olCounter += 1; blocks.push({ kind: "ol", n: olCounter, text: om[2] }); continue; }
    blocks.push({ kind: "p", text: line });
  }
  return blocks;
};

// Remove markdown inline (negritos/itálicos/código) para PDF
const clean = (s: string) => s
  .replace(/\*\*(.+?)\*\*/g, "$1")
  .replace(/\*(.+?)\*/g, "$1")
  .replace(/`([^`]+)`/g, "$1")
  .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

export const generatePDF = async ({ title, subtitle, contentMarkdown, author }: PDFOpts) => {
  const doc = new jsPDF({ unit: "mm", format: "a4" });

  // ---- CAPA
  doc.setFillColor(...C.black);
  doc.rect(0, 0, PAGE.w, PAGE.h, "F");

  // Faixa azul topo
  doc.setFillColor(...C.blue);
  doc.rect(0, 0, PAGE.w, 4, "F");
  doc.setFillColor(...C.gold);
  doc.rect(0, 4, PAGE.w, 1, "F");

  doc.setTextColor(...C.gold);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("MarIA · GO SALES", PAGE.mx, 30);

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(28);
  const titleLines = doc.splitTextToSize(title, PAGE.w - PAGE.mx * 2);
  doc.text(titleLines, PAGE.mx, 110);

  if (subtitle) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(12);
    doc.setTextColor(200, 200, 200);
    const subLines = doc.splitTextToSize(subtitle, PAGE.w - PAGE.mx * 2);
    doc.text(subLines, PAGE.mx, 130);
  }

  // Rodapé capa
  doc.setDrawColor(...C.blue);
  doc.setLineWidth(0.4);
  doc.line(PAGE.mx, PAGE.h - 30, PAGE.w - PAGE.mx, PAGE.h - 30);
  doc.setTextColor(180, 180, 180);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const now = new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
  doc.text(`Gerado em ${now}`, PAGE.mx, PAGE.h - 22);
  if (author) doc.text(`Preparado para ${author}`, PAGE.mx, PAGE.h - 16);
  doc.setTextColor(...C.gold);
  doc.text("Inteligência que transforma. Dados que geram resultados.", PAGE.mx, PAGE.h - 10);

  // ---- CONTEÚDO
  doc.addPage();
  let y = PAGE.my;
  const cw = PAGE.w - PAGE.mx * 2;
  const blocks = parseMarkdown(contentMarkdown);

  const addHeaderFooter = (pageNum: number) => {
    doc.setDrawColor(...C.light);
    doc.setLineWidth(0.2);
    doc.line(PAGE.mx, PAGE.my - 6, PAGE.w - PAGE.mx, PAGE.my - 6);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...C.blue);
    doc.text("MarIA · GO SALES", PAGE.mx, PAGE.my - 8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...C.gray);
    doc.text(title, PAGE.w - PAGE.mx, PAGE.my - 8, { align: "right" });

    // Rodapé
    doc.line(PAGE.mx, PAGE.h - PAGE.my + 6, PAGE.w - PAGE.mx, PAGE.h - PAGE.my + 6);
    doc.setFontSize(8);
    doc.setTextColor(...C.gray);
    doc.text("Confidencial · Go Sales", PAGE.mx, PAGE.h - PAGE.my + 12);
    doc.text(`Página ${pageNum}`, PAGE.w - PAGE.mx, PAGE.h - PAGE.my + 12, { align: "right" });
  };

  let pageNum = 2;
  addHeaderFooter(1);

  const ensureSpace = (needed: number) => {
    if (y + needed > PAGE.h - PAGE.my) {
      doc.addPage();
      y = PAGE.my;
      addHeaderFooter(pageNum);
      pageNum += 1;
    }
  };

  for (const b of blocks) {
    if (b.kind === "space") { y += 3; continue; }
    if (b.kind === "hr") {
      ensureSpace(6);
      doc.setDrawColor(...C.light);
      doc.setLineWidth(0.3);
      doc.line(PAGE.mx, y, PAGE.w - PAGE.mx, y);
      y += 5;
      continue;
    }
    if (b.kind === "h1") {
      ensureSpace(14);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(18);
      doc.setTextColor(...C.black);
      const lines = doc.splitTextToSize(clean(b.text), cw);
      doc.text(lines, PAGE.mx, y);
      y += lines.length * 8 + 3;
      doc.setDrawColor(...C.blue);
      doc.setLineWidth(0.6);
      doc.line(PAGE.mx, y, PAGE.mx + 20, y);
      y += 5;
      continue;
    }
    if (b.kind === "h2") {
      ensureSpace(12);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(...C.blue);
      const lines = doc.splitTextToSize(clean(b.text), cw);
      doc.text(lines, PAGE.mx, y);
      y += lines.length * 6.5 + 3;
      continue;
    }
    if (b.kind === "h3") {
      ensureSpace(10);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(...C.black);
      const lines = doc.splitTextToSize(clean(b.text).toUpperCase(), cw);
      doc.text(lines, PAGE.mx, y);
      y += lines.length * 5.5 + 2;
      continue;
    }
    if (b.kind === "li") {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10.5);
      doc.setTextColor(...C.black);
      const lines = doc.splitTextToSize(clean(b.text), cw - 6);
      ensureSpace(lines.length * 5 + 1);
      doc.setFillColor(...C.blue);
      doc.circle(PAGE.mx + 1.5, y - 1.4, 0.9, "F");
      doc.text(lines, PAGE.mx + 5, y);
      y += lines.length * 5 + 1;
      continue;
    }
    if (b.kind === "ol") {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10.5);
      doc.setTextColor(...C.black);
      const prefix = `${b.n}. `;
      const lines = doc.splitTextToSize(clean(b.text), cw - 8);
      ensureSpace(lines.length * 5 + 1);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...C.blue);
      doc.text(prefix, PAGE.mx, y);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...C.black);
      doc.text(lines, PAGE.mx + 8, y);
      y += lines.length * 5 + 1;
      continue;
    }
    // parágrafo
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10.5);
    doc.setTextColor(...C.black);
    const lines = doc.splitTextToSize(clean(b.text), cw);
    ensureSpace(lines.length * 5 + 2);
    doc.text(lines, PAGE.mx, y);
    y += lines.length * 5 + 2;
  }

  const filename = `${title.toLowerCase().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "")}.pdf`;
  doc.save(filename);
};
