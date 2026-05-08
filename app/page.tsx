"use client";

import { useRef, useState } from "react";
import { Check, Copy, Upload } from "lucide-react";
import Papa from "papaparse";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const MAX_PROSPECTS = 20;

type InputMode = "paste" | "csv";

interface Prospect {
  name: string;
  company: string;
  context: string;
}

interface OpenerResult {
  name: string;
  company: string;
  opener: string;
}

interface GenerateResponse {
  openers: Array<{ name: string; opener: string }>;
  error?: string;
}

interface Toast {
  id: number;
  message: string;
}

function parseProspects(raw: string): Prospect[] {
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line) => {
      const parts = line.split("|").map((p) => p.trim());
      const name = parts[0] ?? "";
      const company = parts[1] ?? "";
      const context = parts.slice(2).join(" | ").trim() || company;
      if (!name || !company) return [];
      return [{ name, company, context }];
    });
}

function parseCsvFile(file: File): Promise<Prospect[]> {
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim().toLowerCase(),
      complete(results) {
        const prospects: Prospect[] = [];
        for (const row of results.data) {
          const name = (row["name"] ?? "").trim();
          const company = (row["company"] ?? "").trim();
          const context = (row["context"] ?? "").trim() || company;
          if (name && company) prospects.push({ name, company, context });
        }
        if (prospects.length === 0) {
          reject(
            new Error(
              "No valid rows found. CSV must have name and company columns."
            )
          );
        } else {
          resolve(prospects);
        }
      },
      error(err) {
        reject(new Error(err.message));
      },
    });
  });
}

