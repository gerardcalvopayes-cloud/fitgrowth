import assert from "node:assert/strict";
import test from "node:test";
import { readBytes, readJson } from "../lib/shared/http.ts";

test("el lector JSON valida el formato y conserva los caracteres UTF-8", async () => {
  const request = new Request("https://fitgrowth.test", {method:"POST",headers:{"Content-Type":"application/json; charset=utf-8"},body:'{"name":"José"}'});
  assert.deepEqual(await readJson(request,100),{name:"José"});
  const plain = new Request("https://fitgrowth.test", {method:"POST",body:'{"name":"José"}'});
  await assert.rejects(readJson(plain,100),/Unsupported/);
});

test("el límite se aplica a los bytes reales incluso sin cabecera de tamaño", async () => {
  const oversized = new Request("https://fitgrowth.test", {method:"POST",body:"ááá"});
  await assert.rejects(readBytes(oversized,5),/large/);
  const incorrect = new Request("https://fitgrowth.test", {method:"POST",headers:{"Content-Length":"1"},body:"123"});
  await assert.rejects(readBytes(incorrect,10),/mismatch/);
  const file = new Request("https://fitgrowth.test", {method:"POST",body:new Uint8Array([0,5,255])});
  assert.deepEqual(await readBytes(file,3),new Uint8Array([0,5,255]));
});
