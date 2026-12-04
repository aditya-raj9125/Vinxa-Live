import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import { formatTimestamp } from '@vinxa/shared';

export interface ExportMeetingModel {
  title: string;
  startedAt: string;
  overview: string;
  keyPoints: string[];
  decisions: Array<{ text: string; rationale: string | null }>;
  actionItems: Array<{
    task: string;
    ownerName: string | null;
    dueText: string | null;
    done: boolean;
  }>;
  transcript: Array<{ startMs: number; speaker: string; text: string }>;
}

export function slugifyTitle(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug.length > 0 ? slug : 'meeting-notes';
}

export function formatMeetingMarkdown(model: ExportMeetingModel): string {
  const lines: string[] = [];
  lines.push(`# ${model.title}`);
  lines.push(`Date: ${model.startedAt.slice(0, 10)}`);
  lines.push('');

  lines.push('## Overview');
  lines.push(model.overview || 'No overview.');
  lines.push('');

  if (model.keyPoints.length > 0) {
    lines.push('## Key points');
    for (const kp of model.keyPoints) lines.push(`- ${kp}`);
    lines.push('');
  }

  lines.push('## Decisions');
  if (model.decisions.length === 0) {
    lines.push('No decisions recorded.');
  } else {
    for (const d of model.decisions) {
      lines.push(`- ${d.text}${d.rationale ? ` — ${d.rationale}` : ''}`);
    }
  }
  lines.push('');

  lines.push('## Action items');
  if (model.actionItems.length === 0) {
    lines.push('No action items recorded.');
  } else {
    for (const a of model.actionItems) {
      const box = a.done ? '[x]' : '[ ]';
      const meta = [a.ownerName ? `Owner: ${a.ownerName}` : null, a.dueText ? `Due: ${a.dueText}` : null]
        .filter(Boolean)
        .join(', ');
      lines.push(`- ${box} ${a.task}${meta ? ` (${meta})` : ''}`);
    }
  }
  lines.push('');

  lines.push('## Transcript');
  for (const seg of model.transcript) {
    lines.push(`[${formatTimestamp(seg.startMs)}] ${seg.speaker}: ${seg.text}`);
  }
  lines.push('');

  return lines.join('\n');
}

function sanitizePdfText(input: string): string {
  // StandardFonts use WinAnsi; replace unsupported Unicode symbols cleanly.
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u00B7/g, '|')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
}

function wrapLines(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const safe = sanitizePdfText(text);
  const paragraphs = safe.split(/\r?\n/);
  const result: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      result.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
      } else {
        if (current) result.push(current);
        current = word;
      }
    }
    if (current) result.push(current);
  }
  return result;
}

export async function renderMeetingPdf(model: ExportMeetingModel): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };

  const drawTextBlock = (
    text: string,
    opts: { font?: PDFFont; size?: number; color?: [number, number, number]; gapAfter?: number } = {},
  ) => {
    const font = opts.font ?? fontRegular;
    const size = opts.size ?? 10;
    const lineHeight = size * 1.4;
    const color = opts.color ?? [0.05, 0.05, 0.06];
    const lines = wrapLines(text, font, size, maxWidth);

    for (const line of lines) {
      ensureSpace(lineHeight);
      if (line.length > 0) {
        page.drawText(line, {
          x: margin,
          y: y - size,
          size,
          font,
          color: rgb(color[0], color[1], color[2]),
        });
      }
      y -= lineHeight;
    }
    if (opts.gapAfter) y -= opts.gapAfter;
  };

  drawTextBlock(model.title, { font: fontBold, size: 18, gapAfter: 4 });
  drawTextBlock(`Date: ${model.startedAt.slice(0, 10)}`, {
    size: 10,
    color: [0.4, 0.4, 0.44],
    gapAfter: 12,
  });

  drawTextBlock('Overview', { font: fontBold, size: 13, gapAfter: 4 });
  drawTextBlock(model.overview || 'No overview.', { size: 10, gapAfter: 10 });

  if (model.keyPoints.length > 0) {
    drawTextBlock('Key points', { font: fontBold, size: 13, gapAfter: 4 });
    for (const kp of model.keyPoints) {
      drawTextBlock(`- ${kp}`, { size: 10, gapAfter: 2 });
    }
    y -= 8;
  }

  drawTextBlock('Decisions', { font: fontBold, size: 13, gapAfter: 4 });
  if (model.decisions.length === 0) {
    drawTextBlock('No decisions recorded.', { size: 10, gapAfter: 10 });
  } else {
    for (const d of model.decisions) {
      drawTextBlock(`- ${d.text}${d.rationale ? ` -- ${d.rationale}` : ''}`, {
        size: 10,
        gapAfter: 2,
      });
    }
    y -= 8;
  }

  drawTextBlock('Action items', { font: fontBold, size: 13, gapAfter: 4 });
  if (model.actionItems.length === 0) {
    drawTextBlock('No action items recorded.', { size: 10, gapAfter: 10 });
  } else {
    for (const a of model.actionItems) {
      const mark = a.done ? '[x]' : '[ ]';
      const meta = [a.ownerName, a.dueText].filter(Boolean).join(' | ');
      drawTextBlock(`${mark} ${a.task}${meta ? ` (${meta})` : ''}`, {
        size: 10,
        gapAfter: 2,
      });
    }
    y -= 8;
  }

  drawTextBlock('Transcript', { font: fontBold, size: 13, gapAfter: 4 });
  if (model.transcript.length === 0) {
    drawTextBlock('No transcript segments.', { size: 9 });
  } else {
    for (const seg of model.transcript) {
      drawTextBlock(`[${formatTimestamp(seg.startMs)}] ${seg.speaker}: ${seg.text}`, {
        size: 9,
        color: [0.25, 0.25, 0.28],
        gapAfter: 2,
      });
    }
  }

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}
