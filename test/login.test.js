import { loginSession } from "../login.js";
import { test } from "node:test";
import assert from "node:assert/strict";
const qr = {
  url: "https://passport.bilibili.com/scan?example",
  qrcode_key: "private-key",
};
function response(data, cookies = []) {
  const headers = new Headers();
  for (const pair of cookies)
    headers.append("Set-Cookie", pair + "; Path=/; HttpOnly");
  return Response.json({ code: 0, data }, { headers });
}
test("QR scan, confirmation, server-only session and sign-out", async () => {
  const calls = [],
    responses = [
      response(qr, ["sid=opaque"]),
      response({ code: 86101 }),
      response({ code: 86090 }),
      response({ code: 0, refresh_token: "private" }, [
        "SESSDATA=fake%2Cvalue",
        "DedeUserID=123",
        "unneeded=private",
      ]),
    ];
  const login = loginSession(async (url, o) => {
    calls.push({ url, o });
    return responses.shift();
  });
  const ticket = await login.begin();
  assert.match(ticket.qr, /^data:image\/png/);
  assert.equal(ticket.qrcode_key, undefined);
  for (const phase of ["waiting", "confirm", "success"])
    assert.deepEqual(await login.poll(ticket.id), { phase });
  assert.equal(calls[1].o.headers.Cookie, "sid=opaque");
  assert.equal(
    login.credentials(),
    "sid=opaque; SESSDATA=fake%2Cvalue; DedeUserID=123",
  );
  assert.deepEqual(login.status(), { loggedIn: true });
  login.clear();
  assert.equal(login.credentials(), "");
});
test("expired or incomplete login never becomes a session", async () => {
  const responses = [
    response(qr),
    response({ code: 86038 }),
    response(qr),
    response({ code: 0 }),
  ];
  const login = loginSession(async () => responses.shift());
  assert.equal((await login.poll((await login.begin()).id)).phase, "expired");
  await assert.rejects(login.poll((await login.begin()).id));
  assert.equal(login.credentials(), "");
});
test("a cancelled login ignores late confirmation", async () => {
  let resolve;
  const login = loginSession((url) =>
    url.endsWith("generate") ? response(qr) : new Promise((r) => (resolve = r)),
  );
  const { id } = await login.begin(),
    poll = login.poll(id);
  login.cancel(id);
  resolve(response({ code: 0 }, ["SESSDATA=fake", "DedeUserID=777"]));
  assert.equal((await poll).phase, "expired");
  assert.equal(login.status().loggedIn, false);
});
