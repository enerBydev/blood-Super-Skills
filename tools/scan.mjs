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
    title: 'NUL or control characters',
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
    title: 'Remote download piped to interpreter',
    severity: 'high',
    patterns: [
      /\b(?:curl|wget)\b[^\n]{0,400}?\|\s*(?:sudo\s+)?(?:sh|bash|zsh|dash|fish|python3?|node|perl|ruby)\b/i,
      /\b(?:ba|z|da)?sh\s+<\(\s*(?:curl|wget)\b/i,
      /\b(?:irm|iwr|Invoke-WebRequest|Invoke-RestMethod)\b[^\n]{0,400}?\|\s*(?:iex|Invoke-Expression)\b/i,
      /\b(?:base64\s+(?:-d|--decode)|xxd\s+-r)\b[^\n]{0,200}?\|\s*(?:sh|bash|zsh)\b/i,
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

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function isValidRelPath(p) {
  if (typeof p !== 'string' || p.length === 0 || p.length > 512) return false;
  if (p.includes('\\') || p.includes('\0')) return false;
  if (p.startsWith('/') || /^[A-Za-z]:/.test(p)) return false;
  return !p.split('/').some((part) => part === '' || part === '.' || part === '..');
}

function lineAt(text, index) {
  return text.slice(0, index).split('\n').length;
}

function excerptFor(text, index, matchLength, ruleId) {
  const lineStart = text.lastIndexOf('\n', index - 1) + 1;
  const lineEndRaw = text.indexOf('\n', index);
  const lineEnd = lineEndRaw < 0 ? text.length : lineEndRaw;
  let line = text.slice(lineStart, lineEnd);
  if (ruleId.startsWith('secret-')) {
    line = line.replace(text.slice(index, index + matchLength), '[redacted]');
  }
  line = line.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '?');
  if (line.length > MAX_EXCERPT) {
    const start = Math.max(0, index - lineStart - 40);
    line = `${start > 0 ? '…' : ''}${line.slice(start, start + MAX_EXCERPT)}…`;
  }
  return line;
}

function scanTextRules(text, exempt) {
  const hits = [];
  for (const rule of SCAN_RULES) {
    if (!rule.patterns) continue;
    for (const raw of rule.patterns) {
      const re = new RegExp(raw.source, raw.flags.includes('g') ? raw.flags : `${raw.flags}g`);
      const m = re.exec(text);
      if (!m) continue;
      hits.push({
        rule: rule.id,
        severity: rule.severity,
        line: lineAt(text, m.index),
        excerpt: excerptFor(text, m.index, m[0].length, rule.id),
      });
      break;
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
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c >= 0x80 && c <= 0x9f) {
      return { line: lineAt(text, i), excerpt: `control char U+${c.toString(16).padStart(4, '0')}` };
    }
    if ((c >= 0x200b && c <= 0x200f) || (c >= 0x202a && c <= 0x202e) ||
        (c >= 0x2060 && c <= 0x2064) || (c >= 0x2066 && c <= 0x2069)) {
      return { line: lineAt(text, i), excerpt: `invisible/bidi control U+${c.toString(16).padStart(4, '0')}` };
    }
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
  for (const hit of scanTextRules(text)) push(hit.rule, hit.line, hit.excerpt);
  for (const f of findings) { f.fileSha = sha; f.path = relPath; }
  return findings;
}

function walkScanRoot(rootAbs, rootDir, out, findings) {
  const dirAbs = join(rootAbs, rootDir);
  let dirStat;
  try { dirStat = lstatSync(dirAbs); } catch { return; }
  if (dirStat.isSymbolicLink()) {
    const rel = rootDir;
    findings.push({ path: rel, rule: 'symlink', severity: 'high', line: 1, excerpt: 'scan root is a symbolic link', fileSha: gitBlobSha(Buffer.alloc(0)) });
    return;
  }
  if (!dirStat.isDirectory()) return;
  const stack = [dirAbs];
  while (stack.length) {
    const cur = stack.pop();
    for (const name of readdirSync(cur).sort()) {
      const abs = join(cur, name);
      const st = lstatSync(abs);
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
  const findings = [];
  const allowPath = allowlistPath ? resolve(allowlistPath) : join(base, 'shared', 'scan-allowlist.json');
  let allowDoc = null;
  if (!existsSync(allowPath)) {
    errors.push('shared/scan-allowlist.json: missing');
  } else {
    try { allowDoc = JSON.parse(readFileSync(allowPath, 'utf8')); }
    catch { errors.push('shared/scan-allowlist.json: invalid JSON'); }
  }
  const { entries: allowEntries, invalid: invalidEntries } = allowDoc
    ? validateAllowlist(allowDoc, errors)
    : { entries: [], invalid: [] };

  const allFiles = [];
  for (const scanRoot of SCAN_ROOTS) walkScanRoot(base, scanRoot, allFiles, findings);
  for (const abs of allFiles.sort()) {
    const rel = relative(base, abs).split(sep).join('/');
    findings.push(...scanFile(abs, rel));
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
  };
  const ok = errors.length === 0 && (!strict || (unresolved === 0 && stale.length === 0 && invalidEntries.length === 0));
  return {
    schema: 1,
    kind: SCAN_KIND,
    ok,
    strict: Boolean(strict),
    errors,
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
