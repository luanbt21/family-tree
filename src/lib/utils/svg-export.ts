import { yearOf } from "./dates";
import { fullName, type Person } from "./person";
import type { RenderEdge, RenderNode } from "./tree-layout";

// Names are user input and end up inside markup.
const escape = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const clip = (value: string, max = 26) =>
  value.length > max ? `${value.slice(0, max - 1)}…` : value;

/** The whole laid-out tree as a standalone SVG, for printing or saving. */
export function treeToSvg(
  layout: { renderNodes: RenderNode[]; renderEdges: RenderEdge[] },
  title: string,
) {
  const margin = 60;
  const boxes = layout.renderNodes;
  const minX = Math.min(0, ...boxes.map((n) => n.x)) - margin;
  const minY = Math.min(0, ...boxes.map((n) => n.y)) - margin;
  const width = Math.max(400, ...boxes.map((n) => n.x + n.width)) - minX + margin;
  const height = Math.max(200, ...boxes.map((n) => n.y + n.height)) - minY + margin;

  const edges = layout.renderEdges
    .map(
      (e) =>
        `<path d="${e.path}" fill="none" stroke="${e.type === "SPOUSE" ? "#e11d48" : "#64748b"}" stroke-width="2"${
          e.type === "SPOUSE" ? ' stroke-dasharray="5,5"' : ""
        }/>`,
    )
    .join("");

  const cards = boxes
    .map((box) => {
      const person = box.data as Person;
      const born = yearOf(person.birthDate) ?? "?";
      const years = person.deceased ? `${born} - ${yearOf(person.deathDate) ?? "?"}` : `${born}`;
      const colour = person.gender === "MALE" ? "#3b82f6" : "#f43f5e";
      const centre = box.x + box.width / 2;
      return [
        `<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" rx="12" fill="#fff" stroke="#cbd5e1"/>`,
        `<rect x="${box.x + 16}" y="${box.y}" width="${box.width - 32}" height="4" fill="${colour}"/>`,
        `<text x="${centre}" y="${box.y + 42}" text-anchor="middle" font-size="14" font-weight="700" fill="#0f172a">${escape(clip(fullName(person)))}</text>`,
        `<text x="${centre}" y="${box.y + 66}" text-anchor="middle" font-size="12" fill="#475569">${years}</text>`,
      ].join("");
    })
    .join("");

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY - 40} ${width} ${height + 40}" width="${width}" height="${height + 40}" font-family="system-ui, sans-serif">`,
    `<rect x="${minX}" y="${minY - 40}" width="${width}" height="${height + 40}" fill="#fff"/>`,
    `<text x="${minX + width / 2}" y="${minY}" text-anchor="middle" font-size="24" font-weight="700" fill="#0f172a">${escape(title)}</text>`,
    edges,
    cards,
    "</svg>",
  ].join("");
}

export function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Opens the browser's print dialog for just the tree; "Save as PDF" makes the file. */
export function printSvg(svg: string) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  frame.srcdoc = `<!doctype html><style>@page{size:landscape;margin:8mm}body{margin:0}svg{max-width:100%;max-height:190mm;width:100%;height:auto}</style>${svg}`;
  frame.onload = () => {
    frame.contentWindow!.focus();
    frame.contentWindow!.print();
    // Removing the frame at once would cancel the dialog in some browsers.
    setTimeout(() => frame.remove(), 60_000);
  };
  document.body.appendChild(frame);
}
