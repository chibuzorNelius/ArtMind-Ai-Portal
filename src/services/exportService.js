import { jsPDF } from 'jspdf';
import { Document, HeadingLevel, ImageRun, Packer, Paragraph, TextRun } from 'docx';

async function loadImageBytesAndDataUrl(imagePath) {
  const res = await fetch(imagePath);
  if (!res.ok) throw new Error('Unable to load artwork image for export.');
  const blob = await res.blob();
  const arrayBuffer = await blob.arrayBuffer();
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
  return { uint8: new Uint8Array(arrayBuffer), dataUrl };
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportArtworkAsPdf(artwork, aiInsight = null) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;
  let y = 52;

  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(110, 105, 98);
  doc.text(`ARTMIND AI PORTAL  ·  ACCESSION SHEET  ·  ${artwork.accessionNumber}`, margin, y);
  y += 26;

  doc.setFont('times', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(28, 25, 23);
  const titleLines = doc.splitTextToSize(artwork.title, maxWidth);
  doc.text(titleLines, margin, y);
  y += titleLines.length * 26 + 4;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(87, 83, 78);
  doc.text(`${artwork.artist}  ·  ${artwork.date}`, margin, y);
  y += 20;

  try {
    const { dataUrl } = await loadImageBytesAndDataUrl(artwork.imagePath);
    const ratio = (artwork.imageHeight || 600) / (artwork.imageWidth || 800);
    const imgW = Math.min(340, maxWidth);
    const imgH = Math.min(260, imgW * ratio);
    const finalW = imgH / ratio;
    doc.addImage(dataUrl, 'JPEG', margin, y, finalW, imgH);
    y += imgH + 20;
  } catch {
    y += 8;
  }

  doc.setDrawColor(214, 206, 190);
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;

  const metaRows = [
    ['Category', (artwork.categories || [artwork.category]).join(' · ')],
    ['Movement / Style', artwork.style || 'Not specified'],
    ['Medium & Support', `${artwork.medium} (${artwork.support})`],
    ['Dimensions', artwork.dimensions],
    ['Palette Hexes', (artwork.palette || []).join('  ')],
    ['Holding Institution', artwork.sourceName],
    ['License', artwork.license],
    ['Source Archive', artwork.sourceUrl],
  ];

  doc.setFontSize(9.5);
  for (const [label, val] of metaRows) {
    if (y > 760) {
      doc.addPage();
      y = 52;
    }
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(87, 83, 78);
    doc.text(label, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(28, 25, 23);
    const wrapped = doc.splitTextToSize(String(val || 'Unavailable'), maxWidth - 120);
    doc.text(wrapped, margin + 120, y);
    y += wrapped.length * 13 + 6;
  }

  y += 8;
  if (y > 700) {
    doc.addPage();
    y = 52;
  }
  doc.setFont('times', 'bold');
  doc.setFontSize(13);
  doc.text('Curatorial Description (Verified Record)', margin, y);
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const descLines = doc.splitTextToSize(artwork.description || 'No extended description provided by source archive.', maxWidth);
  doc.text(descLines, margin, y);
  y += descLines.length * 14 + 14;

  if (aiInsight) {
    if (y > 680) {
      doc.addPage();
      y = 52;
    }
    doc.setFont('times', 'bold');
    doc.setFontSize(13);
    doc.text('AI Curatorial Commentary (Generated Interpretation)', margin, y);
    y += 16;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const aiText = `${aiInsight.visualReading || ''}\n\n${aiInsight.techniqueAndLight || ''}\n\nNote: ${aiInsight.disclaimer || ''}`;
    const aiLines = doc.splitTextToSize(aiText, maxWidth);
    doc.text(aiLines, margin, y);
  }

  doc.save(`${artwork.slug || artwork.id || 'artwork'}-artmind.pdf`);
}

export async function exportArtworkAsDocx(artwork, aiInsight = null) {
  const children = [
    new Paragraph({
      children: [
        new TextRun({
          text: `ARTMIND AI PORTAL  ·  ACCESSION ${artwork.accessionNumber}`,
          size: 18,
          color: '78716C',
        }),
      ],
      spacing: { after: 120 },
    }),
    new Paragraph({
      text: artwork.title,
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 80 },
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `${artwork.artist} · ${artwork.date}`,
          italics: true,
          size: 24,
          color: '44403C',
        }),
      ],
      spacing: { after: 200 },
    }),
  ];

  try {
    const { uint8 } = await loadImageBytesAndDataUrl(artwork.imagePath);
    const ratio = (artwork.imageHeight || 600) / (artwork.imageWidth || 800);
    const targetW = 420;
    const targetH = Math.round(targetW * ratio);
    children.push(
      new Paragraph({
        children: [
          new ImageRun({
            data: uint8,
            type: 'jpg',
            transformation: {
              width: Math.min(420, Math.round(320 / ratio)),
              height: Math.min(320, targetH),
            },
          }),
        ],
        spacing: { after: 200 },
      }),
    );
  } catch {
    // Proceed without embedded image if unavailable
  }

  const fields = [
    ['Category', (artwork.categories || [artwork.category]).join(' · ')],
    ['Movement / Style', artwork.style],
    ['Medium & Support', `${artwork.medium} (${artwork.support})`],
    ['Dimensions', artwork.dimensions],
    ['Dominant Palette', (artwork.palette || []).join(', ')],
    ['Source Institution', artwork.sourceName],
    ['License', artwork.license],
    ['Original Archive URL', artwork.sourceUrl],
  ];

  for (const [k, v] of fields) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({ text: `${k}: `, bold: true }),
          new TextRun({ text: String(v || 'Unavailable') }),
        ],
        spacing: { after: 80 },
      }),
    );
  }

  children.push(
    new Paragraph({
      text: 'Verified Archive Description',
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 200, after: 100 },
    }),
    new Paragraph({
      text: artwork.description || 'Unavailable in source archive.',
      spacing: { after: 160 },
    }),
  );

  if (aiInsight) {
    children.push(
      new Paragraph({
        text: 'AI Curatorial Commentary (Generated Interpretation)',
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 200, after: 100 },
      }),
      new Paragraph({ text: aiInsight.visualReading || '', spacing: { after: 100 } }),
      new Paragraph({ text: aiInsight.techniqueAndLight || '', spacing: { after: 100 } }),
      new Paragraph({
        children: [new TextRun({ text: aiInsight.disclaimer || '', italics: true, color: '78716C' })],
      }),
    );
  }

  const wordDoc = new Document({ sections: [{ children }] });
  const blob = await Packer.toBlob(wordDoc);
  triggerDownload(blob, `${artwork.slug || artwork.id || 'artwork'}-artmind.docx`);
}
