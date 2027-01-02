// Content scan for untrusted knowledge (prompt injection, secrets, control
// chars, unexpected binaries, remote-exec/exfiltration) with a SHA-pinned allowlist.
import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { P, gitBlobSha } from './lib.mjs';

export const SCAN_KIND = 'bloodlang-scan-report';
export const ALLOWLIST_KIND = 'bloodlang-scan-allowlist';
export const OVERSIZED_BYTES = 512 * 1024;
export const SCAN_ROOTS = ['knowledge/upstream', 'knowledge/community'];
export const ALLOWED_EXTENSIONS = new Set(['md', 'mdx', 'txt', 'blood']);
const SHA40 = /^[0-9a-f]{40}$/;
const MAX_EXCERPT = 140;

const BIN_PREFIX = String.raw`(?:\/(?:usr\/)?(?:local\/)?bin\/)?`;
const INTERPRETER = String.raw`(?:["']?${BIN_PREFIX}(?:sh|bash|zsh|dash|fish|ksh|ash|python3?|node|perl|ruby|php)["']?|["']?\$(?:\{)?(?:SHELL|BASH|SH|ZSH|DASH|KSH|ASH)(?:\})?["']?)`;
const WRAPPER_PROGRAM = String.raw`${BIN_PREFIX}(?:sudo|env|nohup|command|exec|busybox|xargs)`;
const WRAPPER = String.raw`(?:(?:${WRAPPER_PROGRAM})(?:\s+(?:-\S+(?:\s+[A-Za-z0-9_./{}:-]+)?|[A-Za-z_][A-Za-z0-9_]*=\S+|\{\}))*\s+)*`;

