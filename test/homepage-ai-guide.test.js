const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

test("homepage includes the tool channel and AI Guide launcher", () => {
  const html = fs.readFileSync(path.join(root, "public", "legacy", "index.html"), "utf8");
  assert.match(html, /id="toolChannel"/);
  assert.doesNotMatch(html, /toolChannelPrev|toolChannelNext/);
  assert.doesNotMatch(html, /id="clearToolSearch"/);
  assert.match(html, /SnapTalk/);
  assert.match(html, /Image2Link/);
  assert.match(html, /QR Generator/);
  assert.match(html, /id="aiGuideLauncher"/);
  assert.match(html, /\/ai-guide\.js/);
});

test("SnapTalk and Image2Link are in Advanced Tools and absent from Useful Tools", () => {
  const html = fs.readFileSync(path.join(root, "public", "legacy", "index.html"), "utf8");
  const usefulStart = html.indexOf('id="tools"');
  const usefulEnd = html.indexOf('id="advanced-tools"', usefulStart);
  const advancedStart = html.indexOf('id="advanced-tools"');
  const usefulHtml = html.slice(usefulStart, usefulEnd);
  const advancedHtml = html.slice(advancedStart);

  assert.doesNotMatch(usefulHtml, /data-tool-page="\/tools\/live-rooms"/);
  assert.doesNotMatch(usefulHtml, /data-tool-page="\/tools\/image-host"/);
  assert.match(advancedHtml, /data-tool-page="\/tools\/live-rooms"/);
  assert.match(advancedHtml, /data-tool-page="\/tools\/image-host"/);
});

test("AI Guide public assets exist", () => {
  assert.ok(fs.statSync(path.join(root, "public", "ai-guide.css")).isFile());
  assert.ok(fs.statSync(path.join(root, "public", "ai-guide.js")).isFile());
});

test("AI Guide API routes exist", () => {
  for (const route of ["chat", "sync", "unanswered", "webhook"]) {
    assert.ok(fs.statSync(path.join(root, "app", "api", "ai-guide", route, "route.js")).isFile());
  }
});
