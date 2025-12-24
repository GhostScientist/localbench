Below is a builder-ready spec you can hand to Claude Code. It’s written as a PRD + technical design with clear interfaces, data schema, and MVP scope. (Primary output: publishable dataset. Includes a Best Runtime Detector utility.)

⸻

Project: LocalBench

A local-first, browser-based experiment runner for HF models that exports and publishes reproducible datasets.

0) One-liner

LocalBench lets researchers define a prompt experiment (control vs experiment), run it locally in the browser against multiple HF models using the best available runtime (WebLLM / Transformers.js / etc.), and export/publish the resulting dataset + reproducibility pack.

1) Goals / Non-goals

Goals
	•	Primary output: a clean, HF-ready dataset (JSONL/Parquet optional) + dataset card (README).
	•	Local-first: no server required to run experiments or store results.
	•	Support sequential runs: model-by-model, scenario-by-scenario.
	•	Provide Best Runtime Detector that benchmarks the user’s device and recommends the runtime for a given model family / size.
	•	Delightful “lab bench” UX with progress, failures-as-data, resumability.

Non-goals (MVP)
	•	Parallel multi-model execution.
	•	Large-scale distributed runs.
	•	Full statistical analysis suite (we do basic summaries + spot check only).
	•	Cloud accounts, syncing, or hosted storage.

⸻

2) Personas / Use cases

Persona A: Research engineer
	•	Has a test set of prompts (JSONL/CSV).
	•	Wants to compare control vs experiment prompts across multiple small-ish models locally.
	•	Wants reproducible exports and easy HF publication.

Persona B: Model/tooling researcher
	•	Wants to test browser runtimes on their device and decide: WebGPU vs WASM, WebLLM vs Transformers.js.

⸻

3) Core user flows

Flow 1: Create Experiment → Run → Export
	1.	Create new Experiment Recipe
	2.	Import scenarios (JSONL/CSV) and map fields
	3.	Define prompt templates:
	•	controlPromptTemplate
	•	experimentPromptTemplate
	•	optional systemPromptTemplate
	4.	Choose model set (HF model IDs)
	5.	Choose runtime policy:
	•	Auto (recommended) = Best Runtime Detector chooses runtime per model
	•	Manual override
	6.	Start Run (sequential)
	7.	Review quick summaries + spot checks
	8.	Export “Repro Pack” (zip) + dataset JSONL
	9.	Publish to HF (guided, and optionally push via token)

Flow 2: Best Runtime Detector
	1.	User opens Runtime Lab
	2.	Runs a short benchmark suite:
	•	WebGPU availability + feature checks
	•	Micro-bench on small reference model(s)
	3.	Produces a recommendation matrix:
	•	“For <= 1B params use WebLLM/WebGPU”
	•	“If WebGPU unavailable fall back to Transformers.js WASM”
	4.	Stores results locally and uses them in “Auto runtime” mode.

⸻

4) MVP feature list

4.1 Experiment Recipe Builder
	•	Form sections:
	•	Experiment metadata (name, description, tags)
	•	Scenario import (JSONL/CSV)
	•	Field mapping (input text, optional expected, optional metadata)
	•	Prompt templates (mustache-style {{field}})
	•	Models list (HF IDs + per-model overrides)
	•	Generation params defaults (temp, top_p, max_tokens, seed)
	•	Runtime policy: Auto/Manual, plus per-model runtime override

4.2 Runner Engine (sequential)
	•	Task queue: (model → warmup → each scenario → each arm → replicate)
	•	Stream results to IndexedDB incrementally (checkpoint every row)
	•	Retry policy:
	•	transient load/generate failures: retry N times
	•	persist failure row with status=failed and error_code
	•	“Resume run” if page reloads

4.3 Result Explorer (lightweight)
	•	Run summary:
	•	counts: ok/failed, duration, avg latency
	•	per-model stats
	•	Spot check:
	•	pick scenario → show control vs experiment output diff
	•	filter by failed / slowest / longest outputs
	•	No heavy analysis required in MVP

4.4 Export / Publish
	•	Export JSONL dataset
	•	Export manifest.json (recipe + runtime + environment + hashes)
	•	Export README.md dataset card (generated template)
	•	Export zipped folder:
	•	/data/results.jsonl
	•	/repro/recipe.json
	•	/repro/manifest.json
	•	/README.md
	•	Publish wizard:
	•	step-by-step instructions for huggingface_hub
	•	Optional: if user provides token, push via HF API directly from browser

