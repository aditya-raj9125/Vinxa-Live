import PDFDocument from 'pdfkit';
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

export function renderMeetingPdf(model: ExportMeetingModel): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(20).text(model.title);
    doc.moveDown(0.3);
    doc.fontSize(10).fillColor('#555555').text(`Date: ${model.startedAt.slice(0, 10)}`);
    doc.moveDown(1);

    doc.fillColor('#000000').fontSize(13).text('Overview');
    doc.fontSize(10).text(model.overview || 'No overview.');
    doc.moveDown(0.8);

    if (model.keyPoints.length > 0) {
      doc.fontSize(13).text('Key points');
      for (const kp of model.keyPoints) doc.fontSize(10).text(`• ${kp}`);
      doc.moveDown(0.8);
    }

    doc.fontSize(13).text('Decisions');
    if (model.decisions.length === 0) {
      doc.fontSize(10).text('No decisions recorded.');
    } else {
      for (const d of model.decisions) {
        doc.fontSize(10).text(`• ${d.text}${d.rationale ? ` — ${d.rationale}` : ''}`);
      }
    }
    doc.moveDown(0.8);

    doc.fontSize(13).text('Action items');
    if (model.actionItems.length === 0) {
      doc.fontSize(10).text('No action items recorded.');
    } else {
      for (const a of model.actionItems) {
        const mark = a.done ? '[x]' : '[ ]';
        const meta = [a.ownerName, a.dueText].filter(Boolean).join(' · ');
        doc.fontSize(10).text(`${mark} ${a.task}${meta ? ` (${meta})` : ''}`);
      }
    }
    doc.moveDown(0.8);

    doc.fontSize(13).text('Transcript');
    for (const seg of model.transcript) {
      doc.fontSize(9).text(`[${formatTimestamp(seg.startMs)}] ${seg.speaker}: ${seg.text}`);
    }

    doc.end();
  });
}