export default function Page() {
  const [product, setProduct] = useState("");
  const [inputMode, setInputMode] = useState<InputMode>("paste");
  const [prospects, setProspects] = useState("");
  const [csvProspects, setCsvProspects] = useState<Prospect[]>([]);
  const [csvFileName, setCsvFileName] = useState("");
  const [csvError, setCsvError] = useState("");
  const [results, setResults] = useState<OpenerResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function showToast(message: string) {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message }]);
    setTimeout(
      () => setToasts((prev) => prev.filter((t) => t.id !== id)),
      2500
    );
  }

  async function handleCopy(text: string, index: number) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      showToast("Copied to clipboard");
      setTimeout(
        () => setCopiedIndex((prev) => (prev === index ? null : prev)),
        2000
      );
    } catch {
      // clipboard unavailable — silently ignore
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvError("");
    setCsvProspects([]);
    setCsvFileName(file.name);
    try {
      const parsed = await parseCsvFile(file);
      setCsvProspects(parsed);
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : "Failed to parse CSV.");
      setCsvFileName("");
    }
    e.target.value = "";
  }

  async function handleGenerate() {
    setError("");
    setResults([]);

    const parsed =
      inputMode === "csv" ? csvProspects : parseProspects(prospects);

    if (parsed.length === 0) {
      setError(
        inputMode === "csv"
          ? "No valid prospects loaded. Upload a CSV with name and company columns."
          : "No valid prospects found. Each line must follow the format: Name | Company | Context"
      );
      return;
    }

    if (parsed.length > MAX_PROSPECTS) {
      setError(
        `Too many prospects. Please limit your list to ${MAX_PROSPECTS} at a time (you have ${parsed.length}).`
      );
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productDescription: product.trim(),
          prospects: parsed,
        }),
      });

      const data: GenerateResponse = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? `Request failed (${res.status})`);
      }

      const companyMap = new Map(parsed.map((p) => [p.name, p.company]));
      const openers: OpenerResult[] = (data.openers ?? []).map((o) => ({
        name: o.name,
        company: companyMap.get(o.name) ?? "",
        opener: o.opener,
      }));

      setResults(openers);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setIsLoading(false);
    }
  }

  const pasteReady = inputMode === "paste" && prospects.trim().length > 0;
  const csvReady = inputMode === "csv" && csvProspects.length > 0;
  const canGenerate = product.trim().length > 0 && (pasteReady || csvReady);

  return (
    <>
      <div className="min-h-screen flex flex-col">
        <div className="mx-auto w-full max-w-2xl flex-1 px-4 sm:px-6">

          {/* Hero */}
          <header className="py-16 text-center sm:py-24">
            {/* Badge */}
            <div
              className="animate-in fade-in slide-in-from-bottom-2 mb-7 inline-flex items-center gap-2 rounded-full border border-border bg-card/60 px-3.5 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur-sm"
              style={{ animationDuration: "500ms", animationFillMode: "both" }}
            >
              <span className="relative flex size-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-green-500" />
              </span>
              Cold Email Personalizer
            </div>

            {/* Tagline */}
            <h1
              className="animate-in fade-in slide-in-from-bottom-3 text-balance text-4xl font-bold tracking-tight sm:text-5xl lg:text-[3.5rem]"
              style={{ animationDelay: "100ms", animationDuration: "600ms", animationFillMode: "both" }}
            >
              Personalize 20 cold emails
              <br className="hidden sm:block" />
              {" "}in{" "}
              <span className="bg-gradient-to-r from-white via-blue-100 to-indigo-300 bg-clip-text text-transparent">
                30 seconds
              </span>
            </h1>

            {/* Subtitle */}
            <p
              className="animate-in fade-in slide-in-from-bottom-3 mx-auto mt-5 max-w-xs text-sm text-muted-foreground sm:max-w-sm sm:text-base"
              style={{ animationDelay: "220ms", animationDuration: "600ms", animationFillMode: "both" }}
            >
              Stop sending{" "}
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                {'Hi {{firstName}}'}
              </code>{" "}
              templates. Generate emails that actually get replies.
            </p>
          </header>

          {/* Tool */}
          <div className="pb-16 sm:pb-20">

          {/* Input form */}
          <div className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="product">About your product/service</Label>
              <Textarea
                id="product"
                placeholder="I sell a tool that helps SaaS companies reduce churn by 20%..."
                className="min-h-[96px] resize-none"
                value={product}
                onChange={(e) => setProduct(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              {/* Mode toggle */}
              <div className="flex items-center justify-between">
                <Label>
                  Prospects
                  <span className="ml-1.5 font-normal text-muted-foreground">
                    (max {MAX_PROSPECTS})
                  </span>
                </Label>
                <div className="flex rounded-lg bg-muted p-0.5 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setInputMode("paste")}
                    className={`rounded-md px-3 py-1.5 transition-colors ${
                      inputMode === "paste"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Paste
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputMode("csv")}
                    className={`rounded-md px-3 py-1.5 transition-colors ${
                      inputMode === "csv"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Upload CSV
                  </button>
                </div>
              </div>

              {inputMode === "paste" ? (
                <Textarea
                  id="prospects"
                  placeholder="Name | Company | LinkedIn URL or context, one per line"
                  className="min-h-[128px] resize-none font-mono text-[13px] leading-relaxed"
                  value={prospects}
                  onChange={(e) => setProspects(e.target.value)}
                />
              ) : (
                <div className="space-y-3">
                  {/* File drop zone */}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full flex-col items-center gap-2 rounded-lg border border-dashed border-border bg-muted/30 px-4 py-8 text-sm text-muted-foreground transition-colors hover:border-foreground/30 hover:bg-muted/50 active:bg-muted/60"
                  >
                    <Upload className="size-5" />
                    {csvFileName ? (
                      <span className="font-medium text-foreground">
                        {csvFileName}
                      </span>
                    ) : (
                      <span>Tap to upload a CSV file</span>
                    )}
                    <span className="text-xs">Columns: name, company, context</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv"
                    className="hidden"
                    onChange={handleFileChange}
                  />

                  {csvError && (
                    <p className="text-sm text-destructive">{csvError}</p>
                  )}

                  {/* Preview table */}
                  {csvProspects.length > 0 && (
                    <div className="overflow-hidden rounded-lg border border-border">
                      <div className="max-h-48 overflow-auto">
                        <table className="w-full min-w-[480px] text-xs">
                          <thead className="sticky top-0 bg-muted">
                            <tr>
                              <th className="px-3 py-2 text-left font-medium text-muted-foreground">
                                Name
                              </th>
                              <th className="px-3 py-2 text-left font-medium text-muted-foreground">
                                Company
                              </th>
                              <th className="px-3 py-2 text-left font-medium text-muted-foreground">
                                Context
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {csvProspects.map((p, i) => (
                              <tr key={i} className="bg-background">
                                <td className="px-3 py-2 text-foreground">
                                  {p.name}
                                </td>
                                <td className="px-3 py-2 text-muted-foreground">
                                  {p.company}
                                </td>
                                <td className="max-w-[200px] truncate px-3 py-2 text-muted-foreground">
                                  {p.context}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="border-t border-border bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground">
                        {csvProspects.length} prospect
                        {csvProspects.length !== 1 ? "s" : ""} loaded
                        {csvProspects.length > MAX_PROSPECTS && (
                          <span className="ml-2 text-destructive">
                            · exceeds {MAX_PROSPECTS} limit
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <Button
                size="lg"
                className="w-full sm:w-48"
                onClick={handleGenerate}
                disabled={isLoading || !canGenerate}
              >
                {isLoading ? "Generating..." : "Generate Openers"}
              </Button>

              {error && <p className="text-sm text-destructive">{error}</p>}
            </div>
          </div>

          {/* Results */}
          {results.length > 0 && (
            <section className="mt-12 space-y-4">
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                Generated Openers
              </p>
              {results.map((result, i) => (
                <Card key={i}>
                  <CardHeader>
                    <CardTitle>
                      {result.name}
                      {result.company && (
                        <>
                          <span className="mx-1.5 font-normal text-muted-foreground">
                            ·
                          </span>
                          <span className="font-normal text-muted-foreground">
                            {result.company}
                          </span>
                        </>
                      )}
                    </CardTitle>
                    <CardAction>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleCopy(result.opener, i)}
                        aria-label="Copy opener"
                      >
                        {copiedIndex === i ? (
                          <Check className="size-4 text-green-500" />
                        ) : (
                          <Copy className="size-4" />
                        )}
                        <span className="ml-1.5 text-xs">
                          {copiedIndex === i ? "Copied" : "Copy"}
                        </span>
                      </Button>
                    </CardAction>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm leading-relaxed text-foreground">
                      {result.opener}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </section>
          )}
          </div>
        </div>

        {/* Footer */}
        <footer className="border-t border-border py-6 text-center text-xs text-muted-foreground">
          Built with{" "}
          <span className="font-medium text-foreground">Next.js</span> and{" "}
          <span className="font-medium text-foreground">Claude</span>
          <span className="mx-2">·</span>
          <span className="font-medium text-foreground">Rahul Bhattacharya</span>
        </footer>
      </div>

      {/* Toast notifications */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2 sm:bottom-6 sm:left-auto sm:right-6 sm:translate-x-0 sm:items-end"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="animate-in slide-in-from-bottom-3 fade-in duration-200 rounded-lg bg-foreground px-4 py-2.5 text-sm font-medium text-background shadow-lg"
          >
            {toast.message}
          </div>
        ))}
      </div>
    </>
  );
}