4.5 Best Runtime Detector (“Runtime Lab”)
	•	Detect:
	•	WebGPU presence
	•	approximate GPU adapter info (where available)
	•	memory heuristics (best-effort)
	•	Benchmark suite:
	•	small reference prompts (fixed)
	•	measure: model load time, first token latency, tokens/sec
	•	Output:
	•	recommended runtime per capability tier
	•	store as local “device profile”
	•	Used by Auto runtime selection.

⸻

5) Data schema (important)

5.1 Recipe (persisted as JSON)

{
  "recipe_version": "1.0",
  "name": "string",
  "description": "string",
  "created_at": "ISO",
  "scenario_source": {
    "type": "jsonl|csv",
    "filename": "string",
    "row_count": 1234,
    "field_map": {
      "id": "id",
      "input": "prompt",
      "expected": "expected",
      "meta": ["topic", "difficulty"]
    }
  },
  "templates": {
    "system": "optional string",
    "control": "string with {{input}}",
    "experiment": "string with {{input}}"
  },
  "arms": ["control", "experiment"],
  "replicates": 1,
  "models": [
    {
      "model_id": "org/model",
      "runtime_override": null,
      "params_override": { "max_tokens": 256 }
    }
  ],
  "gen_defaults": {
    "temperature": 0.7,
    "top_p": 0.9,
    "max_tokens": 256,
    "seed": 42
  },
  "runtime_policy": {
    "mode": "auto|manual",
    "manual_runtime": null
  }
}

5.2 Result row (JSONL line)

Each line is one (scenario × model × arm × replicate).

{
  "run_id": "uuid",
  "recipe_version": "1.0",
  "scenario_id": "string",
  "model_id": "org/model",
  "runtime": { "name": "webllm|transformersjs", "backend": "webgpu|wasm", "version": "string" },
  "arm": "control|experiment",
  "replicate": 0,

  "input": { "text": "..." },
  "rendered": { "system": "...", "prompt": "..." },
  "output": { "text": "...", "finish_reason": "stop|length|error" },

  "timing_ms": { "model_load": 12345, "ttft": 220, "total": 2400 },
  "counts": { "prompt_tokens": 120, "output_tokens": 250, "chars": 1400 },

  "status": "ok|failed",
  "error": { "code": "string", "message": "string" },

  "params": { "temperature": 0.7, "top_p": 0.9, "max_tokens": 256, "seed": 42 },
  "env": { "app_version": "0.1.0", "user_agent": "string", "platform": "string" },

  "hashes": { "prompt_sha256": "hex", "output_sha256": "hex" },
  "meta": { "topic": "optional", "difficulty": "optional" }
}

5.3 Manifest (reproducibility)

{
  "run_id": "uuid",
  "started_at": "ISO",
  "ended_at": "ISO",
  "device_profile_id": "uuid",
  "recipe_hash": "sha256",
  "result_count": 1234,
  "ok_count": 1200,
  "failed_count": 34
}


⸻

6) Runtime architecture (plugin-based)

6.1 Runtime Provider interface (TypeScript)

export type RuntimeName = "webllm" | "transformersjs";

export interface LoadModelSpec {
  modelId: string;
  quantization?: string;
  contextLength?: number;
}

export interface GenerateSpec {
  system?: string;
  prompt: string;
  params: {
    temperature: number;
    top_p: number;
    max_tokens: number;
    seed?: number;
  };
}

export interface GenerateResult {
  text: string;
  finishReason: "stop" | "length" | "error";
  usage?: { promptTokens?: number; outputTokens?: number };
}

export interface RuntimeProvider {
  name: RuntimeName;
  version: string;

  detectCapabilities(): Promise<{
    webgpu: boolean;
    wasm: boolean;
    notes: string[];
  }>;

  canLoad(modelId: string): Promise<boolean>;

  loadModel(spec: LoadModelSpec): Promise<void>;
  unloadModel(): Promise<void>;

  warmup?(): Promise<void>;

  generate(spec: GenerateSpec): Promise<GenerateResult>;
}

6.2 Runtime registry
	•	RuntimeRegistry holds providers and chooses provider for a model.
	•	Auto selection consults:
	•	Device Profile from Runtime Detector
	•	Provider canLoad() and detectCapabilities()

⸻

7) Best Runtime Detector spec

Inputs
	•	Device capabilities
	•	Reference benchmark suite config

Benchmark suite (MVP)
	•	If WebGPU is available:
	•	test WebLLM on a small known model (or a tiny internal fixture)
	•	Always:
	•	test Transformers.js WASM on a small known model
	•	For each: measure
	•	download time (if measurable)
	•	load time
	•	time-to-first-token (TTFT)
	•	tokens/sec on short generation (e.g. 64 tokens)

