import fs from "node:fs";
import path from "node:path";
import type { PipelineTelemetry, PropertyCluster } from "./types";

export interface IndexedDataset {
  telemetry: PipelineTelemetry;
  clusters: PropertyCluster[];
}

export interface EvalReport {
  runAt: string;
  intentEval: {
    totalCases: number;
    passedCases: number;
    accuracyPercent: number;
    avgLatencyMs: number;
    cases: {
      query: string;
      passed: boolean;
      expectedSummary: string;
      actualSummary: string;
      failures: string[];
    }[];
  };
  dedupEval: {
    totalPairs: number;
    precision: number;
    recall: number;
    f1: number;
    cases: {
      label: string;
      expectedMatch: boolean;
      predictedMatch: boolean;
      confidence: number;
      passed: boolean;
    }[];
  };
  pricingEval: {
    totalCases: number;
    passedCases: number;
    accuracyPercent: number;
  };
}

let cachedDataset: IndexedDataset | null = null;
let cachedEval: EvalReport | null = null;

export function getIndexedDataset(): IndexedDataset {
  if (cachedDataset) return cachedDataset;
  const filePath = path.join(process.cwd(), "data", "index.json");
  const raw = fs.readFileSync(filePath, "utf-8");
  cachedDataset = JSON.parse(raw) as IndexedDataset;
  return cachedDataset;
}

export function getEvalReport(): EvalReport | null {
  if (cachedEval) return cachedEval;
  const filePath = path.join(process.cwd(), "data", "eval_report.json");
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, "utf-8");
  cachedEval = JSON.parse(raw) as EvalReport;
  return cachedEval;
}
