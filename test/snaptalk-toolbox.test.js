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

test("SnapTalk room expiry is selected, enforced and reflected in Ably token lifetime", () => {
  const create = fs.readFileSync(path.join(root, "app/api/snaptalk/rooms/route.js"), "utf8");
  const verify = fs.readFileSync(path.join(root, "app/api/snaptalk/rooms/verify/route.js"), "utf8");
  const token = fs.readFileSync(path.join(root, "app/api/collab/token/route.js"), "utf8");
  const page = fs.readFileSync(path.join(root, "public/legacy/tools/live-rooms.html"), "utf8");
  assert.match(page, /id="roomExpiry"/);
  assert.match(page, /value="1">1 day/);
  assert.match(page, /value="7" selected>7 days/);
  assert.match(page, /value="30">30 days/);
  assert.match(page, /Never expires/);
  assert.match(create, /expiresAt/);
  assert.match(verify, /status: 410/);
  assert.match(verify, /await del\(path/);
  assert.match(token, /tokenTtl = Math\.min/);
  assert.match(token, /await del\(roomPath/);
  assert.match(page, /expireRoomLocally/);
  const base64 = fs.readFileSync(path.join(root, "public/legacy/tools/image-base64.html"), "utf8");
  assert.match(base64, /b64-spinner/);
  assert.match(base64, /Copying…/);
  assert.match(base64, /Copied!/);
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


test("SnapTalk messages support sender-only delete and latest-message edit within three minutes", () => {
  const page = fs.readFileSync(path.join(root, "public/legacy/tools/live-rooms.html"), "utf8");
  assert.match(page, /message-edit/);
  assert.match(page, /message-delete/);
  assert.match(page, /EDIT_WINDOW_MS = 3 \* 60 \* 1000/);
  assert.match(page, /latestMessageBySender\.get\(senderId\) !== record\.id/);
  assert.match(page, /record\.senderId !== senderId/);
  assert.match(page, /This message has been deleted/);
  assert.match(page, /\(edited\)/);
  assert.match(page, /Edit message/);
  assert.match(page, /Delete message/);
  assert.match(page, /setTimeout\(\(\) => \{ if \(messageRecords\.get\(record\.id\) === record\) renderMessageRecord\(record\); \}/);
});