Output: Device Profile

{
  "device_profile_id": "uuid",
  "created_at": "ISO",
  "capabilities": { "webgpu": true, "wasm": true },
  "benchmarks": [
    { "runtime": "webllm", "backend": "webgpu", "ttft_ms": 180, "tps": 22.5, "load_ms": 9000 },
    { "runtime": "transformersjs", "backend": "wasm", "ttft_ms": 600, "tps": 6.2, "load_ms": 4000 }
  ],
  "recommendation": {
    "default_runtime": "webllm",
    "rules": [
      "Prefer webllm+webgpu when available and tps >= transformersjs by 1.3x",
      "Fallback to transformersjs+wasm if webgpu unavailable or webllm fails canLoad"
    ]
  }
}

How Auto runtime works

For each selected model:
	1.	Check manual override → use it
	2.	Else consult recommendation rules
	3.	Validate with provider.canLoad(modelId)
	4.	If fail → fallback chain

⸻

8) Storage & resilience

Local storage
	•	IndexedDB tables:
	•	recipes
	•	runs
	•	rows (results)
	•	device_profiles
	•	Append-only writing for rows to avoid corruption
	•	Checkpoint after every row (or every N rows configurable)

Resume semantics
	•	runs table stores current cursor:
	•	model index
	•	scenario index
	•	arm
	•	replicate
	•	On load, if active run exists → “Resume” banner

⸻

9) UI spec (MVP screens)

Screen A: Home
	•	Recent experiments
	•	New experiment button
	•	Runtime Lab button

Screen B: Experiment Builder
	•	Stepper UI:
	1.	Scenarios
	2.	Templates
	3.	Models
	4.	Runtime policy
	5.	Review & Run
	•	Validate required fields and show “expected output row count”

Screen C: Run Bench
	•	Progress timeline: Downloading → Loading → Running → Packaging
	•	Grid view: model × scenario progress (mini heatmap)
	•	Live trace:
	•	rendered prompt
	•	streaming output (optional)
	•	timers/counters
	•	Failure panel: list of failures w/ retry status

Screen D: Results
	•	Summary stats
	•	Spot check diff view control vs experiment
	•	Filters: model, failed, slowest

Screen E: Export/Publish
	•	Export buttons:
	•	JSONL
	•	Repro Pack zip
	•	Publish wizard:
	•	“Create HF dataset repo”
	•	“Upload via token” (optional)
	•	“CLI instructions” (always available)

Screen F: Runtime Lab
	•	Run benchmark button
	•	Results: charts/tables
	•	“Use recommendations” toggle

⸻

10) Engineering plan (incremental milestones)

Milestone 1: Skeleton + storage
	•	PWA shell, routing, IndexedDB layer
	•	Recipe creation + save/load
	•	Scenario importer + field mapping

Milestone 2: Runner engine + one runtime provider
	•	Implement provider interface with Transformers.js (WASM first)
	•	Sequential run, results written as rows
	•	Resume run

Milestone 3: Export pack
	•	JSONL export streaming
	•	Zip repro pack + README generator

Milestone 4: Add second provider + Auto runtime
	•	Add WebLLM provider
	•	Runtime registry and selection logic

Milestone 5: Runtime Lab detector
	•	capability detection + benchmark
	•	save device profile
	•	integrate into Auto selection

⸻

11) Acceptance criteria (MVP)
	•	User can import 200+ scenarios and run 2 arms across 2+ models sequentially.
	•	Results persist on refresh and run can resume.
	•	Exported JSONL validates against schema and includes runtime/env metadata.
	•	Repro pack zip contains recipe + manifest + README.
	•	Runtime Lab produces a stored recommendation and Auto uses it.

⸻


Implement LocalBench MVP as a PWA in TypeScript + React.
	•	Use IndexedDB (idb library acceptable) for persistence.
	•	Implement the RuntimeProvider interface with a Transformers.js WASM provider first (mock model loading if needed behind a feature flag).
	•	Build the Runner engine with resumable cursor checkpoints.
	•	Implement JSONL export and repro pack zip export (JSZip ok).
	•	UI: Home, Experiment Builder (stepper), Run Bench, Results, Export.
	•	Keep code modular: /runtime, /runner, /storage, /ui.
	•	Provide a minimal but delightful UI: clear progress, failure-as-data, spot-check diff.
	•	Include unit tests for schema validation and cursor resume logic.
