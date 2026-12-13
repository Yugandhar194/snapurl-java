import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { getStore } from "@netlify/blobs";
import { get, put } from "@vercel/blob";
import { getStorageProvider } from "../storage-provider";

const localDirectory = path.join(process.cwd(), ".data", "ai-guide");
const storeName = "snapurl-ai-guide";

async function readLocal(name) {
  try {
    return JSON.parse(await readFile(path.join(localDirectory, name), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

async function writeLocal(name, value) {
  await mkdir(localDirectory, { recursive: true });
  await writeFile(path.join(localDirectory, name), JSON.stringify(value, null, 2));
}

export async function readKnowledgeIndex() {
  const provider = getStorageProvider();
  if (provider === "vercel") {
    const blob = await get("snapurl-ai-guide/index.json", { access: "private", useCache: false });
    if (!blob || blob.statusCode !== 200) return null;
    return JSON.parse(await new Response(blob.stream).text());
  }
  if (provider === "netlify") {
    return getStore(storeName).get("index", { type: "json", consistency: "strong" });
  }
  return readLocal("index.json");
}

export async function writeKnowledgeIndex(index) {
  const provider = getStorageProvider();
  if (provider === "vercel") {
    await put("snapurl-ai-guide/index.json", JSON.stringify(index), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
    return;
  }
  if (provider === "netlify") {
    await getStore(storeName).set("index", JSON.stringify(index));
    return;
  }
  await writeLocal("index.json", index);
}

export async function readUnansweredQuestions() {
  const provider = getStorageProvider();
  if (provider === "vercel") {
    const blob = await get("snapurl-ai-guide/unanswered.json", { access: "private", useCache: false });
    if (!blob || blob.statusCode !== 200) return [];
    return JSON.parse(await new Response(blob.stream).text());
  }
  if (provider === "netlify") {
    return (await getStore(storeName).get("unanswered", { type: "json", consistency: "strong" })) || [];
  }
  return (await readLocal("unanswered.json")) || [];
}

export async function writeUnansweredQuestions(items) {
  const provider = getStorageProvider();
  if (provider === "vercel") {
    await put("snapurl-ai-guide/unanswered.json", JSON.stringify(items), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
    return;
  }
  if (provider === "netlify") {
    await getStore(storeName).set("unanswered", JSON.stringify(items));
    return;
  }
  await writeLocal("unanswered.json", items);
}
