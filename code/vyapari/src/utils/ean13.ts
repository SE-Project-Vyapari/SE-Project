/**
 * GS1 / ISO-15420 EAN-13 barcode encoder, SVG/Canvas renderer, and
 * pure-JS live-camera scanline decoder (for browsers without BarcodeDetector, e.g. Safari).
 */

const L_CODES = [
  '0001101', '0011001', '0010011', '0111101', '0100011',
  '0110001', '0101111', '0111011', '0110111', '0001011',
] as const;

const G_CODES = [
  '0100111', '0110011', '0011011', '0100001', '0011101',
  '0111001', '0000101', '0010001', '0001001', '0010111',
] as const;

const R_CODES = [
  '1110010', '1100110', '1101100', '1000010', '1011100',
  '1001110', '1010000', '1000100', '1001000', '1110100',
] as const;

const PARITY_MAP = [
  'LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG',
  'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL',
] as const;

// Run-length patterns (4 bars/spaces per digit, sum = 7 modules)
const L_RUNS = L_CODES.map(codeToRuns);
const G_RUNS = G_CODES.map(codeToRuns);
const R_RUNS = R_CODES.map(codeToRuns);

function codeToRuns(bits: string): [number, number, number, number] {
  const runs: number[] = [];
  let current = bits[0];
  let len = 1;
  for (let i = 1; i < bits.length; i++) {
    if (bits[i] === current) {
      len += 1;
    } else {
      runs.push(len);
      current = bits[i];
      len = 1;
    }
  }
  runs.push(len);
  return runs as [number, number, number, number];
}

