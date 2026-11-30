import { normalizePath } from "../paths.mjs";

export function parseJUnit(xml, { root = "" } = {}) {
  const text = String(xml ?? "");
  const cases = [];
  let sawSuite = false;

  for (const match of text.matchAll(/<testsuite\b([^>]*)>([\s\S]*?)<\/testsuite>/g)) {
    sawSuite = true;
    const suiteName = parseAttributes(match[1]).name ?? null;
    cases.push(...parseCases(match[2], suiteName, root));
  }
  if (!sawSuite) cases.push(...parseCases(text, null, root));

  return {
    total: cases.length,
    passed: cases.filter(item => item.status === "passed").length,
    failed: cases.filter(item => item.status === "failed").length,
    skipped: cases.filter(item => item.status === "skipped").length,
    cases
  };
}

function parseCases(block, suiteName, root) {
  const cases = [];
  for (const match of block.matchAll(/<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g)) {
    const attributes = parseAttributes(match[1]);
    const body = match[3] ?? "";
    const failure = body.match(/<(failure|error)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/);
    const skipped = /<skipped\b/.test(body);
    const status = failure ? "failed" : skipped ? "skipped" : "passed";

    let message = null;
    if (failure) {
      const failureAttributes = parseAttributes(failure[2]);
      message = failureAttributes.message ?? textContent(failure[3]) ?? null;
    } else if (skipped) {
      const skippedMatch = body.match(/<skipped\b([^>]*?)(?:\/>|>([\s\S]*?)<\/skipped>)/);
      message = skippedMatch ? parseAttributes(skippedMatch[1]).message ?? textContent(skippedMatch[2]) ?? null : null;
    }

    const decoded = message ? decodeEntities(message).trim() : null;
    const failureText = failure ? textContent(failure[3]) : null;
    const location = extractLocation([decoded, failureText].filter(Boolean).join("\n"), root);

    cases.push({
      name: attributes.name ?? "teste",
      suite: suiteName ?? attributes.classname ?? null,
      status,
      durationMs: Number.isFinite(Number(attributes.time)) ? Number(attributes.time) * 1000 : null,
      message: decoded,
      file: attributes.file ? normalizePath(attributes.file, root) : location?.file ?? null,
      line: Number.isFinite(Number(attributes.line)) && attributes.line ? Number(attributes.line) : location?.line ?? null
    });
  }
  return cases;
}

function extractLocation(message, root) {
  if (!message) return null;
  const match = message.match(/(?:file:\/\/)?((?:[A-Za-z]:)?[^\s"'()]+?\.(?:mjs|cjs|js|ts|tsx|jsx|py|java|kt|go|rs)):(\d+)(?::\d+)?/);
  return match ? { file: normalizePath(match[1], root), line: Number(match[2]) } : null;
}

function parseAttributes(source) {
  const attributes = {};
  for (const match of String(source ?? "").matchAll(/([\w:-]+)="([^"]*)"/g)) {
    attributes[match[1]] = decodeEntities(match[2]);
  }
  return attributes;
}

function textContent(value) {
  return String(value ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || null;
}

function decodeEntities(value) {
  return String(value ?? "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, "&");
}
