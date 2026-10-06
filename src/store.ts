// เก็บประวัติยอดขายรายวัน (ไว้คำนวณ "ยอดขายโต") + ประวัติที่เคยแนะนำไปแล้ว (กันซ้ำ)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './config.ts';
import type { Product } from './types.ts';

const DATA_DIR = path.join(ROOT, 'data');
const FILE = path.join(DATA_DIR, 'history.json');
const KEEP_SNAPSHOTS = 30;

export type History = {
  snapshots: Record<string, { d: string; sales: number }[]>;
  suggested: Record<string, string>; // itemId → วันที่แนะนำล่าสุด
};

export const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' });

export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}

export function loadHistory(): History {
  if (!existsSync(FILE)) return { snapshots: {}, suggested: {} };
  return JSON.parse(readFileSync(FILE, 'utf8')) as History;
}

export function saveHistory(h: History, products: Product[], pickedIds: string[]) {
  const d = today();
  for (const p of products) {
    const list = (h.snapshots[p.itemId] ??= []).filter((s) => s.d !== d);
    list.push({ d, sales: p.sales });
    h.snapshots[p.itemId] = list.slice(-KEEP_SNAPSHOTS);
  }
  for (const id of pickedIds) h.suggested[id] = d;
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(FILE, JSON.stringify(h));
}