export function isValidEan13(code: string): boolean {
  if (!/^\d{13}$/.test(code)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(code[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const check = (10 - (sum % 10)) % 10;
  return check === Number(code[12]);
}

/** Encodes a valid 13-digit EAN-13 string into a 95-character bitstring ('1' = bar, '0' = space). */
export function encodeEan13Bits(code: string): string | null {
  if (!isValidEan13(code)) return null;
  const firstDigit = Number(code[0]);
  const parity = PARITY_MAP[firstDigit];
  let bits = '101'; // Left guard
  for (let i = 1; i <= 6; i++) {
    const d = Number(code[i]);
    bits += parity[i - 1] === 'L' ? L_CODES[d] : G_CODES[d];
  }
  bits += '01010'; // Center guard
  for (let i = 7; i <= 12; i++) {
    const d = Number(code[i]);
    bits += R_CODES[d];
  }
  bits += '101'; // Right guard
  return bits;
}

/** Renders a valid EAN-13 barcode onto an HTMLCanvasElement and triggers a PNG download. */
export function downloadEan13Png(
  code: string,
  productName: string,
  price?: number
): boolean {
  const bits = encodeEan13Bits(code);
  if (!bits) return false;

  const moduleW = 4;
  const quiet = 12;
  const totalW = (bits.length + quiet * 2) * moduleW;
  const headerH = 54;
  const barH = 150;
  const footerH = 44;
  const totalH = headerH + barH + footerH;

  const canvas = document.createElement('canvas');
  canvas.width = totalW;
  canvas.height = totalH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // White background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, totalW, totalH);

  // Header label
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  const titleText = price !== undefined ? `${productName}  •  Rs. ${price}` : productName;
  ctx.fillText(titleText, totalW / 2, 34);

  // Bars
  ctx.fillStyle = '#000000';
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === '1') {
      const isGuard = i < 3 || (i >= 45 && i < 50) || i >= 92;
      ctx.fillRect((quiet + i) * moduleW, headerH, moduleW, isGuard ? barH + 14 : barH);
    }
  }

  // Human-readable digits
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(code[0], (quiet - 5) * moduleW, headerH + barH + 26);
  ctx.fillText(code.slice(1, 7), (quiet + 24) * moduleW, headerH + barH + 26);
  ctx.fillText(code.slice(7, 13), (quiet + 71) * moduleW, headerH + barH + 26);

  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = `barcode-${code}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}

// ---------------------------------------------------------------------------
// Live-camera EAN-13 scanline decoder (pure JS)
// ---------------------------------------------------------------------------

interface Run {
  isBar: boolean;
  width: number;
}

function matchPattern(
  runs: Run[],
  offset: number,
  patterns: readonly [number, number, number, number][]
): { digit: number; variance: number } | null {
  if (offset + 4 > runs.length) return null;
  const totalWidth =
    runs[offset].width + runs[offset + 1].width + runs[offset + 2].width + runs[offset + 3].width;
  if (totalWidth <= 0) return null;

  let bestDigit = -1;
  let bestVariance = Infinity;

  for (let d = 0; d < patterns.length; d++) {
    const p = patterns[d];
    let variance = 0;
    let maxIndividual = 0;
    for (let i = 0; i < 4; i++) {
      const scaled = (runs[offset + i].width / totalWidth) * 7;
      const diff = Math.abs(scaled - p[i]);
      if (diff > maxIndividual) maxIndividual = diff;
      variance += diff * diff;
    }
    if (maxIndividual < 0.85 && variance < bestVariance) {
      bestVariance = variance;
      bestDigit = d;
    }
  }

  if (bestDigit === -1 || bestVariance > 1.35) return null;
  return { digit: bestDigit, variance: bestVariance };
}

function extractRunsFromGrayscale(gray: Uint8Array, length: number): Run[] {
  // Adaptive local threshold using a horizontal sliding window
  const windowRadius = Math.max(12, Math.floor(length / 22));
  const prefix = new Int32Array(length + 1);
  for (let i = 0; i < length; i++) {
    prefix[i + 1] = prefix[i] + gray[i];
  }

  const runs: Run[] = [];
  let prevBar = false;
  let runWidth = 0;

  for (let i = 0; i < length; i++) {
    const lo = Math.max(0, i - windowRadius);
    const hi = Math.min(length - 1, i + windowRadius);
    const localMean = (prefix[hi + 1] - prefix[lo]) / (hi - lo + 1);
    const isBar = gray[i] < localMean * 0.92;

    if (i === 0) {
      prevBar = isBar;
      runWidth = 1;
    } else if (isBar === prevBar) {
      runWidth += 1;
    } else {
      runs.push({ isBar: prevBar, width: runWidth });
      prevBar = isBar;
      runWidth = 1;
    }
  }
  if (runWidth > 0) {
    runs.push({ isBar: prevBar, width: runWidth });
  }
  return runs;
}

function decodeRunsForward(runs: Run[]): string | null {
  // Minimum runs in EAN-13: 3 (left guard) + 24 (left) + 5 (center) + 24 (right) + 3 (right guard) = 59
  if (runs.length < 59) return null;

  for (let start = 0; start <= runs.length - 59; start++) {
    // Left guard: bar, space, bar with roughly equal widths
    if (!runs[start].isBar || runs[start + 1].isBar || !runs[start + 2].isBar) continue;
    const g0 = runs[start].width;
    const g1 = runs[start + 1].width;
    const g2 = runs[start + 2].width;
    const unit = (g0 + g1 + g2) / 3;
    if (unit < 1) continue;
    if (
      Math.abs(g0 - unit) > unit * 0.65 ||
      Math.abs(g1 - unit) > unit * 0.65 ||
      Math.abs(g2 - unit) > unit * 0.65
    ) {
      continue;
    }

    // Quiet zone check before left guard (if preceded by a space, it should be reasonably wide)
    if (start > 0 && !runs[start - 1].isBar && runs[start - 1].width < unit * 3) {
      continue;
    }

    // Decode 6 left digits (each starts with space)
    let parityBits = '';
    const digits: number[] = [];
    let pos = start + 3;
    let ok = true;

    for (let i = 0; i < 6; i++) {
      const mL = matchPattern(runs, pos, L_RUNS);
      const mG = matchPattern(runs, pos, G_RUNS);
      if (!mL && !mG) {
        ok = false;
        break;
      }
      if (mL && (!mG || mL.variance <= mG.variance)) {
        digits.push(mL.digit);
        parityBits += 'L';
      } else if (mG) {
        digits.push(mG.digit);
        parityBits += 'G';
      }
      pos += 4;
    }
    if (!ok) continue;

    const firstDigit = PARITY_MAP.indexOf(parityBits as (typeof PARITY_MAP)[number]);
    if (firstDigit === -1) continue;

    // Center guard: 0, 1, 0, 1, 0 (5 runs)
    if (pos + 5 + 24 + 3 > runs.length) continue;
    if (
      runs[pos].isBar ||
      !runs[pos + 1].isBar ||
      runs[pos + 2].isBar ||
      !runs[pos + 3].isBar ||
      runs[pos + 4].isBar
    ) {
      continue;
    }
    const cUnit =
      (runs[pos].width +
        runs[pos + 1].width +
        runs[pos + 2].width +
        runs[pos + 3].width +
        runs[pos + 4].width) /
      5;
    if (Math.abs(cUnit - unit) > unit * 0.7) continue;
    pos += 5;

    // Decode 6 right digits (all R-codes)
    for (let i = 0; i < 6; i++) {
      const mR = matchPattern(runs, pos, R_RUNS);
      if (!mR) {
        ok = false;
        break;
      }
      digits.push(mR.digit);
      pos += 4;
    }
    if (!ok) continue;

    // Right guard: bar, space, bar
    if (!runs[pos].isBar || runs[pos + 1].isBar || !runs[pos + 2].isBar) continue;

    const candidate = `${firstDigit}${digits.join('')}`;
    if (isValidEan13(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Attempts to decode an EAN-13 barcode from an RGBA pixel buffer by sampling
 * multiple horizontal scanlines (forward & reversed for upside-down orientation).
 */
export function decodeEan13FromRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): string | null {
  const rowRatios = [0.5, 0.42, 0.58, 0.34, 0.66, 0.25, 0.75];
  const gray = new Uint8Array(width);
  const reversed = new Uint8Array(width);

  for (const ratio of rowRatios) {
    const y = Math.floor(height * ratio);
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x++) {
      const idx = rowOffset + x * 4;
      const lum = Math.round(0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2]);
      gray[x] = lum;
      reversed[width - 1 - x] = lum;
    }

    const fwd = decodeRunsForward(extractRunsFromGrayscale(gray, width));
    if (fwd) return fwd;

    const rev = decodeRunsForward(extractRunsFromGrayscale(reversed, width));
    if (rev) return rev;
  }
  return null;
}

