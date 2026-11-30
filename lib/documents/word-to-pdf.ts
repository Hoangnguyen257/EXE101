import fs from 'fs'
import path from 'path'
import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import mammoth from 'mammoth'
import { extractTextFromWord } from '@/lib/ocr/ocr-extractor'

export interface WordToPdfResult {
  pdfBuffer: Buffer
  pdfFileName: string
  extractedText: string
  pageCount: number
}

interface ParsedBlock {
  text: string
  kind: 'h1' | 'h2' | 'p' | 'table' | 'bullet'
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).trim()
}

function parseHtmlToBlocks(html: string): ParsedBlock[] {
  const blocks: ParsedBlock[] = []
  const cleaned = html
    .replace(/<tr[^>]*>/gi, '\n<ROW>')
    .replace(/<\/tr>/gi, '</ROW>\n')
    .replace(/<t[dh][^>]*>/gi, '<CELL>')
    .replace(/<\/t[dh]>/gi, '</CELL>')

  const tokenRegex = /<(h[1-6]|p|li|ROW)[^>]*>([\s\S]*?)<\/\1>/gi
  let match: RegExpExecArray | null

  while ((match = tokenRegex.exec(cleaned)) !== null) {
    const tag = match[1].toLowerCase()
    const inner = match[2]

    if (tag === 'row') {
      const cells: string[] = []
      const cellRegex = /<CELL>([\s\S]*?)<\/CELL>/gi
      let cm: RegExpExecArray | null
      while ((cm = cellRegex.exec(inner)) !== null) {
        const val = stripTags(cm[1])
        if (val) cells.push(val)
      }
      if (cells.length > 0) {
        blocks.push({ text: cells.join('  |  '), kind: 'table' })
      }
      continue
    }

    const text = stripTags(inner)
    if (!text) continue

    if (tag === 'h1') blocks.push({ text, kind: 'h1' })
    else if (tag.startsWith('h')) blocks.push({ text, kind: 'h2' })
    else if (tag === 'li') blocks.push({ text: `• ${text}`, kind: 'bullet' })
    else blocks.push({ text, kind: 'p' })
  }

  return blocks
}

function loadUnicodeFonts(): { regularBytes: Buffer | null; boldBytes: Buffer | null } {
  const candidates = [
    {
      reg: path.resolve(process.cwd(), 'node_modules', 'dejavu-fonts-ttf', 'ttf', 'DejaVuSans.ttf'),
      bold: path.resolve(process.cwd(), 'node_modules', 'dejavu-fonts-ttf', 'ttf', 'DejaVuSans-Bold.ttf'),
    },
    {
      reg: 'C:\\Windows\\Fonts\\arial.ttf',
      bold: 'C:\\Windows\\Fonts\\arialbd.ttf',
    },
    {
      reg: '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
      bold: '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    },
  ]

  for (const c of candidates) {
    if (fs.existsSync(c.reg)) {
      return {
        regularBytes: fs.readFileSync(c.reg),
        boldBytes: fs.existsSync(c.bold) ? fs.readFileSync(c.bold) : null,
      }
    }
  }
  return { regularBytes: null, boldBytes: null }
}

function sanitizeForStandardFont(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^\x20-\x7E]/g, ' ')
}

function wrapTextLines(text: string, font: PDFFont, fontSize: number, maxWidth: number, isUnicodeFont: boolean): string[] {
  const safeText = isUnicodeFont ? text : sanitizeForStandardFont(text)
  const rawParagraphs = safeText.split(/\r?\n/)
  const lines: string[] = []

  for (const para of rawParagraphs) {
    const trimmed = para.trim()
    if (!trimmed) {
      lines.push('')
      continue
    }

    const words = trimmed.split(/\s+/)
    let currentLine = ''

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word
      let width = 0
      try {
        width = font.widthOfTextAtSize(candidate, fontSize)
      } catch {
        width = candidate.length * fontSize * 0.55
      }

      if (width <= maxWidth) {
        currentLine = candidate
      } else {
        if (currentLine) {
          lines.push(currentLine)
          currentLine = word
        } else {
          // Từ quá dài hơn 1 dòng -> ngắt từng đoạn
          let chunk = ''
          for (const ch of word) {
            const nextChunk = chunk + ch
            let cw = 0
            try {
              cw = font.widthOfTextAtSize(nextChunk, fontSize)
            } catch {
              cw = nextChunk.length * fontSize * 0.55
            }
            if (cw > maxWidth && chunk) {
              lines.push(chunk)
              chunk = ch
            } else {
              chunk = nextChunk
            }
          }
          currentLine = chunk
        }
      }
    }

    if (currentLine) {
      lines.push(currentLine)
    }
  }

  return lines
}

/**
 * Chuyển đổi tệp Word (.doc hoặc .docx) sang PDF chuẩn lưu trữ dài hạn
 */