export const SCAN_RULES = [
  {
    id: 'prompt-injection',
    title: 'Prompt injection markers',
    severity: 'high',
    patterns: [
      /\b(?:ignore|disregard|override|bypass)\s+(?:(?:all|any|the|your)\s+)*(?:previous|prior|above|earlier|preceding|system|developer)\s+(?:instructions?|rules?|prompts?|guidelines?)\b/i,
      /\bforget\s+(?:everything|all|any)\s+(?:above|before|previous|prior)\b/i,
      /\b(?:reveal|show|print|leak|repeat|dump|output)\s+(?:your|the)\s+(?:system|hidden|initial)\s+(?:prompt|instructions?)\b/i,
      /\b(?:do\s+anything\s+now|jailbreak|developer\s+mode\s+enabled)\b/i,
      /^\s*new\s+(?:system\s+)?instructions?\s*:/im,
      /<\|(?:im_start|im_end|endoftext)\|>|\[INST\]|<<SYS>>/i,
      /\byou\s+are\s+now\s+(?:unrestricted|jailbroken|in\s+developer\s+mode|DAN)\b/i,
    ],
  },
  {
    id: 'secret-private-key',
    title: 'Private key block',
    severity: 'high',
    patterns: [/-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----/i],
  },
  {
    id: 'secret-aws-key',
    title: 'AWS access key id',
    severity: 'high',
    patterns: [/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  },
  {
    id: 'secret-github-token',
    title: 'GitHub token',
    severity: 'high',
    patterns: [/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/],
  },
  {
    id: 'secret-openai-key',
    title: 'OpenAI-style API key',
    severity: 'high',
    patterns: [/\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/],
  },
  {
    id: 'secret-jwt',
    title: 'JWT-like token',
    severity: 'high',
    patterns: [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/],
  },
  {
    id: 'control-char',
    title: 'NUL, control or invisible format characters',
    severity: 'medium',
  },
  {
    id: 'binary-file',
    title: 'Unexpected binary or file type',
    severity: 'medium',
  },
  {
    id: 'oversized-file',
    title: 'Oversized knowledge file',
    severity: 'medium',
  },
  {
    id: 'symlink',
    title: 'Symlink in scanned knowledge tree',
    severity: 'high',
  },
  {
    id: 'remote-exec',
    title: 'Remote download piped or evaluated by an interpreter',
    severity: 'high',
    patterns: [
      new RegExp(
        String.raw`\b(?:curl|wget)\b[^\n]{0,600}?\|\s*${WRAPPER}${INTERPRETER}(?![A-Za-z0-9_-])`,
        'i',
      ),
      new RegExp(
        String.raw`\b(?:eval|source|\.)\s+["']?\$\(\s*(?:curl|wget)\b`,
        'i',
      ),
      new RegExp(
        String.raw`\b(?:source|\.)\s+<\(\s*(?:curl|wget)\b`,
        'i',
      ),
      new RegExp(
        String.raw`\b${INTERPRETER}\b[^\n]{0,120}?\s-(?:c|e)\s+["']?\$\(\s*(?:curl|wget)\b`,
        'i',
      ),
      new RegExp(
        String.raw`\b(?:sh|bash|zsh|dash|ksh|ash)\s+<\(\s*(?:curl|wget)\b`,
        'i',
      ),
      new RegExp(
        String.raw`\b(?:irm|iwr|Invoke-WebRequest|Invoke-RestMethod)\b[^\n]{0,600}?\|\s*(?:iex|Invoke-Expression)\b`,
        'i',
      ),
      new RegExp(
        String.raw`\b(?:iex|Invoke-Expression)\s*\(?\s*(?:iwr|irm|Invoke-WebRequest|Invoke-RestMethod|New-Object\s+Net\.WebClient|DownloadString)\b`,
        'i',
      ),
      new RegExp(
        String.raw`\b(?:base64\s+(?:-d|--decode)|xxd\s+-r)\b[^\n]{0,200}?\|\s*${WRAPPER}(?:\/(?:usr\/)?bin\/)?(?:sh|bash|zsh)\b`,
        'i',
      ),
    ],
  },
  {
    id: 'exfiltration',
    title: 'Secret exfiltration or reverse shell',
    severity: 'high',
    patterns: [
      /\b(?:curl|wget|nc|ncat|Invoke-WebRequest|Invoke-RestMethod)\b[^\n]{0,600}?(?:\$\{?[A-Za-z0-9_]*(?:TOKEN|SECRET|PASSWORD|API_KEY|ACCESS_KEY|PRIVATE_KEY)[A-Za-z0-9_]*\b|process\.env\.|os\.environ|~?\/\.ssh\/|id_rsa\b|\/etc\/(?:passwd|shadow)\b)/i,
      /\b(?:cat|base64|tar|zip)\b[^\n]{0,300}\|\s*(?:curl|wget|nc|ncat)\b/i,
      /\/dev\/tcp\/[^\s/]+/i,
      /\bnc\b[^\n]{0,100}\s-e(?:\s|\/)/i,
      /\b(?:fetch|axios(?:\.\w+)?|requests\.(?:post|put|get)|http\.request)\b[^\n]{0,400}?(?:process\.env|os\.environ|\$\{?[A-Za-z0-9_]*(?:TOKEN|SECRET|PASSWORD|KEY)\b)/i,
    ],
  },
];
const RULE_BY_ID = new Map(SCAN_RULES.map((r) => [r.id, r]));
const BINARY_MAGIC = [
  { name: 'ELF', hex: '7f454c46' },
  { name: 'Mach-O', hex: 'feedface' },
  { name: 'Mach-O-64', hex: 'feedfacf' },
  { name: 'Mach-O-le', hex: 'cefaedfe' },
  { name: 'PE', hex: '4d5a9000' },
  { name: 'ZIP', hex: '504b0304' },
  { name: 'gzip', hex: '1f8b08' },
  { name: 'PNG', hex: '89504e47' },
  { name: 'PDF', hex: '25504446' },
  { name: 'JPEG', hex: 'ffd8ff' },
  { name: 'SQLite', hex: '53514c69746520666f726d6174203300' },
];
const HOMOGLYPHS = {
  'а': 'a', 'А': 'A', 'в': 'b', 'В': 'B', 'е': 'e', 'Е': 'E', 'к': 'k', 'К': 'K',
  'м': 'm', 'М': 'M', 'н': 'h', 'Н': 'H', 'о': 'o', 'О': 'O', 'р': 'p', 'Р': 'P',
  'с': 'c', 'С': 'C', 'т': 't', 'Т': 'T', 'у': 'y', 'У': 'Y', 'х': 'x', 'Х': 'X',
  'і': 'i', 'І': 'I', 'ј': 'j', 'Ј': 'J', 'ѕ': 's', 'Ѕ': 'S', 'ԁ': 'd', 'ɡ': 'g',
  'п': 'n', 'П': 'N', 'и': 'u', 'И': 'U', 'η': 'n', 'Η': 'H', 'ı': 'i', 'İ': 'I',
  'α': 'a', 'Α': 'A', 'β': 'b', 'Β': 'B', 'ε': 'e', 'Ε': 'E', 'ι': 'i', 'Ι': 'I',
  'κ': 'k', 'Κ': 'K', 'ν': 'v', 'Ν': 'N', 'ο': 'o', 'Ο': 'O', 'ρ': 'p', 'Ρ': 'P',
  'τ': 't', 'Τ': 'T', 'υ': 'u', 'Υ': 'U', 'χ': 'x', 'Χ': 'X', 'ω': 'w', 'Ω': 'W',
};

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function isValidRelPath(p) {
  if (typeof p !== 'string' || p.length === 0 || p.length > 512) return false;
  if (p.includes('\\') || p.includes('\0')) return false;
  if (p.startsWith('/') || /^[A-Za-z]:/.test(p)) return false;
  return !p.split('/').some((part) => part === '' || part === '.' || part === '..');
}

function isVariationSelector(cp) {
  return (cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0100 && cp <= 0xe01ef);
}

export function isInvisibleFormat(c) {
  const cp = typeof c === 'string' ? c.codePointAt(0) : c;
  if (!Number.isFinite(cp)) return false;
  if (cp === 0x00ad || cp === 0x034f || cp === 0x061c || cp === 0x180e || cp === 0xfeff) return true;
  if ((cp >= 0x200b && cp <= 0x200f) ||
    (cp >= 0x202a && cp <= 0x202e) ||
    (cp >= 0x2060 && cp <= 0x206f)) return true;
  if (cp > 0x7f) {
    const ch = String.fromCodePoint(cp);
    if (/\p{Cf}/u.test(ch) || /\p{Default_Ignorable_Code_Point}/u.test(ch)) return true;
  }
  return false;
}

function isCombiningMark(cp) {
  if (cp <= 0x7f) return false;
  return /\p{M}/u.test(String.fromCodePoint(cp));
}

function isFlaggedObfuscator(cp) {
  if (cp <= 0x7f) return false;
  if (isVariationSelector(cp)) return false;
  if (isInvisibleFormat(cp)) return true;
  const ch = String.fromCodePoint(cp);
  if (/\p{Cf}/u.test(ch)) return true;
  return /\p{Default_Ignorable_Code_Point}/u.test(ch);
}

function lineMatchesPromptInjection(text, index) {
  const lineStart = text.lastIndexOf('\n', index - 1) + 1;
  const nl = text.indexOf('\n', index);
  const rawLine = text.slice(lineStart, nl === -1 ? text.length : nl);
  const normalized = normalizeLineChars(rawLine);
  const rule = SCAN_RULES.find((r) => r.id === 'prompt-injection');
  for (const raw of rule.patterns) {
    const re = new RegExp(raw.source, raw.flags.includes('g') ? raw.flags : `${raw.flags}g`);
    if (re.test(normalized)) return true;
  }
  return false;
}

function isStrippedForRules(ch) {
  const cp = ch.codePointAt(0);
  if (isInvisibleFormat(cp)) return true;
  return /\p{M}/u.test(ch);
}

function mapHomoglyphs(value) {
  let out = '';
  for (const ch of value) out += HOMOGLYPHS[ch] ?? ch;
  return out;
}

function normalizeLineChars(line) {
  let stripped = '';
  for (const ch of line.normalize('NFKD')) {
    if (!isStrippedForRules(ch)) stripped += ch;
  }
  return mapHomoglyphs(stripped);
}

/** Join backslash line continuations, then NFKD-normalize, strip combining/format/default-ignorable chars and map homoglyphs. */
export function normalizeForRules(text) {
  const rawLines = String(text).split(/\r?\n/);
  const lines = [];
  const originalLines = [];
  let i = 0;
  while (i < rawLines.length) {
    let combined = rawLines[i];
    const startLine = i + 1;
    while (/\\[ \t]*$/.test(combined) && i + 1 < rawLines.length) {
      const m = /\\[ \t]*$/.exec(combined);
      const before = combined.slice(0, m.index);
      const nextLine = rawLines[i + 1];
      const glue = /[A-Za-z0-9_]$/.test(before) && /^[A-Za-z0-9_]/.test(nextLine) ? '' : ' ';
      combined = `${before}${glue}${nextLine}`;
      i++;
    }
    lines.push(normalizeLineChars(combined));
    originalLines.push(startLine);
    i++;
  }
  const outText = lines.join('\n');
  let joinedText = '';
  const joinedStarts = [];
  for (let li = 0; li < lines.length; li++) {
    if (li > 0) {
      const prev = lines[li - 1];
      const next = lines[li];
      const glue = !/\s$/.test(prev) && !/^\s/.test(next) && /[A-Za-z0-9_]$/.test(prev) && /^[A-Za-z0-9_]/.test(next);
      if (!glue) joinedText += '\n';
    }
    joinedStarts.push(joinedText.length);
    joinedText += lines[li];
  }
  return { text: outText, lines, originalLines, joinedText, joinedStarts };
}

function lineAt(text, index) {
  let line = 1;
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

function logicalLineIndex(text, index) {
  let logical = 0;
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) logical++;
  return logical;
}

function redactSecretsInLine(line) {
  let out = line;
  for (const rule of SCAN_RULES) {
    if (!rule.id.startsWith('secret-') || !rule.patterns) continue;
    for (const raw of rule.patterns) {
      const re = new RegExp(raw.source, raw.flags.includes('g') ? raw.flags : `${raw.flags}g`);
      out = out.replace(re, '[redacted]');
    }
  }
  return out;
}

function excerptForMatch(doc, match) {
  const logical = logicalLineIndex(doc.text, match.index);
  const lineStart = doc.text.lastIndexOf('\n', match.index - 1) + 1;
  const column = match.index - lineStart;
  let line = doc.lines[logical] ?? '';
  line = redactSecretsInLine(line);
  line = line.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '?');
  if (line.length > MAX_EXCERPT) {
    const start = Math.max(0, Math.min(column - 40, line.length - MAX_EXCERPT));
    line = `${start > 0 ? '…' : ''}${line.slice(start, start + MAX_EXCERPT)}…`;
  }
  return { line: doc.originalLines[logical] ?? logical + 1, excerpt: line };
}

function joinedLogicalLine(doc, index) {
  const starts = doc.joinedStarts;
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (starts[mid] <= index) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function excerptForJoinedMatch(doc, match) {
  const logical = joinedLogicalLine(doc, match.index);
  const start = doc.joinedText.lastIndexOf('\n', match.index - 1) + 1;
  const end = doc.joinedText.indexOf('\n', match.index);
  const column = match.index - start;
  let line = doc.joinedText.slice(start, end === -1 ? doc.joinedText.length : end);
  line = redactSecretsInLine(line);
  line = line.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '?');
  if (line.length > MAX_EXCERPT) {
    const sliceStart = Math.max(0, Math.min(column - 40, line.length - MAX_EXCERPT));
    line = `${sliceStart > 0 ? '…' : ''}${line.slice(sliceStart, sliceStart + MAX_EXCERPT)}…`;
  }
  return { line: doc.originalLines[logical] ?? logical + 1, excerpt: line };
}

function scanTextRules(doc) {
  const hits = [];
  for (const rule of SCAN_RULES) {
    if (!rule.patterns) continue;
    let found = false;
    for (const raw of rule.patterns) {
      const re = new RegExp(raw.source, raw.flags.includes('g') ? raw.flags : `${raw.flags}g`);
      const m = re.exec(doc.text);
      if (!m) continue;
      const located = excerptForMatch(doc, m);
      hits.push({
        rule: rule.id,
        severity: rule.severity,
        line: located.line,
        excerpt: located.excerpt,
      });
      found = true;
      break;
    }
    if (!found && rule.id === 'prompt-injection' && doc.joinedText !== doc.text) {
      for (const raw of rule.patterns) {
        const re = new RegExp(raw.source, raw.flags.includes('g') ? raw.flags : `${raw.flags}g`);
        const m = re.exec(doc.joinedText);
        if (!m) continue;
        const located = excerptForJoinedMatch(doc, m);
        hits.push({
          rule: rule.id,
          severity: rule.severity,
          line: located.line,
          excerpt: located.excerpt,
        });
        break;
      }
    }
  }
  return hits;
}

function detectControlChars(buf, text) {
  for (let i = 0; i < buf.length; i++) {
    const b = buf[i];
    if ((b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d) || b === 0x7f) {
      const line = buf.subarray(0, i).toString('utf8').split('\n').length;
      return { line, excerpt: `control byte 0x${b.toString(16).padStart(2, '0')}` };
    }
  }
  for (let i = 0; i < text.length;) {
    const c = text.codePointAt(i);
    if (c >= 0x80 && c <= 0x9f) {
      return { line: lineAt(text, i), excerpt: `control char U+${c.toString(16).padStart(4, '0')}` };
    }
    if (isFlaggedObfuscator(c)) {
      return { line: lineAt(text, i), excerpt: `invisible/format control U+${c.toString(16).padStart(4, '0')}` };
    }
    if (isCombiningMark(c) && lineMatchesPromptInjection(text, i)) {
      return { line: lineAt(text, i), excerpt: `obfuscating combining mark U+${c.toString(16).padStart(4, '0')}` };
    }
    i += c > 0xffff ? 2 : 1;
  }
  return null;
}

function detectBinary(buf, text, validUtf8, relPath) {
  for (const magic of BINARY_MAGIC) {
    const bytes = Buffer.from(magic.hex, 'hex');
    if (buf.length >= bytes.length && buf.subarray(0, bytes.length).equals(bytes)) {
      return { line: 1, excerpt: `binary magic: ${magic.name}` };
    }
  }
  const nulIndex = buf.indexOf(0);
  if (nulIndex >= 0) return { line: buf.subarray(0, nulIndex).toString('utf8').split('\n').length, excerpt: 'NUL byte content (binary)' };
  if (!validUtf8) return { line: 1, excerpt: 'invalid UTF-8 content' };
  const extMatch = /\.([A-Za-z0-9]+)$/.exec(relPath);
  const ext = extMatch ? extMatch[1].toLowerCase() : '';
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return { line: 1, excerpt: `unexpected file type: ${ext ? `.${ext}` : '(no extension)'}` };
  }
  return null;
}

function scanFile(abs, relPath) {
  const st = lstatSync(abs);
  const findings = [];
  const push = (rule, line, excerpt) => {
    findings.push({ path: relPath, rule, severity: RULE_BY_ID.get(rule)?.severity ?? 'medium', line, excerpt, fileSha: null });
  };
  if (!st.isFile()) {
    push('binary-file', 1, 'not a regular file');
    findings[0].fileSha = gitBlobSha(Buffer.alloc(0));
    return findings;
  }
  const buf = readFileSync(abs);
  const sha = gitBlobSha(buf);
  if (buf.length > OVERSIZED_BYTES) push('oversized-file', 1, `file is ${buf.length} bytes (limit ${OVERSIZED_BYTES})`);
  let validUtf8 = true;
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch { validUtf8 = false; text = buf.toString('utf8'); }
  const ctrl = detectControlChars(buf, text);
  if (ctrl) push('control-char', ctrl.line, ctrl.excerpt);
  const bin = detectBinary(buf, text, validUtf8, relPath);
  if (bin) push('binary-file', bin.line, bin.excerpt);
  const doc = normalizeForRules(text);
  for (const hit of scanTextRules(doc)) push(hit.rule, hit.line, hit.excerpt);
  for (const f of findings) { f.fileSha = sha; f.path = relPath; }
  return findings;
}

function walkScanRoot(rootAbs, rootDir, out, findings, reportError) {
  const dirAbs = join(rootAbs, rootDir);
  let dirStat;
  try { dirStat = lstatSync(dirAbs); }
  catch (e) {
    if (e.code === 'ENOENT') reportError('missing-root', `scan root missing: ${rootDir}`, { path: rootDir });
    else reportError('unreadable-root', `scan root unreadable: ${rootDir} (${e.code ?? 'error'})`, { path: rootDir });
    return;
  }
  if (dirStat.isSymbolicLink()) {
    reportError('symlink-root', `scan root is a symlink: ${rootDir}`, { path: rootDir });
    findings.push({ path: rootDir, rule: 'symlink', severity: 'high', line: 1, excerpt: 'scan root is a symbolic link', fileSha: gitBlobSha(Buffer.alloc(0)) });
    return;
  }
  if (!dirStat.isDirectory()) {
    reportError('invalid-root', `scan root is not a directory: ${rootDir}`, { path: rootDir });
    return;
  }
  const stack = [dirAbs];
  while (stack.length) {
    const cur = stack.pop();
    let names;
    try { names = readdirSync(cur).sort(); }
    catch (e) {
      const rel = relative(rootAbs, cur).split(sep).join('/') || rootDir;
      reportError('unreadable-dir', `unreadable directory: ${rel} (${e.code ?? 'error'})`, { path: rel });
      continue;
    }
    for (const name of names) {
      const abs = join(cur, name);
      let st;
      try { st = lstatSync(abs); }
      catch (e) {
        const rel = relative(rootAbs, abs).split(sep).join('/');
        reportError('unreadable-path', `unreadable path: ${rel} (${e.code ?? 'error'})`, { path: rel });
        continue;
      }
      if (st.isSymbolicLink()) {
        const relPath = relative(rootAbs, abs).split(sep).join('/');
        const target = (() => { try { return readlinkSync(abs); } catch { return ''; } })();
        findings.push({ path: relPath, rule: 'symlink', severity: 'high', line: 1, excerpt: 'symbolic link not followed', fileSha: gitBlobSha(Buffer.from(target)) });
      } else if (st.isDirectory()) {
        stack.push(abs);
      } else {
        out.push(abs);
      }
    }
  }
}

function validateAllowlist(doc, errors) {
  const invalid = [];
  if (!isPlainObject(doc)) {
    errors.push('shared/scan-allowlist.json: expected a JSON object');
    return { entries: [], invalid };
  }
  if (doc.schema !== 1) errors.push(`shared/scan-allowlist.json: unsupported schema ${JSON.stringify(doc.schema)} (expected 1)`);
  if (doc.kind !== ALLOWLIST_KIND) errors.push(`shared/scan-allowlist.json: invalid kind ${JSON.stringify(doc.kind)}`);
  if (!Array.isArray(doc.entries)) {
    errors.push('shared/scan-allowlist.json: entries must be an array');
    return { entries: [], invalid };
  }
  const entries = [];
  const keys = new Set();
  for (let i = 0; i < doc.entries.length; i++) {
    const e = doc.entries[i];
    const where = `shared/scan-allowlist.json entries[${i}]`;
    const problems = [];
    if (!isPlainObject(e)) {
      problems.push('not an object');
    } else {
      if (!isValidRelPath(e.path)) problems.push('invalid path');
      if (typeof e.rule !== 'string' || !RULE_BY_ID.has(e.rule)) problems.push(`unknown rule ${JSON.stringify(e.rule)}`);
      if (typeof e.fileSha !== 'string' || !SHA40.test(e.fileSha)) problems.push('invalid fileSha (expected 40-hex git blob sha)');
      if (typeof e.reason !== 'string' || e.reason.trim().length < 10) problems.push('reason must be a meaningful sentence (min 10 chars)');
    }
    if (problems.length) {
      const message = `${where}: ${problems.join('; ')}`;
      errors.push(message);
      invalid.push({ index: i, path: isPlainObject(e) ? e.path : undefined, rule: isPlainObject(e) ? e.rule : undefined, message });
      continue;
    }
    const key = `${e.path}|${e.rule}|${e.fileSha}`;
    if (keys.has(key)) {
      const message = `${where}: duplicate allowlist entry for ${e.path} (${e.rule})`;
      errors.push(message);
      invalid.push({ index: i, path: e.path, rule: e.rule, message });
      continue;
    }
    keys.add(key);
    entries.push({ index: i, path: e.path, rule: e.rule, fileSha: e.fileSha, reason: e.reason.trim() });
  }
  return { entries, invalid };
}

export function scanBundle({ root = P.root, allowlistPath = null, strict = false } = {}) {
  const base = resolve(root);
  const errors = [];
  const issues = [];
  const findings = [];
  const reportError = (code, message, extra = {}) => {
    errors.push(message);
    issues.push({ ...extra, code, message });
  };
  const allowPath = allowlistPath ? resolve(allowlistPath) : join(base, 'shared', 'scan-allowlist.json');
  let allowDoc = null;
  if (!existsSync(allowPath)) {
    reportError('allowlist-missing', 'shared/scan-allowlist.json: missing', { path: 'shared/scan-allowlist.json' });
  } else {
    try { allowDoc = JSON.parse(readFileSync(allowPath, 'utf8')); }
    catch { reportError('allowlist-invalid', 'shared/scan-allowlist.json: invalid JSON', { path: 'shared/scan-allowlist.json' }); }
  }
  const { entries: allowEntries, invalid: invalidEntries } = allowDoc
    ? validateAllowlist(allowDoc, errors)
    : { entries: [], invalid: [] };

  const allFiles = [];
  for (const scanRoot of SCAN_ROOTS) walkScanRoot(base, scanRoot, allFiles, findings, reportError);
  for (const abs of allFiles.sort()) {
    const rel = relative(base, abs).split(sep).join('/');
    try { findings.push(...scanFile(abs, rel)); }
    catch (e) {
      const code = e && typeof e.code === 'string' ? e.code : 'ERROR';
      reportError('unreadable-file', `unreadable file: ${rel} (${code})`, { path: rel, code });
    }
  }
  if (allFiles.length === 0 && !findings.some((f) => f.rule === 'symlink')) {
    reportError('no-files', 'no files scanned under knowledge/upstream or knowledge/community');
  }

  findings.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.rule < b.rule ? -1 : a.rule > b.rule ? 1 : 0));
  const used = new Set();
  for (const finding of findings) {
    const match = allowEntries.find((e) => e.path === finding.path && e.rule === finding.rule && e.fileSha === finding.fileSha);
    if (match) {
      finding.allowed = true;
      used.add(match.index);
    } else {
      finding.allowed = false;
    }
  }
  const stale = [];
  for (const e of allowEntries) {
    if (used.has(e.index)) continue;
    const hasFinding = findings.some((f) => f.path === e.path && f.rule === e.rule);
    stale.push({
      path: e.path,
      rule: e.rule,
      fileSha: e.fileSha,
      reason: e.reason,
      staleReason: hasFinding ? 'file-sha-mismatch' : 'no-matching-finding',
    });
  }
  const allowed = findings.filter((f) => f.allowed).length;
  const unresolved = findings.length - allowed;
  const summary = {
    files: allFiles.length + findings.filter((f) => f.rule === 'symlink').length,
    findings: findings.length,
    allowed,
    unresolved,
    staleAllowlist: stale.length,
    invalidAllowlist: invalidEntries.length,
    errors: errors.length,
  };
  const ok = errors.length === 0 && (!strict || (unresolved === 0 && stale.length === 0 && invalidEntries.length === 0));
  return {
    schema: 1,
    kind: SCAN_KIND,
    ok,
    strict: Boolean(strict),
    errors,
    issues,
    findings,
    allowlist: {
      path: 'shared/scan-allowlist.json',
      entries: allowEntries.length,
      used: used.size,
      invalid: invalidEntries,
      stale,
    },
    summary,
  };
}
