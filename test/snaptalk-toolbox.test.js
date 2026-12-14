const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");

test("SnapTalk room rename is creator-token protected", () => {
  const create = fs.readFileSync(path.join(root, "app/api/snaptalk/rooms/route.js"), "utf8");
  const rename = fs.readFileSync(path.join(root, "app/api/snaptalk/rooms/rename/route.js"), "utf8");
  const page = fs.readFileSync(path.join(root, "public/legacy/tools/live-rooms.html"), "utf8");
  assert.match(create, /ownerTokenHash/);
  assert.match(create, /ownerToken/);
  assert.match(rename, /timingSafeEqual/);
  assert.match(rename, /ownerTokenHash/);
  assert.match(rename, /allowOverwrite:\s*false/);
  assert.match(page, /changeRoomUrl/);
  assert.match(page, /snaptalk:room-owner:/);
  assert.match(page, /api\/snaptalk\/rooms\/rename/);
});

test("developer toolbox route and homepage discovery are wired", () => {
  const routes = fs.readFileSync(path.join(root, "app/tools/[slug]/page.js"), "utf8");
  const home = fs.readFileSync(path.join(root, "public/legacy/index.html"), "utf8");
  const homeScript = fs.readFileSync(path.join(root, "public/legacy/toolbox-home.js"), "utf8");
  const toolbox = fs.readFileSync(path.join(root, "public/legacy/tools/developer-toolbox.html"), "utf8");
  assert.match(routes, /"developer-toolbox"/);
  assert.match(home, /toolbox-home\.js/);
  assert.match(homeScript, /Search 50\+ tools/);
  assert.match(homeScript, /Recently used/);
  assert.match(toolbox, /JSON Formatter &amp; Validator/);
  assert.match(toolbox, /HTTP \/ API Request Tester/);
  assert.match(toolbox, /Mermaid Diagram Studio/);
  assert.match(toolbox, /Mock API Data Generator/);
});
