import { test } from "node:test";
import assert from "node:assert/strict";
import { onRequest } from "../functions/api/[[path]].js";

async function submit(payload, kind = "contact", consent = true) {
  let record;
  const DB = { prepare(sql) {
    return {
      first: () => ({ count: 1 }),
      bind(...values) {
        if (sql.startsWith("INSERT INTO inquiries")) record = values;
        return this;
      },
      run() {},
    };
  } };
  const request = new Request("https://www.jeepinnacle.com/api/inquiries", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, source: "referral", payload, consent }),
  });
  const result = await onRequest({ request, env: { DB } });
  return { status: result.status, record };
}

test("demo accepts an adult number and stores subject and campaign without email", async () => {
  const {status,record} = await submit({subject:"Class 12 Physics",phone:"+44 7700 900123",campaign:"sample"});
  assert.equal(status,201);
  assert.equal(record[3],"referral");
  const saved = JSON.parse(record[2]);
  assert.equal(saved.subject,"Class 12 Physics");
  assert.equal(saved.campaign,"sample");
  assert.equal(saved.email,undefined);
});

test("cached contact forms and newsletters retain email validation", async () => {
  const payload = {phone:"9999999999",email:"demo@example.test",class:"12"};
  assert.equal((await submit(payload)).status,201);
  assert.equal((await submit({email:payload.email},"newsletter")).status,201);
  assert.equal((await submit({},"newsletter")).status,400);
  assert.equal((await submit({...payload,email:"invalid"})).status,400);
});

test("reject invalid phone, missing consent, empty subject and honeypot before saving", async () => {
  const valid = {subject:"JEE Maths",phone:"9999999999"};
  for (const result of [
    await submit(valid,"contact",false),
    await submit({...valid,subject:"  "}),
    await submit({...valid,phone:"------------"}),
    await submit({...valid,"bot-field":"yes"}),
    await submit({...valid,phone:"01234567890123456"}),
  ]) {
    assert.equal(result.status,400);
    assert.equal(result.record,undefined);
  }
});