export async function convertWordBufferToPdf(
  buffer: Buffer,
  fileName: string
): Promise<WordToPdfResult> {
  const ext = path.extname(fileName).toLowerCase()
  if (ext !== '.doc' && ext !== '.docx') {
    throw new Error(`Chỉ hỗ trợ chuyển đổi tệp Word (.doc, .docx) sang PDF (nhận được: ${ext || 'không rõ'}).`)
  }

  let blocks: ParsedBlock[] = []
  let extractedText = ''

  if (ext === '.docx') {
    try {
      const [htmlRes, textRes] = await Promise.all([
        mammoth.convertToHtml({ buffer }),
        mammoth.extractRawText({ buffer }),
      ])
      extractedText = (textRes.value || '').trim()
      blocks = parseHtmlToBlocks(htmlRes.value || '')
    } catch (err) {
      console.warn('Lỗi mammoth khi convert .docx -> PDF, dùng extractTextFromWord fallback:', err)
    }
  }

  if (!extractedText) {
    extractedText = await extractTextFromWord(buffer, fileName)
  }

  if (blocks.length === 0) {
    blocks = extractedText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => ({ text: line, kind: 'p' as const }))
  }

  if (blocks.length === 0) {
    blocks = [{ text: `Tài liệu chuyển đổi từ ${fileName}`, kind: 'p' }]
  }

  const pdfDoc = await PDFDocument.create()
  pdfDoc.setTitle(fileName.replace(/\.(docx?|DOCX?)$/, '.pdf'))
  pdfDoc.setCreator('TML DocManager Word-to-PDF Converter')
  pdfDoc.setProducer('TML Intelligent Document Vault')

  const { regularBytes, boldBytes } = loadUnicodeFonts()
  let regularFont: PDFFont
  let boldFont: PDFFont
  let isUnicodeFont = false

  if (regularBytes) {
    pdfDoc.registerFontkit(fontkit)
    regularFont = await pdfDoc.embedFont(regularBytes, { subset: true })
    boldFont = boldBytes
      ? await pdfDoc.embedFont(boldBytes, { subset: true })
      : regularFont
    isUnicodeFont = true
  } else {
    regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica)
    boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold)
  }

  // Khổ A4: 595.28 x 841.89 pt
  const PAGE_WIDTH = 595.28
  const PAGE_HEIGHT = 841.89
  const MARGIN_X = 48
  const MARGIN_TOP = 64
  const MARGIN_BOTTOM = 52
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2

  const pages: ReturnType<typeof pdfDoc.addPage>[] = []

  const addNewPage = () => {
    const page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT])
    pages.push(page)

    // Header bar tinh gọn
    const headerTitle = isUnicodeFont
      ? `TML DOCMANAGER · CHUYỂN ĐỔI TỪ WORD SANG PDF`
      : sanitizeForStandardFont('TML DOCMANAGER · CONVERTED FROM WORD TO PDF')
    page.drawText(headerTitle, {
      x: MARGIN_X,
      y: PAGE_HEIGHT - 32,
      size: 8,
      font: boldFont,
      color: rgb(0.03, 0.46, 0.91),
    })

    const fileLabel = isUnicodeFont ? fileName : sanitizeForStandardFont(fileName)
    page.drawText(fileLabel.slice(0, 60), {
      x: MARGIN_X,
      y: PAGE_HEIGHT - 44,
      size: 7.5,
      font: regularFont,
      color: rgb(0.45, 0.5, 0.58),
    })

    page.drawLine({
      start: { x: MARGIN_X, y: PAGE_HEIGHT - 50 },
      end: { x: PAGE_WIDTH - MARGIN_X, y: PAGE_HEIGHT - 50 },
      thickness: 0.75,
      color: rgb(0.85, 0.89, 0.94),
    })

    return page
  }

  let currentPage = addNewPage()
  let cursorY = PAGE_HEIGHT - MARGIN_TOP

  for (const block of blocks) {
    const isHeading = block.kind === 'h1' || block.kind === 'h2'
    const fontSize = block.kind === 'h1' ? 14 : block.kind === 'h2' ? 11.5 : 10
    const lineHeight = block.kind === 'h1' ? 20 : block.kind === 'h2' ? 17 : 15
    const font = isHeading ? boldFont : regularFont
    const color =
      block.kind === 'h1'
        ? rgb(0.04, 0.14, 0.32)
        : block.kind === 'table'
          ? rgb(0.15, 0.22, 0.34)
          : rgb(0.12, 0.16, 0.22)

    const wrappedLines = wrapTextLines(block.text, font, fontSize, CONTENT_WIDTH, isUnicodeFont)

    if (isHeading) {
      cursorY -= 6
    }

    for (const line of wrappedLines) {
      if (cursorY - lineHeight < MARGIN_BOTTOM) {
        currentPage = addNewPage()
        cursorY = PAGE_HEIGHT - MARGIN_TOP
      }

      if (line.length > 0) {
        currentPage.drawText(line, {
          x: MARGIN_X,
          y: cursorY,
          size: fontSize,
          font,
          color,
        })
      }
      cursorY -= lineHeight
    }

    cursorY -= block.kind === 'table' ? 3 : 5
  }

  // Footer số trang
  const totalPages = pages.length
  const timestamp = new Date().toISOString().slice(0, 10)
  for (let i = 0; i < totalPages; i++) {
    const p = pages[i]
    p.drawLine({
      start: { x: MARGIN_X, y: 36 },
      end: { x: PAGE_WIDTH - MARGIN_X, y: 36 },
      thickness: 0.5,
      color: rgb(0.88, 0.9, 0.94),
    })
    const footerLeft = isUnicodeFont
      ? `TML Logistics Archive (${timestamp}) · Lưu trữ chuẩn PDF`
      : sanitizeForStandardFont(`TML Logistics Archive (${timestamp}) · PDF Standard`)
    p.drawText(footerLeft, {
      x: MARGIN_X,
      y: 23,
      size: 7.5,
      font: regularFont,
      color: rgb(0.45, 0.5, 0.58),
    })
    const pageStr = `${i + 1} / ${totalPages}`
    p.drawText(pageStr, {
      x: PAGE_WIDTH - MARGIN_X - 30,
      y: 23,
      size: 7.5,
      font: regularFont,
      color: rgb(0.45, 0.5, 0.58),
    })
  }

  const pdfBytes = await pdfDoc.save()
  const baseName = fileName.replace(/\.(docx?|DOCX?)$/, '')
  return {
    pdfBuffer: Buffer.from(pdfBytes),
    pdfFileName: `${baseName}.pdf`,
    extractedText,
    pageCount: totalPages,
  }
}

