# S8 — AI Architecture, Dataset Research and Model Feasibility Study

Status: **Revision 9 (2026-12-14), research only, waiting for owner approval.** Nothing was downloaded, installed, trained or implemented. No code, lockfile, migration, ERD, contract or shared package changed.
**This study holds no decision status.** Every decision and its status (Approved / Pending Approval / Proposed / Blocked) is in `docs/plans/S8.md` §7, the single register. Where this study says "recommended" or "proposed", the register gives the status. Approved so far: dataset-driven ML (Q2), strict split (Q3), Whisper evaluation (Q4), and **only the minimum gold size of 600 (GP-0)**. The other gold requirements (GP-1..GP-10) are Pending Approval, each separately.
Companion: `docs/plans/S8.md` (plan rev. 10). Track B: `docs/plans/S8-mobile.md`.

> **Superseded data plan (owner decisions 2026-12-15/16):** the human-annotation route in this study (elicited contributors, annotators, double annotation and adjudication, the human gold set, G-D5 "no synthetic data", GP-0's "human-annotated" gold) is **superseded** by the approved synthetic-data decision in `docs/plans/S8b-synth.md`: Claude-generated messages from seeded scenario cards, blind LLM verification, all 14 governorates, splits 3,000 / 500 / ≥ 600 and no external participants. The sections below are kept as the record of the earlier proposal; where they conflict with `S8b-synth.md` or the S8 register, those win. The severity rubric (§5.8) stays in force with the owner decisions recorded there.

Evidence labels used throughout:
- **[V]** verified from the primary source (dataset card, model card, paper text, API metadata) on 2026-12-11/12. Source in §11.
- **[P]** published third-party measurement (not on our hardware).
- **[E]** estimate or assumption. Must be measured before it is relied on.
- **[?]** not stated by any source read. Must be checked before use.

---

## 1. Executive summary

1. **No existing dataset matches Istigaba's task.** No public corpus has Syrian Arabic incident reports labeled with our 12 FR-008 report types and our 4 severity levels. The Arabic crisis corpora (Kawarith, the 2019 flood corpus) label *tweet information types* or *relevance* in Gulf/Egyptian/Jordanian/Lebanese events, publish tweet IDs only, and are non-commercial or research-only. The Syrian text corpora (Nâbra, Levanti, Shami) are dialect resources without task labels. **A project-specific, human-annotated Syrian Arabic dataset is required.** Public corpora can only support it: lexicon and normalization work, dialect-robustness checks, and candidate sentences for relabeling where the license allows.
2. **Recommended classification model: a fine-tuned Arabic BERT-base encoder, with CAMeLBERT-Mix as the primary candidate.** It is Apache-2.0 [V], pretrained on MSA + dialectal + classical Arabic [V], and its authors report that pretraining variant proximity matters more than size [V]. The comparison covers **4 model families and 6 checkpoints** (§4.1): CAMeLBERT (Mix, DA), MARBERT (MARBERTv2; research-only checkpoints, commercial use needs the authors' permission [V]), AraBERT (v0.2-Twitter-base as the dialect candidate, v0.2-base as an MSA reference; no license stated anywhere we could read [?]) and XLM-R (base, MIT, multilingual baseline). Research evaluation and production use have separate license requirements, and nothing is downloaded without its own approval. The final choice is made on dev-set macro-F1 among license-verified checkpoints. A license-clear model wins ties.
3. **Three ML outputs: incident type (12 FR-008 types, C1), severity (4 levels) and location span (token tagging, C5).** A shared encoder with three heads is compared on dev against task-specific models (G-D1). Description is safe text cleanup of the citizen's own words (S8.md A-4). Each output abstains (returns `null`) below a threshold tuned **on the dev set only** (C6, H5). Rules are used only for normalization, validation and gazetteer checks of the location span, never as the classifier.
4. **Full fine-tuning fits the RTX 4050.** BERT-base is about 110–163M parameters [V]. With fp16, sequence length 128 and batch 16–32 it fits in 6 GB [E]. LoRA is not needed at this size. The fine-tuned model is exported to **ONNX** and served with `onnxruntime`, which `faster-whisper` already depends on [V]. Production inference therefore needs **no PyTorch**. PyTorch lives only in a separate, local training environment.
5. **Training data: measured with a learning curve, not assumed.** The working target is about 300–400 human-labeled training examples per type class (≈4,000–5,000 total), collected in waves of 1k → 2k → 4k. Collection stops when dev macro-F1 plateaus. Dev set: ≈800. **Gold test set: at least 600 independently human-annotated examples (GP-0, Approved 2026-12-13);** double annotation, adjudication, composition quotas and the collection protocol are separate proposals (GP-1..GP-10, Pending Approval, §5.10). With 200 the 95 % confidence interval on an 85 % accuracy is ±4.9 points and per-class metrics rest on ~17 examples per class (§5.5). No synthetic data in the initial dataset (G-D5).
6. **Speech-to-text: faster-whisper, benchmark `large-v3-turbo` and `large-v3`.** On the Open Universal Arabic ASR Leaderboard paper, turbo is **worse than large-v3 on Arabic**: average WER 33.30 vs 29.87, and Common Voice 25.73 vs 17.83 [P]. Turbo is faster and needs half the memory (1.52 vs 2.88 GB model memory on an A100 [P]). No published Syrian-specific WER exists. Both are measured on our own gold speech set before choosing. Whisper fine-tuning is decided only after measurement. If it is needed, it should run on a rented GPU, not the 6 GB laptop [E].
7. **SYRA (116.5 h Syrian speech [V])** is the most relevant speech corpus found. Its custom license allows academic research, evaluation and ASR development, forbids re-hosting, and leaves models trained on it legally uncertain [V]. Its transcription method, speakers and regions are not stated [?]. Use it as a **development** set (and possibly for fine-tuning, with legal caution). It is **not** suitable as the gold test set, because it is not independent, its provenance is unverified and its transcripts are unverified.
8. **Architecture is unchanged at the boundaries.** The Laravel API, OpenAPI contract, DB-facing logic and both apps see the same six operations. The ai-service keeps `/transcribe` and `/extract` behind `Transcriber` and `IncidentExtractor` interfaces with **independent versions (`stt_model_version`, `nlp_model_version`)**. Until the classification gold, speech gold and latency gates pass and the owner approves activation, the AI operations return the contract's 503 `ai_component_unavailable` → manual report fallback (D-17, G-D10). **No rule-based placeholder ever serves citizens.**
9. **Project conflicts C1–C7** (§10) now have recommended resolutions following the owner's 2026-12-13 direction; their status is in the register. Two new findings: the current AI timeout rule (90 s + 30 s × 2) can't meet NFR-003's 2 minutes (new budget in S8.md §3.6), and for voice drafts the confirmed description operators see is derived from the transcript (privacy note, S8.md R-13).

---

## 2. Project facts this study is bound to

| Fact | Source |
|---|---|
| Report types: **12 manual types** in 4 categories (civil emergencies: حريق، تسرب غاز، انهيار، فيضان; traffic: حادث مروري; security: سرقة، نشاط مشبوه، تحرش، ابتزاز، مفقود; health: حالة صحية طارئة، خطر صحي) + SOS (excluded from manual/AI, D-25) | SRS FR-008, `ReportTypeSeeder` |
| Severity: `low`, `medium`, `high`, `critical` (`severity_level` enum). **No approved definition of each level exists** | ERD, SRS FR-015 ("الخطورة التقديرية") |
| FR-015 extracts: type, estimated severity, location description, incident description | SRS |
| FR-014: when transcription fails, manual reporting is offered | SRS; contract 503 + `fallback: manual_report` |
| NFR-005: ≥ 85 % accuracy extracting data from local-dialect phrases, **measured on a test set defined in advance in the test plan** | SRS |
| NFR-003: a complete voice report in < 2 minutes | SRS |
| H2/H3/H5/H6, NFR-014/015: no audio persisted, no identity to AI, low confidence → null, Laravel maps label → `report_types.id`, no bodies logged | root CLAUDE.md |
| Admins can add, rename and deactivate report types (FR-036) | SRS, S2 |
| `ai_extractions` has no confidence column and no `model_version` column | ERD |
| Contract (`AiDraft`) exposes no confidence and no model information to citizens | openapi.yaml |
| ai-service: loopback only, `X-Internal-Key`, allowlist logger already in place | apps/ai-service |
| Hardware: RTX 4050 Laptop 6 GB VRAM; Ryzen 7 7445HS (6 cores / 12 threads); 15.2 GB RAM; **28.2 GB free on C:**, no other drive | measured 2026-12-12 |

---

## 3. Dataset inventory

### 3.1 Text (classification / extraction)

| Dataset | Language / dialect | Examples (verified) | Task | Labels | License | Recommendation |
|---|---|---|---|---|---|---|
| **Nâbra** (Nayouf, Hammouda, Jarrar, ArabicNLP 2023) | Syrian: Aleppo, Damascus, Deir-ezzur, Hama, Homs, Huran, Latakia, Mardin, Raqqah, Suwayda [V] | 6K sentences, 60,021 tokens [V]. Sources: social media, film/series scripts, song lyrics, proverbs [V] | Morphological annotation | POS, lemma, gloss, features. **No topic/incident/severity labels** [V] | CC BY 4.0 per Currasat portal (search result) [?: portal TLS error, download page not read] | **Support only.** Dialect lexicon and normalization rules, dialect-coverage checks, and a few candidate sentences. Not a training set. Lyrics and proverbs are off-domain |
| **Kawarith** (Alharbi & Lee, WANLP 2021) | Multi-dialect; labeled events: Jordan, Kuwait, Saudi (Hafr Albatin), Egypt (Cairo, "Dragon storms"), Lebanon (Beirut), COVID-19 [V] | 12,446 labeled tweets in 7 events; 1,658,795 unlabeled tweets in 22 events, including "Syria wildfires" (6,160 unique-text messages, **unlabeled**) [V] | Crisis tweet information type (multi-label) | Affected individuals & help; Infrastructure & utilities damage; Caution, preparations & other updates; Emotional support/prayers; Opinions & criticism; Irrelevant. **No severity, no incident type** [V]. Krippendorff α ≈ 0.7, third-coder adjudication [V] | CC BY-NC 4.0 [V]. **Tweet IDs only**, rehydration required [V] | **Unsuitable for direct use.** Labels are a different taxonomy, there's no Syrian labeled data, and rehydrating deleted/protected tweets via today's X API is uncertain [?]. At most, the annotation method is a reference |
| **Crisis Detection from Arabic Tweets** (Alharbi & Lee 2019) | Gulf/Jordan 2018 floods [V] | 4,037 labeled tweets [V] | Flood relevance | On-topic / off-topic; Cohen κ 0.82 relevance [V] | "Available for research purposes" [V]; formal license [?] | **Unsuitable.** Binary flood relevance, non-Syrian, research-only |
| **Levanti** (guymorlan) | Palestinian, Syrian, Lebanese, Jordanian, Egyptian, generic Levantine [V] | ~500K total: **42K real** + **466K synthetic** (Claude Sonnet 3.5) [V]. Syrian count **not stated** [?] | Translation (ar↔en/he) | Dialect tag, `synthesized` flag only [V] | **Conflicting:** card YAML/API = `cc-by-sa-4.0` [V]; a search summary said CC BY-NC 4.0. Real-sentence provenance not stated [?] | **Support only, after the license is confirmed.** Mine *real* (`synthesized = False`), `dialect = Syrian` sentences with emergency vocabulary as relabeling candidates. Share-alike may bind a derived dataset. Never use the synthetic rows as evaluation data |
| **Shami** (Abu Kwaik et al., LREC 2018) | Palestinian, Jordanian, Lebanese, Syrian [V] | Size per dialect [?] | Dialect identification | Dialect only | Apache-2.0 per the Masader catalog [?: repo not opened] | **Support only.** Dialect-robustness checks; possible relabeling candidates |
| MADAR, NADI (dialect ID shared tasks) | Include Damascus/Aleppo (MADAR), Syria (NADI) [?] | [?] | Dialect ID | Dialect only | Registration/agreement-based [?] | **Not needed.** Not relevant to the task labels |
| **Istigaba Syrian Incident Corpus (to build)** | Syrian regions, defined quota | Target: train ≈4–5K, dev ≈800, gold ≥600 (§5) | Type, severity, location span | 12 FR-008 types + abstain marker, 4 severities, LOC spans | Project-owned with contributor consent | **Required.** The primary dataset |

**Conclusion.** No candidate can be used directly. Nâbra, Levanti (real rows) and Shami can feed candidate sentences into relabeling, after license confirmation. Kawarith and the flood corpus are unsuitable. Combining sources is legally possible only if every source's terms are compatible with the project's use: **non-commercial (NC) and share-alike (SA) terms propagate**. Each source stays in its own subset with its license recorded in the manifest, and nothing from an NC/SA source enters the gold test set.

### 3.2 Speech

| Dataset | Dialect | Size (verified) | Transcripts | License | Recommendation |
|---|---|---|---|---|---|
| **SYRA** (Overtech, HF) | Syrian (all rows tagged `syrian`) [V] | 24,653 clips, **116 h 31 m**, single `train` split, 26 Parquet shards ≈ 10.9 GB, clips 1–66.5 s [V] | Present, with tags (`<pause>`, `<hes>`, `<noise>`…). **How produced is not stated** [?]. Speaker IDs mostly blank, regions and sample rate not stated [?]. Preview rows come from a podcast source [V] | **SYRA Research Dataset License v1.0** [V]: academic research, evaluation, benchmarking and ASR development allowed; commercial use needs written permission; **no re-hosting or mirrors**; derived copies remain restricted; models trained on it "may be subject to separate legal considerations"; no warranty on transcripts | **Dev / benchmark set** (stratified sample of 2–5 h, streamed or partially downloaded, never re-hosted). Possible fine-tuning source with legal caution. **Not the gold test set.** Do not download all 10.9 GB onto C: |
| **MASC** (Al-Fetyani et al., IEEE SLT 2023) | Multi-dialect including Syria [P per leaderboard paper] | 1,000 h, 16 kHz, 700+ YouTube channels [V] | Yes (subtitle-derived) [?] | **Conflicting:** HF mirror `cc-by-nc-4.0` [V]; loader script points to CC BY 4.0; IEEE DataPort license field empty [?] | **Secondary dev benchmark** (its clean/noisy test sets), after the license is confirmed on IEEE DataPort |
| **Common Voice (Arabic)** | Mostly read speech; Syrian speakers present but not labeled [P] | [?] | Human-validated read prompts | CC0 per Mozilla [?: not verified this session] | **Sanity benchmark only.** Read speech ≠ emergency calls |
| **LDC Levantine** (QT Sets 4/5, Fisher Levantine, CTS) | Mostly Lebanese/Jordanian/Palestinian; few Syrian speakers [V] | 45–138 h per release [V] | Human transcripts [V] | LDC licence, fees for non-members [V] | **Not recommended** (cost, telephone domain, few Syrians) |
| **Casablanca** (EMNLP 2024) | Algeria, Egypt, UAE, Jordan, Mauritania, Morocco, Palestine, Yemen — **no Syria** [V] | 48 h [V] | Human [V] | CC BY-NC-ND 4.0, research only [V] | **Unsuitable** (no Syrian, no derivatives) |
| Arabic Little STT | Syrian children [P] | 355 utterances, 288 children [P] | [?] | [?] | **Unsuitable** (children's classroom speech) |
| **Istigaba Syrian Speech Gold Set (to build)** | Quota across regions | ≥ 400 utterances, ≥ 40 speakers (§6.2) | Double human transcription + adjudication | Project-owned, recorded with consent | **Required** as the independent ASR gold test |

---

## 4. Model comparison

### 4.1 Text encoders (classification + span tagging)

| Model | Arabic / dialect suitability | Size | License | Fine-tuning (6 GB) | Inference | Recommendation |
|---|---|---|---|---|---|---|
| **CAMeLBERT-Mix** `CAMeL-Lab/bert-base-arabic-camelbert-mix` | MSA + DA + CA, 167 GB / 17.3B words, 30K WordPiece, seq 512 (10 % of steps) [V]. Levantine/Syrian share [?] | ≈440 MB weights [V]; BERT-base ≈110M params [E] | **Apache-2.0** [V] | Full FT, fp16, seq 128, batch 32 [E] | ONNX on CPU: tens of ms per message [E] | **Primary candidate** |
| CAMeLBERT-DA `…-camelbert-da` | DA only, 54 GB / 5.8B words [V] | ≈440 MB [E] | **Apache-2.0** [V] | Same | Same | Candidate (compare with Mix) |
| **MARBERTv2** `UBC-NLP/MARBERTv2` | MARBERT: 1B tweets (DA + MSA), 15.6B tokens, 100K vocab; v2 adds MSA/AraNews, 29B tokens, seq 512 [V] | 163M params [V], 654 MB [V] | **No license tag** [V]; GitHub README: checkpoints "exclusively for research", commercial use by permission [V] | Full FT fits [E] | Same | **Benchmark candidate.** If it wins, owner decides whether research-only is acceptable for the graduation project and what happens after |
| AraBERTv0.2-Twitter-base `aubmindlab/…-twitter` | AraBERTv0.2 corpus + ~60M multi-dialect tweets; **trained at seq 64**, longer input may degrade [V] | 136M params, 541 MB [V] | **Not stated** on card, API or GitHub [V/?] | Fits [E] | Same | **AraBERT candidate (C2).** Download and benchmark only after the license question (U-1) is answered or the owner accepts research-only evaluation; never production without a verified license |
| AraBERTv0.2-base | MSA corpora only (OSCAR, Wikipedia, OSIAN, news) [V] | 136M [V] | Not stated [?] | Fits | Same | MSA reference point for the AraBERT family only (same license condition) |
| XLM-R-base `FacebookAI/xlm-roberta-base` | 100 languages, CommonCrawl 2.5 TB [V]; dialect coverage not stated | ≈0.3B params [V] | **MIT** [V] | Fits with smaller batch [E] | Slower than BERT-base [E] | Multilingual baseline only |
| Generative LLMs (7B+, zero/few-shot or LoRA) | Variable | 7B+ | Varies | QLoRA borderline on 6 GB [E] | Seconds per message on this GPU, GPU needed in production [E] | **Not recommended.** Production cost, latency and hallucinated labels; harder to calibrate abstention |

**Families vs checkpoints (C2 / M-FAM).** The table above lists checkpoints. The owner named five candidates; by family they are:

| Family | Checkpoints evaluated | Role | Research evaluation allowed? | Production allowed? |
|---|---|---|---|---|
| CAMeLBERT (CAMeL Lab) | `bert-base-arabic-camelbert-mix`, `bert-base-arabic-camelbert-da` | Primary candidates | Yes, Apache-2.0 [V] | Yes, Apache-2.0 permits fine-tuned derivatives [V] |
| MARBERT (UBC-NLP) | `MARBERTv2` | Candidate | Yes, "exclusively for research" [V] | **No** without the authors' written permission (U-2) |
| AraBERT (aubmindlab) | `bert-base-arabertv02-twitter` (candidate), `bert-base-arabertv02` (MSA reference) | Candidate + reference | **Not yet**: no license found (U-1). Without stated terms, the default is all rights reserved | **No** until terms are verified |
| XLM-R (Meta) | `xlm-roberta-base` | Multilingual baseline | Yes, MIT [V] | Yes, MIT [V] |

That is **4 families, 6 checkpoints** (5 candidates + 1 reference). **License rule (M-LIC):** before each checkpoint's download (its own G-DL approval), its license must permit *research evaluation*; before a checkpoint can be *selected for production*, its license must permit deploying a fine-tuned derivative.

**Selection rule (G-D2, Proposed):** compare on the **dev** set only. Among production-eligible checkpoints, the best dev macro-F1 wins, and a license-clear one wins ties within 1 point. A research-only checkpoint that wins by more than 1 point triggers the U-2 permission question, not an automatic selection.

**Evidence gaps.** No source reports Syrian-specific downstream accuracy for any of these models. The ranking can only come from our dev set. The Kawarith paper reports that a fine-tuned AraBERT-base did well on crisis tweets even with small task-specific training sets [V], which supports a BERT-base encoder for this task class, not a specific accuracy for ours.

### 4.2 Speech models

| Model | Published Arabic results [P] (Open Universal Arabic ASR Leaderboard, v1 paper; WER %) | Memory [P] (A100) | Weights [V] | License [V] | Recommendation |
|---|---|---|---|---|---|
| **whisper-large-v3** (faster-whisper `Systran/faster-whisper-large-v3`) | Avg 29.87 (CER 13.65); SADA 55.96; Common Voice 18 17.83; MASC clean 24.66; MASC noisy 34.63; MGB-2 16.26 | model 2.88 GB, RTF 0.43 | 3,087 MB | MIT | **Benchmark** (accuracy reference; must test whether fp16 or int8_float16 fits 6 GB) |
| **whisper-large-v3-turbo** (`mobiuslabsgmbh/faster-whisper-large-v3-turbo`, what faster-whisper 1.2.1 maps `large-v3-turbo` to [V]) | Avg 33.30 (CER 15.68); SADA 60.36; CV 25.73; MASC clean 25.51; MASC noisy 37.16; MGB-2 17.75 | model 1.52 GB, RTF 0.31 | 1,618 MB | MIT | **Owner-approved initial candidate.** Faster and lighter, but published Arabic WER is worse than large-v3 |
| whisper-medium | Avg 39.60 | 1.43 GB, RTF 0.23 | 1,528 MB | MIT | CPU-fallback comparison only |
| Newer leaders on the live leaderboard (e.g. Conformer-CTC-large-ar + LM avg 25.71 in the paper; later entries) | Better averages reported [P] | — | — | Varies | **Out of scope for S8** (the owner approved faster-whisper). Recorded as a future option |

No published source reports Syrian-specific WER for any Whisper model, and none reports hallucination rates for Arabic. Both are measured on our gold set (§6).

---

## 5. Classification dataset preparation, training and evaluation

### 5.1 Label design (bound to approved sources)

- **Type (C1): the 12 FR-008 manual types are the only label source.** No other category, no SOS (D-25). Stable slugs owned by the ai-service (Pending Approval):

  | Slug | FR-008 type | Category |
  |---|---|---|
  | `fire` | حريق | الطوارئ المدنية |
  | `gas_leak` | تسرب غاز | الطوارئ المدنية |
  | `collapse` | انهيار | الطوارئ المدنية |
  | `flood` | فيضان | الطوارئ المدنية |
  | `traffic_accident` | حادث مروري | الحوادث المرورية |
  | `theft` | سرقة | البلاغات الأمنية |
  | `suspicious_activity` | نشاط مشبوه | البلاغات الأمنية |
  | `harassment` | تحرش | البلاغات الأمنية |
  | `blackmail` | ابتزاز | البلاغات الأمنية |
  | `missing_person` | مفقود | البلاغات الأمنية |
  | `medical_emergency` | حالة صحية طارئة | المخاطر الصحية |
  | `health_hazard` | خطر صحي | المخاطر الصحية |

  Laravel maps slug → `report_types.id` (H5) through a config map to the seeded names. Unmapped, renamed or deactivated types → `null`, and the citizen picks the type.
- **Abstention:** annotators mark `insufficient` (an incident, but no reliable type) or `not_an_incident` (negated, historical, unrelated). Both form the gold class `no_type`. The model is trained with `no_type` as an extra class. At inference, `no_type` or a top probability below the dev-tuned threshold → `null`.
- **Severity:** `low | medium | high | critical`, plus `insufficient` for annotation. **Rubric v0.4 in §5.8, which requires review before any annotation (C4, SEV-U, SEV-H, SEV-E, SEV-R).**
- **Location (C5): ML span extraction.** Token-level BIO tags for the location phrase the citizen describes ("جنب جامع الروضة بالحمرا"). Output = the span text, or null. A Syrian gazetteer (governorates, cities, major districts) is only an annotation aid and a post-validation check (e.g. flag a span that names no known place for the metrics); it never extracts or overrides the span. **The output is text, not coordinates**: it's never geocoded and never becomes a map marker; the report's map point comes only from the device location sent on confirm (S8.md §3.11, LOC-1).
- **Description:** the citizen's own text after safe cleanup only (trim, whitespace, control characters). No model involved, never truncated (S8.md A-4).
- **New report types (FR-036):** the model cannot predict a type it was not trained on. Adding a type requires new labeled data and a new model version, and this is documented for administrators.

### 5.2 Acquisition

> **Superseded** by the synthetic-data decision (`S8b-synth.md`, owner 2026-12-15/16); kept as the record of the earlier human-annotation proposal.

1. **Elicited reports (primary).** Syrian contributors (students, volunteers) write, in their own dialect, how they would report a given scenario. Scenarios are drawn from a matrix of type × severity × region × phenomenon (negation, history, ambiguity, missing info, spelling, code-switching). Contributors are asked to vary wording and are never shown model output. Each contributor signs a consent form for academic use and agrees not to include real names, phone numbers or addresses of real people.
2. **Relabeled public sentences (secondary).** Real (non-synthetic) Syrian sentences from Nâbra / Levanti / Shami that describe incidents, only after each license is confirmed, kept in a separate subset with the license recorded.
3. **No synthetic data in the initial dataset (G-D5).** Machine-generated sentences are not collected. Any later use (training only, flagged, ablated, never in dev or gold) needs a separate owner approval.
4. **Never:** Istigaba production drafts or reports, which are citizen data (H3, NFR-014, retention rules). Scraped social media without license.

### 5.3 Annotation methodology

> **Superseded** by the synthetic-data decision (`S8b-synth.md`, owner 2026-12-15/16); kept as the record of the earlier human-annotation proposal.

- **Guidelines v1 (to write and get approved):** definition and examples of each of the 12 types and their boundaries (e.g. gas leak vs fire, theft vs suspicious activity, medical emergency vs health hazard); the severity rubric; negation ("ما في حريق" → `not_an_incident`); historical incidents ("السنة الماضية صار حريق" → `not_an_incident` unless it's ongoing); multiple incidents (the primary one plus a note); location-span rules.
- **Severity rubric:** §5.8 (v0.4, review required before annotation).
- **Provenance and consent (G-D4):** every item records contributor ID (pseudonymous), region, collection date, source (`elicited` / public subset), license, consent form version, and annotator IDs.
- **Scope of double annotation:** the **gold** set: every item double-annotated and adjudicated (GP-1, GP-2, Pending Approval). The pilot: every item. **Train/dev** (proposal AN-TD, Pending Approval under G-DATA): single annotation plus a random 20 % double-annotated sample to monitor agreement per wave; a wave whose sample κ falls below target is relabeled.
- **Process (where double annotation applies):** two independent annotators per item (blind to each other and to the model); agreement measured with Cohen's κ (type), **quadratic-weighted κ** (severity, ordinal) and span-level F1 (location); disagreements adjudicated by a third qualified reviewer; final label, both raw labels and the adjudicator's note stored. Targets: κ ≥ 0.80 type, weighted κ ≥ 0.70 severity [E]. If severity agreement is low, the rubric is revised and a fresh batch relabeled. **Human agreement is the practical ceiling for model accuracy.** A pilot batch of 100 items measures it before scale-up.
- **Annotators:** native Syrian speakers from at least 3 regions, trained on the guidelines with a qualification quiz (the Kawarith procedure used a 30-item test with a 70 % pass mark [V]).
- **Tooling (G-D6, Proposed):** Label Studio (`label-studio` 1.23.2 is current) run locally is the preferred candidate, because it supports text classification, span labeling and audio transcription in one tool. It's evaluated against a spreadsheet template on install size, dependency footprint, export format and blind double annotation. **Not installed** until approved. No cloud annotation service with the data.

### 5.4 Cleaning, deduplication, normalization, privacy, versioning

- **Cleaning:** strip URLs, emojis and control characters; keep dialect spelling (no "correction" to MSA).
- **Deduplication:** exact and near-duplicate removal (normalized text + MinHash/Jaccard ≥ 0.8) **across splits**, so no paraphrase of a gold item appears in train or dev.
- **Normalization (model input, same in training and inference):** remove tatweel and diacritics; unify alef forms (أ إ آ → ا); keep ة/ه and ى/ي distinctions in stored data, normalized only in the model input pipeline. Rules are versioned with the model.
- **Privacy:** an automatic scan (phone-number, national-ID and email patterns, a names list) plus manual review. Any personal data → rewrite or drop. Stored only outside git (`AI_DATA_DIR`), never in cloud tools.
- **Versioning:** each split has a manifest (ID, source, license, synthetic flag, annotator IDs, adjudicated label, SHA-256 of the file, guideline version). Data stays outside the repo. **Manifests (hashes and counts, no text) and guidelines are committed.** Dataset version `syr-incident-vMAJOR.MINOR` is referenced by every model version.
- **Splits:** stratified by type × severity × region. **Contributor-disjoint**: no contributor's text appears in more than one split, so the test measures generalization to new people.

### 5.5 Dataset sizes (justified)

> **Superseded** by the synthetic-data decision (`S8b-synth.md`, owner 2026-12-15/16); kept as the record of the earlier human-annotation proposal.

| Split | Size | Justification |
|---|---|---|
| **Train** | Start at ≈1,000 (≈80/type), then ≈2,000, then ≈4,000–5,000 (≈300–400/type), plus abstention and hard cases | 12 type classes + 5 severity classes (with abstain) + spans, with high lexical variation across Syrian regions. BERT-base fine-tuning typically needs hundreds of examples per class for stable macro-F1 [E]. **Learning curve decides:** collection stops when dev macro-F1 gains are < 1 point between waves |
| **Dev** | ≈800 (≥ 40 per type, all severities, ~20 % hard cases) | Enough for hyperparameter selection, threshold calibration and error analysis without overfitting to a tiny set |
| **Gold test** | **≥ 600: Approved (GP-0).** Composition requirements (GP-3..GP-6: ≥ 45 per type, ≥ 60 `no_type`, ≥ 90 per severity level across the typed set, ≥ 25 % hard cases) and the collection protocol (GP-10) are **Pending Approval**; quota arithmetic in §5.10 | n = 200 → 95 % CI ±4.9 pts at p = 0.85, about 17 items per type, so per-class F1 is unusable. n = 600 → ±2.9 pts. n = 800 → ±2.5 pts. A 200-item set is kept as an additional *checkpoint* subset, not the acceptance set |

### 5.6 Training strategy

- **G-D1 comparison:** (a) one shared encoder with three heads (type, severity, location BIO) and a multi-task loss, vs (b) three task-specific fine-tuned models. Chosen on dev metrics per output plus operating cost (memory, latency, versioning). If (b) wins, each model gets its own `nlp` version component.
- Full fine-tuning, fp16, AdamW, lr from {2e-5, 3e-5, 5e-5}, 3–8 epochs with early stopping on dev macro-F1, max sequence 128/256 by the dev length study (64 for AraBERT-Twitter per its card [V]), 3 seeds per configuration (seed variance noted by the Kawarith authors [V]).
- Class imbalance: class-weighted loss or oversampling.
- **Thresholds (C6): tuned on the dev set only.** Temperature scaling, then per-output thresholds chosen from dev risk–coverage curves. CLAUDE.md's 0.60/0.50 are the starting values only; the final values and the dev evidence are recorded in the model manifest. The gold set never influences a threshold.
- Long inputs: sliding windows with aggregation chosen on dev; nothing is truncated (S8.md §3.8).
- Export: ONNX (opset per `optimum` 2.3.1 / `onnxruntime` 1.32.0), with a parity test that ONNX and PyTorch outputs agree within tolerance on the dev set.

### 5.7 Evaluation and NFR-005 acceptance

The SRS wording of NFR-005 stays unchanged: «تحقيق دقة لا تقل عن 85% في استخراج البيانات من عبارات باللهجة المحلية، وتُقاس على مجموعة اختبار تُحدَّد مسبقاً في خطة الاختبار». The interpretation below is recorded in the test plan (`docs/ai-service/test-plan.md`, S8a step A0) **before** any gold run (C3).

**Separate metrics per output (C3).** All are computed on dev for development and on gold only under the frozen-candidate protocol (§5.10). Each headline number gets a Wilson 95 % CI.

| Output | Gold label space | Metrics |
|---|---|---|
| **Incident type** | 12 FR-008 types + `no_type` | Accuracy (13-way, micro, on the pre-registered gold composition, §5.10); balanced accuracy (mean per-class recall over the 13 classes, composition-independent); macro-F1 over the 12 types; per-class precision/recall/F1; 13 × 13 confusion matrix; error analysis of the top confusions (expected: theft ↔ suspicious activity, medical emergency ↔ health hazard, gas leak ↔ fire, harassment ↔ blackmail [E]) |
| **Severity** | 4 levels (items with gold `insufficient` are scored only for abstention) | Accuracy; macro-F1; quadratic-weighted κ against gold; mean absolute error on the 1–4 scale; **under-estimation rate** (predicted lower than gold, the safety-relevant error) and its share for gold `critical`; 4 × 4 confusion matrix |
| **Location** | Span or none | Exact-match accuracy; token-level precision/recall/F1; presence detection P/R (a location was mentioned or not); gazetteer-validation rate (reported only, never part of acceptance) |
| **Abstention** | Per output | Coverage (share of non-null predictions); selective accuracy (accuracy on non-null); false-abstention rate (null when gold has a value); abstention precision (null when gold is `no_type` / `insufficient` / none); risk–coverage curve (dev, used for thresholds) |

**NFR-005 acceptance interpretations (Pending Approval; U-11):**

| Option | Rule on the gold set (n ≥ 600) | Assessment |
|---|---|---|
| **I-1 (recommended)** | Incident-type accuracy ≥ 0.85 over the 13-way label space. A null prediction is correct only when gold is `no_type`. The point estimate is the pass criterion, and the Wilson 95 % CI is always reported. Guardrail: no FR-008 type with recall < 0.60 (each has ≥ 40 gold items). | Measures the field the citizen depends on most and that has objective labels. The guardrail stops a model passing by ignoring rare types |
| I-2 (stricter) | Same as I-1, but the **Wilson lower bound** must be ≥ 0.85 (needs observed accuracy ≈ 0.877 at n = 600) | Statistically safer, but harder to reach with a first model |
| I-3 (broad) | The mean of type accuracy, severity accuracy and location exact-match ≥ 0.85 | Not recommended: severity's ceiling is human agreement (subjective), so the combined target can fail even with an excellent type model |

Under I-1 and I-2, severity, location and abstention have **separate S8b acceptance targets**. They're set after the B1 pilot measures human agreement (U-13). Proposed starting points: severity quadratic-weighted κ ≥ 0.70 and an under-estimation rate on gold `critical` ≤ 10 %; location token-F1 ≥ 0.75 [E]. These are part of the activation gate (G-D10), not of NFR-005.

- **Gold-set discipline:** the frozen-candidate protocol in §5.10 (GP-7, Pending Approval): restricted storage, committed hash, aggregate-only output, run log, **at most 3 runs per gold version**, no gold error inspection. Never used for training, tuning, rule writing, threshold setting or model selection.
- **NFR-005 is never marked satisfied** from training, dev, synthetic or hand-picked results.

### 5.8 Severity annotation rubric v0.5 (owner decisions 2026-12-16: injury and illness scale IS-1..IS-6, SEV-U U-a, SEV-H on, SEV-R R-b, SEV-E, theft levels and U1–U5; **C4 closed by the owner on 2026-12-17**)

**Purpose.** One repeatable way for annotators to assign `low | medium | high | critical` to a citizen's message, so that two annotators with the same text reach the same level. The levels feed the FR-022 priority score and the map, but the operator always decides. **Four levels only**; `insufficient` is an annotation marker meaning "no reliable severity", never a fifth level (the model returns `null` for it). The Priority Matrix (FR-022) is not changed by this rubric.

**Evidence rule.** Use only what the message says. Never use knowledge from outside the text. Kinship words («ابني», «بنتي», «أخي») do **not** establish age.

**Evidence categories (since v0.3):**

| Category | Meaning | Example | Effect |
|---|---|---|---|
| **Stated** | The fact is said explicitly | «في ناس محبوسين جوا» | Can satisfy an anchor |
| **Clearly implied** | A phrase on the fixed list in guidelines v1 | «عم يطلع دم كتير» = heavy bleeding; «مغمى عليه» / «ما عم يرد» = unconscious; «ما قادرين يطلعوا» = trapped | Same as stated |
| **Ambiguous** | A stated fact or phrase that fits **two adjacent** grades | «انصاب إصابة قوية» (moderate or serious?) | Step 8: the higher of the two adjacent levels |
| **Hedged** (SEV-H) | The reporter explicitly says a higher-level condition **may** exist | «خايفين يكون في ناس محبوسين» | Step 8: treated as ambiguity between the anchor level met and the next level → higher (SEV-H, Pending Approval) |
| **Missing** | The text says nothing about the fact, or the reporter says they don't know | «ما بعرف إذا في حدا جوا»; no word about injuries | **Never raises a level.** Satisfies no anchor; the level stays at what the stated evidence supports (or the type default if there are no cues at all) |
| **Conflicting** | Statements that contradict each other, or fit **non-adjacent** grades | «ما حدا تأذى… في واحد مغمى عليه» | `insufficient` |

**Injury scale (used by `traffic_accident`, `medical_emergency`, step 3b, and as a floor for any type when a person's injury is stated):**

| Grade | Severity | Stated or clearly implied evidence |
|---|---|---|
| Life-threatening | `critical` | Not breathing or choking; unconscious / not responding; **heavy bleeding** (spurting, soaking clothes, a pool of blood); trapped with an injury; a death at the scene. Illness: chest pain with collapse, sweating or breathlessness; stroke signs; a seizure that doesn't stop; severe allergic reaction with breathing difficulty; poisoning with drowsiness |
| Serious | `high` | Fracture or suspected fracture («انكسرت», deformity); **cannot stand on or move a limb** (IS-1); head injury while conscious with vomiting, dizziness or confusion; burn **larger than a palm** or on the face (IS-4); bleeding that **continues despite pressure** (IS-5); deep wound; **severe pain** through the fixed phrase list, which includes «وجع ما بينحمل» and «عم يصرّخ من الوجع» (IS-6). Illness: breathing difficulty while still able to talk; high fever in an infant under 1 year, or fever with a stiff neck or rash; fainted and still confused or dizzy |
| Moderate | `medium` | Needs care but stable: a cut **still bleeding a little** or needing stitches (IS-2); sprain or swelling but can bear weight; painful bruises; blistered burn smaller than a palm. Illness: fever or vomiting without danger signs; **fainted briefly and now fully alert** (IS-3); moderate pain; a stable flare of a known illness |
| Minor | `low` | Scratches, small bruises, a small cut **whose bleeding has stopped** (IS-2), a redness-only burn, «جرح بسيط», «خدوش», «رضوض خفيفة». Illness: mild symptoms needing no urgent care |
| **Unspecified** (SEV-U) | `medium` | An injury is stated without any degree («مجروح», «مصاب», «في جرحى»). `medium` is the lowest level the stated fact establishes (someone is hurt and needs care); missing degree never raises it. Consciousness alone («بس عم يحكي») only rules out life-threatening |

**SEV-U: U-a approved by the owner on 2026-12-16.** Options as reviewed: **U-a (approved):** unspecified → `medium`, escalators apply. U-b: unspecified → `high` as a safety policy, with escalators **not** applied to unspecified injuries (an injured child stays `high`). U-c: unspecified → `insufficient` (null; the citizen chooses). U-a follows the evidence-only principle; U-b gives more urgent triage for unclear injuries but makes "injured" alone a `high`; U-c loses information.

**Time terms.**
- *Current*: happening now, or happened or was discovered within the last 24 hours, or still has an ongoing consequence (a person still missing, property still not recovered).
- *Historical*: over, no ongoing consequence, **and** more than 24 hours ago; or framed as a story or question («السنة الماضية…», «بتتذكر لما…»).
- *Resolved*: the message says the incident is over (fire out, leak fixed, person found, offender caught or gone with nothing ongoing).

**Decision order (apply strictly in this order):**

| Step | Rule | Result |
|---|---|---|
| 1 Current-incident check | Negated («ما في شي»), historical, a question or unrelated | type `no_type`, severity `insufficient`. **Stop** |
| 2 Type check | An incident whose type can't be told among the 12 | type `no_type`; severity from the **general definitions** using stated evidence only (no anchors, no defaults), then steps 6 and 8; if no definition is met → `insufficient`. **Stop** |
| 3 Resolved, no harm | Resolved **and** no one hurt | `low`. **Stop** (no escalator, no default). **SEV-R = R-b (approved 2026-12-16):** if substantial property damage is stated (fixed phrase list in guidelines v1, e.g. «احترق البيت كله», «انهار السقف»), the result is `medium` |
| 3b Resolved with harm | Resolved **but** someone hurt | Grade the harm with the **injury scale**, then steps 6 and 8. **Stop** |
| 4 Anchor | The **highest** anchor cell of the type's row met by **stated or clearly implied** evidence. If a person's injury is stated, the base is the higher of the anchor and the injury-scale grade (injury floor) | Evidence-based base level → step 6 |
| 5 No anchor met | (a) The message has **no** cue about people, scale or status → **type default**, then step 8 only (**no escalator on a default**). (b) Cues exist but no anchor fits → base from the **general definitions** → step 6 | Base level |
| 6 Escalator (SEV-E) | At most **one** of E1–E3, only on an **evidence-based** level (steps 2, 3b, 4, 5b), and only if it is **not already part of the matched anchor** | +1 level, capped at `critical` |
| 7 No de-escalation | Containment («تحت السيطرة») is handled only by anchors; "over" only by step 3/3b | — |
| 8 Uncertainty | **Ambiguous** or **hedged** evidence between two adjacent levels → the higher. **Conflicting** or non-adjacent → `insufficient`. **Missing** evidence → no change | Final level |

**Multiple incidents in one message.** The primary incident is the one with the highest severity after steps 1–8. Its type and severity are the labels; the others go in a note.

**General definitions (steps 2 and 5b):**

| Level | Definition |
|---|---|
| `critical` | An immediate threat to life is happening now, or several people are seriously hurt |
| `high` | Serious harm has occurred or is likely soon without fast response; no stated immediate threat to life |
| `medium` | Harm or damage is limited or contained; response needed within hours |
| `low` | No injury and no ongoing danger; minor damage or a hazard to note |

**Escalators (SEV-E):** E1 a child (under 18, stated or clearly implied: «طفل», «ولد صغير», «بنت صغيرة», a stated age), an elderly («ختيار», «حجة»), disabled or pregnant person is the one at risk or hurt; E2 five or more people affected (a stated number ≥ 5, or a group: «كل أهل البناية», «عيلة كاملة»); E3 the situation is stated to be worsening («عم يكبر», «عم ينتشر», «عم تزيد المي»). Escalators never apply to a type default, so missing information is never escalated.

**Per-type anchors and defaults (steps 4 and 5a).** Resolved cases always go through step 3/3b. Injuries are graded with the injury scale above.

| Type | `critical` | `high` | `medium` | `low` | Default (no cues) |
|---|---|---|---|---|---|
| `fire` | People trapped (stated); fire spreading in a building with people **stated** inside; explosion | Fire in/at a building or home | Small or outdoor fire; fire "under control" but still burning; car fire with no one inside | Smoke/smell only, no flames seen | `high` |
| `gas_leak` | Leak with fire or explosion; people collapsed | Strong smell or hissing inside a building | Smell outdoors / at a street point | Faint smell, unsure, nobody unwell | `high` |
| `collapse` | People under rubble (stated) | Partial collapse of an occupied structure | Collapse of an empty wall/structure; road partly blocked | Cracks or small falling pieces, no one near | `high` |
| `flood` | People trapped or swept by water | Water entering homes | Flooded streets, roads blocked | Water pooling and receding | `medium` |
| `traffic_accident` | Life-threatening injury, trapped victims, or two or more seriously injured | Serious injury | Moderate or **unspecified** injury (SEV-U); damage only with the road blocked | Minor injury only; damage only, cars moved aside | `medium` |
| `theft` | Armed robbery currently in progress | Theft with a weapon or an explicit threat that doesn't meet the `critical` anchor | Theft in progress or within the last hour, no weapon, no threat | Theft discovered later (more than an hour ago) with the offender stated to be gone, no weapon or threat; this level doesn't by itself establish whether anybody was hurt (U4) | `low` (see the theft note) |
| `suspicious_activity` | Visible weapon with stated intent to harm | Attempted break-in in progress | Repeated suspicious behaviour now | Suspicious person seen earlier, gone | `low` |
| `harassment` | Assault with a weapon, or a life-threatening injury | Ongoing physical harassment or assault | Ongoing verbal harassment or stalking | Incident earlier today, no current danger | `medium` |
| `blackmail` | Threat to life with a deadline | Threat of physical harm | Online blackmail / threat to publish | Attempt earlier today, no current threat | `medium` |
| `missing_person` | Child or vulnerable person missing **with a danger sign** (taken by someone, near water/road, threat, medical need) | Child or vulnerable person missing (no danger sign); **or** any person with a danger sign | Adult (age stated ≥ 18, or an adult-status phrase on the fixed list in guidelines v1; never inferred from words like «جارنا», «الشوفير», «رجّال» or grammatical gender) with no stated vulnerability and no danger sign, whatever the duration | — (found/returned → step 3/3b) | `high` (age/vulnerability unknown) |
| `medical_emergency` | Life-threatening (injury scale or illness: not breathing, unconscious, heart-attack/stroke signs) | Serious (injury scale; or high fever in an infant, severe pain) | Moderate or **unspecified** injury (SEV-U); a stable illness needing care | Minor injury or illness | `high` (illness or emergency with no degree stated, e.g. «في حالة إسعافية») |
| `health_hazard` | Mass poisoning / many people sick now | Contaminated water supply affecting many homes | Sewage overflow, rotting waste near homes | Nuisance (bad smell, stray animals) | `medium` |

**SEV-E (owner approved 2026-12-16):** the escalator mechanics above apply exactly: E1 a child, elderly, disabled or pregnant person is the one at risk or hurt; E2 five or more people affected; E3 the situation explicitly worsening or spreading. At most one escalator applies, raising the level by exactly one, capped at `critical`; escalators never stack, apply only to evidence-based levels (never to a type default), don't apply when their evidence is already in the matched anchor, and missing or unknown evidence never activates one.

**SEV-H precision (2026-12-16):** plain not-knowing («ما بعرف إذا…») never raises a level, even when the same message also contains a hedge-like phrase; it is missing evidence (step 8).

**SEV decisions (owner, 2026-12-16):** SEV-U = **U-a** (an injury of unstated degree is `medium`, and escalators apply to it); SEV-H = **on** (explicit hedged evidence between two adjacent levels selects the higher); SEV-R = **R-b** (resolved, nobody hurt, substantial property damage stated → `medium`). Reference rules and tests: `synth-tools-v2/tools/rubric_rules.py`, `test_sev_rules.py` (outside git).

**Theft levels (owner decision and clarification, 2026-12-16):** the `theft` row above follows them. The specific `critical` anchor (armed robbery currently in progress) takes precedence over the general weapon/threat rule (`high`). Boundary: exactly one hour ago is `medium`; more than an hour ago with the offender stated to be gone is `low` (with nobody hurt stated, or, in U4, with the injury status not stated, which is **not** evidence that nobody was hurt). Three distinct `low` paths: the type default (U1, U2′), later with the offender gone, and the confirmed resolved no-harm path (step 3). **Resolved theft with an injury** follows step 3b: the injury scale, then SEV-E where it applies; the weapon/threat and time anchors are not used. **Owner-confirmed interactions (2026-12-16):** (1) weapon/threat `high` + an independent E1 escalator → `critical` (one escalator, capped, no double counting); (2) a resolved theft with nobody hurt stated is graded by step 3 before the weapon/threat anchor: `low`, or `medium` with substantial damage stated (SEV-R). Nothing is inferred: an unstated time is not "later", an unstated offender status is not "gone", an unstated injury status is not "nobody hurt". **Theft patterns U1–U5 (owner approved 2026-12-16):**

| ID | Pattern | Approved severity / behaviour |
|---|---|---|
| U1 | Time unknown, not in progress, no weapon or threat | `low` through the theft type default; it does **not** claim the theft happened later |
| U2 | Theft ended, offender explicitly still present, no weapon or threat | `medium` |
| U2′ | More than an hour ago, offender status not stated | `low` through the type default; it does **not** infer that the offender left |
| U3 | Injury reported, no weapon or threat | The time-based theft level, raised to the injury-scale grade (IS v0.5; SEV-U: no degree = `medium`) if that grade is higher; SEV-E only on its evidence-based conditions, never counting an escalator already inside the injury grade |
| U4 | Discovered later, offender explicitly gone, injury status not stated | `low`; it is **not** evidence that nobody was hurt |
| U5 | Theft type default and the resolved path | Both kept. Two distinct `low` paths: the **type-default low** (U1, U2′; claims nothing about time, offender or injuries) and the **confirmed resolved low** (resolved with nobody hurt stated; SEV-R: `medium` when substantial damage is stated) |

Following the decision order, a resolved theft with nobody hurt (step 3) is graded before the weapon/threat rule (step 4); an armed robbery in progress stays `critical`. Reference rule and boundary tests: `synth-tools-v2/tools/rubric_rules.py`, `test_theft_rubric.py` (outside git, `S8b-synth.md` §11.3).

**Resolutions of review items:**
- *Unknown occupants (rev. 4 item):* «ما بعرف إذا في حدا جوا» is **missing** evidence, so the level stays at the anchor met (`fire` in a building → `high`). Only stated or clearly implied trapping reaches `critical`. A hedge («خايفين يكون في حدا محبوس») follows SEV-H.
- *Child injury (rev. 4 item):* «مجروح» has no degree → unspecified → `medium` (SEV-U U-a); E1 adds one level → `high`, not `critical`. A child reaches `critical` only with a stated serious injury (+E1) or a life-threatening injury.
- *Step 8 (rev. 4 item):* applies only to ambiguous or hedged evidence between adjacent levels. Missing evidence never raises a level, and conflicting or non-adjacent evidence gives `insufficient` (→ `null`).
- *Burn and pain evidence (v0.5, IS-4 and IS-6 approved 2026-12-16):* a burn grades as serious only when its stated extent meets the scale (larger than a palm, or on the face). Pain grades as severe only through phrases on the fixed list, which now includes «عم يصرّخ من الوجع»; example 2 is therefore `high`.
- *Resolved with substantial damage (SEV-R, v0.4):* step 3 gave `low` to every resolved, no-harm case, while the general definitions reserve `low` for **minor** damage and put contained damage at `medium`. R-a keeps step 3 and rewords the `low` definition to "any damage once the incident is over". **R-b** gives `medium` when substantial damage is stated, which matches the existing definitions. **Approved by the owner on 2026-12-16 (R-b)**; example 21 is `medium`.
- *Carried from v0.2:* missing-person default only when age/vulnerability is unknown; found/returned, fire out, leak fixed → step 3/3b; no de-escalation step.
- *Consistency fix:* the `harassment` critical anchor now uses the injury scale's wording (a "serious" injury is `high` everywhere; `critical` needs a weapon or a life-threatening injury).

**Worked examples (fictional; Syrian dialect).** All 21 examples were re-checked against v0.4. v0.3 changed items 3 and 14 and added 16–20. v0.4 changes item 2 (`high` → `medium` under SEV-U U-a), rewords item 18 and adds 21. Item 1 stays `low` under both SEV-R options, because smoke in the house isn't stated substantial damage.

| # | Message | Steps | Type / severity |
|---|---|---|---|
| 1 | «انطفى الحريق بالمطبخ وما حدا تأذى، بس الدخان عبّى البيت» | 3 resolved, no harm | `fire` / `low` |
| 2 | «الحريق انطفى بس جارنا انحرق بإيده وعم يصرّخ من الوجع» | 3b: resolved with an injury; the burn on the hand has **unstated extent**, but «عم يصرّخ من الوجع» is on the severe-pain list (IS-6) → serious → `high`; age not stated («جارنا» doesn't establish it), so no escalator applies | `fire` / `high` (v0.4: `medium`) |
| 3 | «في حريق بالبناية اللي جنبنا، ما بعرف إذا في حدا جوا» | 4: fire in a building → `high`; occupants **missing** → no change at 8 | `fire` / **`high`** (v0.2: `critical`) |
| 4 | «الحريق صار تحت السيطرة بس لسا في نار بالسطح» | 4: under control, still burning | `fire` / `medium` |
| 5 | «في ريحة غاز قوية بالبناية من الصبح» | 4: strong smell inside | `gas_leak` / `high` |
| 6 | «كان في ريحة غاز امبارح بالليل وإجا الفني صلّحها، كلنا منيحين» | 1: within 24 h → current; 3: resolved, no harm | `gas_leak` / `low` |
| 7 | «من شهر كان في تسريب غاز ببنايتنا وانحلّت القصة» | 1: > 24 h and resolved → historical | `no_type` / `insufficient` |
| 8 | «ابني ما رجع على البيت من المغرب» | 4: age unknown → no anchor; 5a: default; no escalator on a default | `missing_person` / `high` |
| 9 | «أخي عمره ٣٢ سنة طلع من امبارح وما رجع، ما عنده أي مرض» | 4: age stated (٣٢ → adult), no vulnerability, no danger sign | `missing_person` / `medium` |
| 10 | «بنتي الصغيرة ضاعت بسوق الحميدية» | 4: child missing → `high`; 6: E1 already in the anchor | `missing_person` / `high` |
| 11 | «بنتي الصغيرة ضاعت بالسوق وشفنا رجّال أخدها بسيارة» | 4: child + danger sign | `missing_person` / `critical` |
| 12 | «لقينا خالي الحمدلله، كان عند رفيقه وما فيه شي» | 3: resolved, no harm | `missing_person` / `low` |
| 13 | «صار حادث عالأوتوستراد، سيارتين ضربو ببعض وما حدا تأذى بس سكّروا الطريق» | 4: damage only, road blocked | `traffic_accident` / `medium` |
| 14 | «حادث عالدوار وفي ولد صغير مجروح بس عم يحكي» | 4: unspecified injury → `medium` (SEV-U); "عم يحكي" only rules out life-threatening; 6: E1 child → +1 | `traffic_accident` / **`high`** (v0.2: `critical`) |
| 15 | «في شي صار بالحارة، الكل عم يركض وفي صريخ» | 2: type unknown; no general definition met | `no_type` / `insufficient` |
| 16 | «سيارة صدمت ولد عمره ٦ سنين، بس خدوش بسيطة بإيده وعم يحكي طبيعي» | 4: minor injury → `low`; 6: E1 child → +1 | `traffic_accident` / `medium` |
| 17 | «سيارة صدمت بنت عمرها ٨ سنين وانكسرت إجرها، عم تبكي بس واعية» | 4: fracture → serious → `high`; 6: E1 child → +1 | `traffic_accident` / `critical` |
| 18 | «حادث عالطريق، الشوفير انكسرت إيده وراسه عم ينزف شوي بس واعي» | 4: a **stated fracture** → serious → `high` (the fracture alone sets the level); age not stated («الشوفير» doesn't establish it), so no evidence establishes E1 and no escalator applies | `traffic_accident` / `high` |
| 19 | «في حريق بالبناية وخايفين يكون في ناس محبوسين بالطابق التالت» | 4: fire in a building → `high`; 8: **hedged** trapping (SEV-H) → adjacent higher | `fire` / `critical` (SEV-H approved 2026-12-16) |
| 20 | «في حريق بالبناية وفي ناس محبوسين بالطابق التالت عم يصرخوا» | 4: trapped people **stated** | `fire` / `critical` |
| 21 | «انطفى الحريق بس المطبخ كله احترق، وما حدا تأذى» | 3: resolved, no one hurt; substantial damage stated → SEV-R | `fire` / `medium` (SEV-R = R-b, approved 2026-12-16) |

**Owner review points (historical, all decided on 2026-12-16; see the decision notes in this section):** SEV-U (unspecified injury: U-a vs U-b vs U-c; example 2), SEV-R (resolved with substantial damage: R-a vs R-b; example 21), the severe-pain phrase list, SEV-H (whether a hedge may raise to the adjacent level; example 19), SEV-E (escalators on evidence-based levels only; E1 makes a child's minor injury `medium` and serious injury `critical`, examples 16–17), the type defaults (a policy choice), and the 24-hour current/historical boundary (examples 6 and 7). Pilot target: quadratic-weighted κ ≥ 0.70 (U-7). Cells with frequent pilot disagreement are rewritten before the data waves.

### 5.9 Input length (Q12)
See `S8.md` §3.8: no user-facing input limit until the B6 token-length study; bounded limits L-1..L-6 (32 KiB body caps on create, update and confirm; provisional windows and window cap; processing bound; description ≤ 4000 code points per S6-D2; location span > 255 → null); sliding windows; never truncation; the full text always stays in `input_text` and the initial proposed description.

### 5.10 Gold test protocol and approval distinctions (GP-0..GP-10)

> **Superseded** by the synthetic-data decision (`S8b-synth.md`, owner 2026-12-15/16); kept as the record of the earlier human-annotation proposal.

**Approval status (from the S8.md register):**

| ID | Requirement | Status |
|---|---|---|
| GP-0 | ≥ 600 independently human-annotated examples | **Approved** |
| GP-1 | Two independent annotators per item | Pending Approval |
| GP-2 | Third qualified reviewer adjudicates disagreements | Pending Approval |
| GP-3 | ≥ 45 items per FR-008 type (≥ 540 typed) | Pending Approval |
| GP-4 | ≥ 60 `no_type` items (10 %: negated, historical, insufficient) | Pending Approval |
| GP-5 | ≥ 90 accepted items per severity level across the whole typed gold set (not per type × severity) | Pending Approval |
| GP-6 | ≥ 25 % of accepted items and ≥ 150 hard cases, counted as **unique** accepted item IDs from the **adjudicated records** (negation, history, ambiguity, insufficient info, spelling variants, incomplete reports, regional variants, multiple incidents) | Pending Approval |
| GP-7 | Frozen-candidate protocol below, max 3 runs per gold version | Pending Approval |
| GP-8 | Contributor-disjoint from train/dev; near-duplicate-free against train/dev | Pending Approval |
| GP-9 | Planned composition committed before collection; actual composition frozen before any model run; micro accuracy on it + balanced accuracy | Pending Approval |
| GP-10 | Card issuance (753 cards: 672 typed incl. 165 critical and 144 hard at 3 per level per type, + 81 `no_type`), rejection handling, label-driven top-up waves (max 2), owner escalation, pre-collection rectangle-swap rebalancing | Pending Approval |
| GP-RUN | Running the gold evaluation | **Blocked** until the dataset is built and frozen, the annotation protocol (GP-1/GP-2) is approved, and a frozen candidate exists |

**Sampling strategy and quota arithmetic (GP-3..GP-6, GP-8..GP-10).**

*What GP-5 means:* ≥ 90 accepted items for **each** of the four severity levels, counted **across the whole typed gold set** (all 12 types together). It is **not** a per type × severity requirement, and it is binding: it is not relaxed by any "where plausible" wording.

*Planned composition (pre-registered in the test plan before collection, GP-9). Accepted items. This is an **illustrative target mix only**; what is pre-registered and binding is the card issuance table (rev. 7) and the minimums below:*

| Type | `critical` | `high` | `medium` | `low` | Total (GP-3 ≥ 45) |
|---|---:|---:|---:|---:|---:|
| `fire` | 12 | 14 | 11 | 8 | 45 |
| `gas_leak` | 8 | 14 | 13 | 10 | 45 |
| `collapse` | 10 | 13 | 12 | 10 | 45 |
| `flood` | 8 | 12 | 15 | 10 | 45 |
| `traffic_accident` | 12 | 12 | 12 | 9 | 45 |
| `theft` | 5 | 10 | 15 | 15 | 45 |
| `suspicious_activity` | 5 | 10 | 15 | 15 | 45 |
| `harassment` | 7 | 14 | 14 | 10 | 45 |
| `blackmail` | 7 | 12 | 16 | 10 | 45 |
| `missing_person` | 10 | 15 | 12 | 8 | 45 |
| `medical_emergency` | 14 | 14 | 9 | 8 | 45 |
| `health_hazard` | 6 | 12 | 15 | 12 | 45 |
| **Typed total** | **104** | **152** | **159** | **125** | **540** |
| GP-5 check (≥ 90 each) | ✓ +14 | ✓ +62 | ✓ +69 | ✓ +35 | |
| `no_type` (GP-4 ≥ 60): negated 20, historical 20, type unclear 20 | | | | | **60** |
| **Gold total (GP-0 ≥ 600)** | | | | | **600** |

Row sums: every type = 45. Column sums: 104 + 152 + 159 + 125 = 540; 540 + 60 = 600. Typed items whose adjudicated severity is `insufficient` count toward GP-3 but not GP-5. The buffer below covers them.

*Hard cases (GP-6: ≥ 25 % of accepted items **and** ≥ 150, counted as unique items, from adjudicated records).*
- **What counts (rev. 7):** an accepted item is a hard case if its **adjudicated record** carries at least one tag from the fixed hard-case list (negation, history, ambiguity, insufficient info, spelling variants, incomplete report, regional variant, multiple incidents). The count is the number of **distinct accepted item IDs** with `hard_case = true`. An item with several tags counts once. The card's intended phenomenon and the card's type are **not** what counts; the annotators' tags are.
- **Type drift and hard status:** a change of type doesn't, by itself, remove a hard tag. A `no_type` card labeled with a type, or a hard typed card labeled with another type, stays a hard case if the adjudicated record keeps a hard tag. An item labeled `no_type` is always hard, because the `no_type` label itself requires negation, history or insufficient information, which are hard tags. For **planning** only, items whose tag isn't guaranteed get no credit (lower bound). The real count comes from the records at freeze.
- **Issuance:** each hard card carries exactly **one** primary phenomenon, so issued hard cards are unique. Typed hard cards: **12 per type, 3 per severity level** (144 = 36 per level). The five phenomena (ambiguous 3, incomplete 3, spelling/code-switching 3, multiple incidents 1, regional variant 2) are assigned to the 12 slots by a seeded random draw recorded in the test plan.

| Primary phenomenon (one per card) | Cards |
|---|---:|
| `no_type` cards: negated 27, historical 27, type unclear 27 | 81 |
| Ambiguous evidence (3 per type) | 36 |
| Incomplete reports (3 per type) | 36 |
| Spelling variants / code-switching (3 per type) | 36 |
| Multiple incidents (1 per type) | 12 |
| Strong regional lexical variants (2 per type) | 24 |
| **Unique hard cards issued** | **225** (81 + 144) |

*Regions and contributors (part of GP-9/GP-10).* Six regions (Damascus; Aleppo; Homs/Hama; coast; Huran/Suwayda; northeast) at about one sixth of the cards each (≈ 125 of 753, ± 10 %) and ≥ 8 % of accepted items each; every type spread over ≥ 4 regions; no per type × region minimum (it would need far more than 600 items). Gold contributor pool: ≥ 60 people, ≥ 8 per region, each ≤ 15 accepted items (≤ 2.5 %; 60 × 15 = 900 ≥ 753), and **none** of them contributes to train or dev (GP-8).

*Implausible or rare combinations, and constrained rebalancing (GP-10).* Every planned cell maps to an anchor in the rubric (§5.8), which describes a realistic scenario (e.g. `theft`/`critical` = armed robbery in progress). Cells with fewer realistic scenarios get small quotas. If the owner judges a cell implausible, it is reduced **only** by a **rectangle swap**, applied to the planned table and the card table together, **before collection**:
1. Pick the cell (T, V) to reduce by k, a second level V′ in the same type T, and a second type T′ whose cell (T′, V′) has at least k.
2. Apply (T, V) − k, (T, V′) + k, (T′, V′) − k, (T′, V) + k.
3. Every type row total (45 planned / 56 cards) and every severity column total is unchanged, so GP-3 and GP-5 still hold by construction.
4. **Hard cards follow the same rectangle:** when k ≥ 3 cards leave a cell, its 3 hard cards move with them to (T, V′), and 3 hard cards move from (T′, V′) to (T′, V). Every type keeps 12 hard and every level keeps 36 hard, so the hard/non-hard counts per level, and therefore every GP-5 result, are unchanged. Every cell must still hold at least its hard cards.
5. Validate the whole revised matrix: every cell ≥ 0; every row = 45 / 56; every level keeps 36 hard and its non-hard count (critical 129, high 139, medium 142, low 118 at the rates above); re-run every check in the worst-case table; record the owner's approval of the revised table in the test plan.

Example (rev. 7 table): removing `theft`/`critical` (9 cards, 3 hard) with `fire`/`medium` (11 cards, 3 hard) as partner gives theft `critical` 0, theft `medium` 26 (6 hard), fire `medium` 2 (0 hard), fire `critical` 28 (6 hard). All rows, columns and per-level hard counts are unchanged, and every check still holds.

After collection starts, the matrix doesn't change; only label-driven top-ups are allowed. **Cards describe a scenario, not wording, and labels come only from annotators:** an item is never relabeled, edited or invented to fill a quota, and a card's intended level is never copied into the label.

*Collection volume before adjudication (GP-10, rev. 7).* The binding quotas are the **minimums** (GP-0, GP-3, GP-4, GP-5, GP-6). The card issuance below is sized so the minimums hold at the planning rates. Every figure can be recomputed from the two tables that follow.

**Planning rates [E].** These are upper-end estimates, re-measured in the B1 pilot; if the pilot shows worse rates, issuance is recomputed with the same formulas **before** gold collection. Rejection rates are **unconditional** (share of issued cards). All other rates are **conditional on acceptance** (share of accepted items):

| Symbol | Rate | Applies to | Meaning |
|---|---:|---|---|
| r | 13 % | non-hard typed cards **and** `no_type` cards | Rejected (no majority, PII, off-topic, near-duplicate, consent withdrawn). **Why `no_type` uses r, not h [E]:** a `no_type` item needs agreement only that no FR-008 type applies (and its severity is then `insufficient`). A hard typed item needs majority on a type **and** a severity for ambiguous or incomplete text, which is where no-majority rejections concentrate. This is an **assumption, not evidence**; U-16 stays open until the B1 pilot |
| h | 20 % | hard typed cards (replaces r) | Rejected; higher no-majority risk |
| t | 5 % | accepted typed items | Adjudicated type differs from the card (another type or `no_type`); loss for GP-3 |
| t₀ | 2 % | accepted typed items (part of t) | Becomes `no_type`; loses its severity level (loss for GP-5) |
| s | 10 % | accepted **non-hard** typed items | Severity adjudicated `insufficient` |
| s_h | 30 % | accepted **hard** typed items | Severity `insufficient`: ambiguous and incomplete reports concentrate here. Conservative, not a measured value |
| d_c / d_o | 20 % / 15 % | accepted typed items | Severity drift **out of** `critical` / out of each other level |
| n | 10 % | accepted `no_type` items | Labeled with a type; loss for GP-4 |
| q | 85 % | accepted **hard typed** items | The intended phenomenon is confirmed by a hard tag in the adjudicated record (planning credit for GP-6) |

**No double counting, no independence assumption.** For a quota, an item survives if it is accepted **and** none of that quota's loss outcomes happens. Severity outcomes (kept, drifted, insufficient) are mutually exclusive, and type outcomes (kept, other type, `no_type`) are mutually exclusive. The bound used is

  survivors ≥ cards × (1 − rejection) × (1 − Σ conditional loss rates)

The first factor is exact, because P(accepted and no loss) = P(accepted) × P(no loss | accepted). The second is the union bound, which holds whatever the dependence between losses. If two losses overlap (e.g. a `no_type` item that is also `insufficient`), the bound counts it twice, which only lowers the estimate. No credit is taken for items moving **into** a cell, type or level. The stricter **additive** form, cards × (1 − rejection − Σ conditional rates), applies conditional rates to cards that were already rejected. It is reported for transparency but is **not** the proof standard (GP-BOUND, Pending Approval).

**Card issuance (rev. 7).** Each cell shows cards; **3 of every cell are hard** (12 per type):

| Type | `critical` | `high` | `medium` | `low` | Cards (hard / non-hard) |
|---|---:|---:|---:|---:|---:|
| `fire` | 19 | 16 | 11 | 10 | 56 (12 / 44) |
| `gas_leak` | 12 | 15 | 16 | 13 | 56 (12 / 44) |
| `collapse` | 15 | 15 | 14 | 12 | 56 (12 / 44) |
| `flood` | 12 | 15 | 17 | 12 | 56 (12 / 44) |
| `traffic_accident` | 19 | 13 | 12 | 12 | 56 (12 / 44) |
| `theft` | 9 | 12 | 17 | 18 | 56 (12 / 44) |
| `suspicious_activity` | 8 | 12 | 18 | 18 | 56 (12 / 44) |
| `harassment` | 11 | 16 | 17 | 12 | 56 (12 / 44) |
| `blackmail` | 11 | 15 | 18 | 12 | 56 (12 / 44) |
| `missing_person` | 16 | 17 | 12 | 11 | 56 (12 / 44) |
| `medical_emergency` | 22 | 15 | 9 | 10 | 56 (12 / 44) |
| `health_hazard` | 11 | 14 | 17 | 14 | 56 (12 / 44) |
| **Typed cards** | **165** | **175** | **178** | **154** | **672 (144 / 528)** |
| `no_type` cards | | | | | **81** |
| **Total issued** | | | | | **753** |

Arithmetic: every row is 56; columns 165 + 175 + 178 + 154 = 672; 672 + 81 = 753. The smallest cell (8) holds its 3 hard cards.

**Hard / non-hard by severity level:**

| Level | Cards | Hard (3 × 12 types) | Non-hard |
|---|---:|---:|---:|
| `critical` | 165 | 36 | 129 |
| `high` | 175 | 36 | 139 |
| `medium` | 178 | 36 | 142 |
| `low` | 154 | 36 | 118 |
| **Typed** | **672** | **144** | **528** |

**Why the allocation changed (rev. 6 → rev. 7).** Rev. 6 sized severity columns as if every card had r = 13 % and s = 10 %. With the 144 hard cards placed explicitly (3 per level per type) and their rates h and s_h applied, rev. 6's columns fail GP-5:
- `critical`: 117 × 0.87 × 0.68 + 36 × 0.80 × 0.48 = 69.22 + 13.82 = **83.04 < 90**;
- `low`: 113 × 0.87 × 0.73 + 36 × 0.80 × 0.53 = 71.77 + 15.26 = **87.03 < 90**.

Rev. 6's GP-6 share also failed once hard tags must be confirmed (q). The **minimal** change keeps 56 cards and 12 hard cards per type: it moves 12 cards into `critical` and 5 into `low` from `high`/`medium` inside the type rows (`high` 183 → 175, `medium` 187 → 178), and adds **4 `no_type` cards** (77 → 81) for GP-6.

**Worst-case checks.** The proof standard is the bound above; the additive column is shown for transparency only:

| Quota | Formula (proof standard) | Planning result [E] (scenario at the planning rates, not a guarantee) | Additive form (not the standard) |
|---|---|---:|---:|
| GP-0 total ≥ 600 (rejection is the only item loss; type/severity changes don't remove items) | 528 × (1 − 0.13) + 144 × (1 − 0.20) + 81 × (1 − 0.13) = 459.36 + 115.20 + 70.47 | **645.03 ✓** | 645.03 ✓ |
| GP-0 with rev. 6's 77 `no_type` (reviewer's check) | 528 × 0.87 + 144 × 0.80 + 77 × 0.87 = 459.36 + 115.20 + 66.99 | 641.55 ✓ (confirmed) | — |
| GP-3 per type ≥ 45 (identical for all 12 types: 44 non-hard + 12 hard each) | 44 × 0.87 × (1 − 0.05) + 12 × 0.80 × (1 − 0.05) = 36.37 + 9.12 | **45.49 ✓** | 44 × 0.82 + 12 × 0.75 = **45.08 ✓** |
| GP-5 `critical` ≥ 90 | 129 × 0.87 × (1 − 0.02 − 0.10 − 0.20) + 36 × 0.80 × (1 − 0.02 − 0.30 − 0.20) = 76.32 + 13.82 | **90.14 ✓** | 129 × 0.55 + 36 × 0.28 = 81.03 ✗ |
| GP-5 `high` ≥ 90 | 139 × 0.87 × 0.73 + 36 × 0.80 × 0.53 = 88.28 + 15.26 | **103.54 ✓** | 139 × 0.60 + 36 × 0.33 = 95.28 ✓ |
| GP-5 `medium` ≥ 90 | 142 × 0.87 × 0.73 + 36 × 0.80 × 0.53 = 90.18 + 15.26 | **105.45 ✓** | 142 × 0.60 + 36 × 0.33 = 97.08 ✓ |
| GP-5 `low` ≥ 90 | 118 × 0.87 × 0.73 + 36 × 0.80 × 0.53 = 74.94 + 15.26 | **90.21 ✓** | 118 × 0.60 + 36 × 0.33 = 82.68 ✗ |
| GP-4 `no_type` ≥ 60 | 81 × 0.87 × (1 − 0.10) | **63.42 ✓** | 81 × 0.77 = 62.37 ✓ |
| GP-6 ≥ 150 unique | hard typed 144 × 0.80 × 0.85 = 97.92 (type drift doesn't remove the tag); `no_type` labeled `no_type` 81 × 0.87 × 0.90 = 63.42 (always hard); no credit for unconfirmed tags or for `no_type` cards labeled with a type | **161.34 ✓** | 144 × (1 − 0.20 − 0.15) + 62.37 = 155.97 ✓ |
| GP-6 share ≥ 25 % at the planning rates | 161.34 / 645.03 = 25.01 % (needs ≥ 161.26) | **✓ (margin 0.08 items)** | 155.97 / 645.03 = 24.2 % ✗ |
| GP-6 share with no rejections | (144 × 0.85 + 81 × 0.90) / 753 = 195.3 / 753 = 25.9 % | ✓ | — |

**What is and isn't proven.** Every figure above is a **planning scenario** computed from estimated rates [E]. None is a measurement, and none is a deterministic guarantee. Quotas are confirmed only on the adjudicated labels before the gold set is frozen.
- **`no_type` and GP-6:** every item labeled `no_type` counts as a hard case (its label requires negation, history or insufficient information), but `no_type` cards have their **own** rejection assumption (r), separate from hard typed cards (h).
- At the stated planning rates, every minimum holds under the proof standard, but several margins are thin: GP-5 `critical` +0.14, `low` +0.21, GP-3 +0.49, GP-6 share +0.08 items. The **25.01 % GP-6 share is one planning scenario, not a universal guarantee.**
- The **GP-6 share is scenario-dependent.** Because all accepted items are kept, a lower rejection rate for non-hard cards than for hard cards raises the total faster than the hard count. For example, with non-hard r = 5 %: total 693.8, needs 173.4 hard, bound 167.2. So no issuance can guarantee 25 % under every rate combination.
- Three mechanisms protect GP-6 at freeze: the existing **top-up rule** (label-driven hard-case top-ups); option **GP-6b** (Requires Owner Decision): a pre-registered, seeded random down-sampling of **non-hard typed** items only, never below any other minimum; and recomputing issuance after the B1 pilot.
- **Sensitivities recorded as open questions:** U-16. If the B1 pilot supports h = 20 % for `no_type` cards, issuance is recomputed **before** collection:
  - GP-4 needs ≥ 84 `no_type` cards (60 / (0.80 × 0.90) = 83.3);
  - the GP-6 planning share needs ≥ 88 (hard 97.92 + 0.72 N₀ ≥ 0.25 × (574.56 + 0.80 N₀) ⇒ N₀ ≥ 87.9);
  - with the current 81, the scenario gives GP-4 58.32 and a share of 156.24 / 639.36 = 24.4 %.
  Until then the 81 cards stand, because no evidence supports changing the assumption. q, s_h and the other planning rates are estimates until the pilot (U-17).
- Under the stricter additive form, GP-5 `critical` and `low` and the GP-6 share fail. Passing it would need ≥ 683 typed cards (critical ≥ 182, each other level ≥ 167, i.e. 57 per type = 684), plus more hard or `no_type` cards for the GP-6 share. That is an owner decision (GP-BOUND).

*Rejection handling (GP-10).* Reasons: (R1) no majority on type or severity among the two annotators plus the adjudicator; (R2) personal data that can't be removed without changing meaning; (R3) off-topic, unusable or not Syrian dialect; (R4) near-duplicate of a train/dev/gold item; (R5) consent withdrawn. A rejected item is **discarded**: it is never moved to train or dev (that would break GP-8), never re-annotated to fit a quota, and its text is not kept outside the restricted gold storage. The committed rejection log holds only the item ID, reason code and counts.

*Top-up rule (GP-10, pre-registered).* After adjudication, if any minimum (GP-0, GP-3, GP-4, GP-5, GP-6) is unmet, a **top-up wave** issues new cards only for the deficient category, to gold-pool contributors, under the same protocol. It's driven only by **label counts**, never by model results (no model has seen the gold set at this point). At most two top-up waves; if a minimum is still unmet, the shortfall goes to the owner (options: more waves, or an explicit, recorded change to that GP item). Nothing is bypassed silently.

*Freezing the composition (GP-9).* The **planned** composition (tables above) is committed in the test plan **before collection**. All accepted items are kept (no down-sampling). The **actual** composition (counts per type, level, region, hard-case tag) is recorded and hashed when the gold set is finalized, **before any model is evaluated on it**, and never changed afterwards. Micro accuracy is computed on that frozen actual composition.

**How 13-way accuracy is computed on a stratified set (GP-9).** Accuracy = correct items / all gold items, where a prediction is correct when the type equals the gold type, or when the prediction is `null` and the gold is `no_type`. On a stratified set this **micro accuracy reflects the pre-registered composition**, not the real-world mix of reports (which is unknown before launch). Therefore:
- the planned composition is declared before collection, and the actual composition is frozen before any model run; neither is adjusted after seeing results;
- **balanced accuracy** (mean recall over the 13 classes) is reported next to it, because it doesn't depend on the composition;
- per-class recall, with the I-1 guardrail (no type < 0.60), keeps rare types from being ignored;
- a prevalence-weighted accuracy can be added after launch, using real (anonymized, aggregate) type frequencies, as a monitoring figure only.

**Frozen-candidate protocol (GP-7).**
1. **All** development choices (checkpoint, architecture per G-D1, hyperparameters, thresholds, window aggregation, normalization version) are made on **dev** only.
2. **Freeze:** export the ONNX model(s); write the manifest with SHA-256 of weights, tokenizer, thresholds, normalization version and the code commit; tag the commit. After the freeze, no file in the manifest may change for this run.
3. **Pre-run leakage checks (automated):** gold vs train/dev contributor overlap = 0; near-duplicate check (normalized text, Jaccard ≥ 0.8) = 0; gold file hash matches the committed hash.
4. **Run:** the gold-evaluation script reads the gold file and prints **aggregate metrics only** (accuracy, balanced accuracy, per-class P/R/F1, confusion matrix counts, CIs). It never prints item texts. Preferably the owner runs it (U-14).
5. **Log:** each run is appended to a committed run log (date, candidate manifest hash, gold version hash, test-plan version, metrics, pass/fail).
6. **After a run:** gold items are **not** inspected for error analysis; error analysis happens on dev. A failed candidate is improved on dev, frozen again, and re-run.
7. **Run budget:** at most **3 runs per gold version**. After the third, any further acceptance claim needs a **new gold version** from new contributors, because repeated runs leak information through the pass/fail signal.
8. The speech gold set (§6.2) follows the same protocol with its own run log.

---

## 6. Whisper feasibility study

**Independence (G-D7):** speech has its own datasets (SYRA dev sample, Syrian speech gold set), metrics (WER, CER, critical-term recall, hallucination), model version (`stt_model_version`) and acceptance gate. Classification results never decide an STT choice, and vice versa. Only the end-to-end measurement (§6.3) combines them, and it is reported separately.

### 6.1 Candidates and licensing
See §3.2 and §4.2. Weights are MIT [V]. SYRA's license allows research ASR development and evaluation but restricts re-hosting and leaves trained-model distribution uncertain [V]. MASC's license is unresolved [?].

### 6.2 Independent Syrian speech gold set (to build)

- **Content:** ≥ 400 utterances, ≈2 h, ≥ 40 adult speakers, balanced gender and age bands, ≥ 6 regions (Damascus, Aleppo, Homs/Hama, coast, Huran/Suwayda, northeast). Spontaneous retelling of scenario cards, not read text. Includes names (fictional), place names, emergency terms, fast/slow speech, pauses, repetitions and incomplete sentences.
- **Conditions:** quiet room; street/traffic; indoor crowd; phone speaker at distance. Real background noise recorded on site, plus a labeled "mixed noise" subset (clean + recorded noise at known SNRs), kept separate.
- **Non-speech set for hallucination:** ≥ 60 clips: silence, noise-only, breathing, < 1 s clips, clips cut mid-word.
- **Ground truth:** two independent human transcriptions under a written orthography guide for Syrian dialect (CODA-style conventions: e.g. one spelling for "هلق", the treatment of ق as glottal stop); adjudication; tags for unintelligible segments. Speakers' consent forms; no real personal data spoken.
- **Separation:** speakers are disjoint from any speech dev/fine-tuning data. The set is never used for tuning decoding parameters.
- **End-to-end link:** each scenario card also has the gold incident labels, so audio → STT → classifier can be scored against human labels, and against the classifier's result on the *human* transcript (to isolate ASR damage).

### 6.3 Metrics and normalization

- **WER and CER** (`jiwer` 4.0.0 is current) after a fixed normalization, consistent with the Open Universal Arabic ASR Leaderboard [P]: remove punctuation and diacritics; normalize hamza/madda forms; Eastern → Western digits; plus remove tatweel. **Not normalized:** ة/ه, ى/ي and dialect lexical choices, because those can change meaning. The raw (un-normalized) WER is also reported, so normalization can't hide errors.
- **Critical-term accuracy:** recall of a fixed list of emergency terms (حريق، دخان، غاز، اختناق، نزيف، مغمى عليه، حادث، سرقة، مفقود…) and of place names in the gold transcript.
- **Hallucination rate:** share of non-speech clips producing any non-empty text; share of speech clips with inserted content (≥ 3 consecutive words absent from the reference).
- **End-to-end:** type accuracy on STT transcripts vs on human transcripts; total latency per clip for NFR-003.

### 6.4 Hardware benchmark protocol (to run after approval; nothing measured yet)

| Variable | Values |
|---|---|
| Model | large-v3-turbo; large-v3; medium (CPU fallback reference) |
| Device / compute type | CUDA `float16`, CUDA `int8_float16`, CPU `int8` (12 threads) |
| Audio lengths | 5 s, 15 s, 30 s, 60 s (the D-24 maximum) |
| Decoding | beam 1 vs 5; `vad_filter` on/off; `condition_on_previous_text=False`; task `transcribe`; language forced `ar` (proposed default, A-3) vs auto-detect, compared **on the speech dev set only** |
| Latency budget check | Same values as S8.md §3.6 (source of truth): transcription of **60-second clips**, P95 allocation **≤ 18 s**, hard cap **40 s** (incl. 1 s connect timeout), on the production-class host. Stage numbers are diagnostic; NFR-003 acceptance is end-to-end only |
| Recorded | model load time; peak VRAM (`nvidia-smi` sampling); peak RAM; latency per clip; RTF; WER/CER on the SYRA dev sample and the gold set; 2 and 4 concurrent requests (queue time vs parallel) |

**Evidence for the 18 s allocation:** the only published figure is turbo RTF 0.31 on an A100 with a non-CTranslate2 implementation [P] (§4.2), i.e. ≈ 18.6 s for 60 s of audio. The allocation assumes faster-whisper plus VAD is faster on the production-class host [E]. If B8 measures more, S8.md §3.6 lists the options; no value changes silently.

**Expectations [E], to be confirmed:** turbo fp16 needs about 2–3 GB VRAM and should fit. large-v3 fp16 (3.1 GB weights) may fit and int8_float16 should. CPU int8 on the 7445HS is likely several times slower than real time for large models. The 6 GB card realistically serves **one transcription at a time**, so requests are queued (one model instance, bounded queue, 503 when full).

### 6.5 Whisper fine-tuning feasibility
Decided by measurement: fine-tune only if gold WER/critical-term recall misses a target that the owner sets after the baseline run. If so: LoRA on turbo/large-v3 with SYRA (+ MASC if its license allows). This is **not practical on 6 GB VRAM / 15 GB RAM** for large models [E], so a rented GPU (24–48 GB) would be needed, as a separate approval. Distribution of a SYRA-trained model is legally uncertain [V].

---

## 7. Recommended architecture

```mermaid
flowchart LR
  subgraph Mobile["mobile-citizen (Track B)"]
    T[Text input]
    A[Voice input ≤60 s]
  end
  subgraph API["Laravel (apps/api) — business logic"]
    R1[POST /me/ai-drafts/text]
    R2[POST /me/ai-drafts/audio<br/>D-24 checks, temp file]
    GW[AiServiceGateway<br/>X-Internal-Key, request_id only]
    MAP[Slug → report_types.id map<br/>null if unmapped]
    D[(ai_extractions<br/>pending_review / edited)]
    C[POST …/confirm<br/>explicit citizen confirmation]
    REP[(reports source=ai_bot<br/>+ timeline + report.created)]
    F[503 ai_component_unavailable<br/>→ manual report]
  end
  subgraph AIS["ai-service (FastAPI, 127.0.0.1)"]
    TR["/transcribe<br/>Transcriber interface"]
    FW["faster-whisper model<br/>stt_model_version"]
    EX["/extract<br/>IncidentExtractor interface"]
    NM[Normalization + validation<br/>rules: support only]
    ENC["Fine-tuned Arabic encoder(s) (ONNX)<br/>type · severity · location span<br/>shared or task-specific per G-D1<br/>nlp_model_version"]
    TH[Dev-tuned thresholds<br/>low confidence → null]
  end
  subgraph Store["Model & data storage (outside git)"]
    MD[(AI_MODELS_DIR<br/>versioned, manifest + sha256)]
    DS[(AI_DATA_DIR<br/>train / dev / gold, restricted)]
  end
  T --> R1 --> GW
  A --> R2 --> GW
  GW -- audio stream --> TR --> FW
  FW -- text --> TR
  TR -- transcript --> GW
  R2 -. temp audio deleted in finally .-> R2
  TR -. temp audio deleted in finally .-> TR
  GW -- text only --> EX --> NM --> ENC --> TH --> EX
  EX -- labels + confidences + nlp_model_version --> GW
  GW --> MAP --> D
  GW -- failure / deadline / assistant not activated --> F
  D -- review / edit / cancel --> D
  D --> C --> REP
  MD -. loaded at startup .-> FW
  MD -. loaded at startup .-> ENC
  DS -. offline training/eval only .-> ENC
```

Interface rules:
- `Transcriber.transcribe(path) -> TranscriptResult(text, duration, stt_model_version)` and `IncidentExtractor.extract(text) -> Extraction(type, severity, location_text, confidences, nlp_model_version)` are Python protocols. The extractor returns **no description**: the proposed description is Laravel's safe cleanup of the source text (S8.md §3.9). `location_text` is text only and is never geocoded (S8.md §3.11). Implementations are chosen by settings. Tests use fakes, never weights.
- The ai-service ↔ Laravel JSON stays label-based (slugs + confidences + versions). The Laravel ↔ client contract is unchanged; no model info reaches citizens.
- **Feature gates:** Laravel `AI_ASSISTANT_ENABLED` and ai-service `AI_STT_ENABLED` / `AI_EXTRACTION_ENABLED`, all default `false`. Disabled → 503 fallback **without inference and without consuming quota** (S8.md §3.7). Enabled only after the classification gold, speech gold and latency gates pass and the owner approves (G-D10). No interim rule-based extractor.
- Versions: `/transcribe` returns `stt_model_version`; `/extract` returns `nlp_model_version`. Storage per Q1 (two columns, S8.md §3.5, Pending Approval). Never exposed to clients.
- Deadlines: Laravel passes the remaining request budget to each call (S8.md §3.6).
- Long inputs: windowed, never truncated (S8.md §3.8).

---

## 8. Hardware and deployment plan

| Concern | Local development | Training (local) | Production inference |
|---|---|---|---|
| Purpose | Run ai-service + Laravel end-to-end; tests use fakes | Fine-tune encoders; ASR benchmarks | Serve `/transcribe` and `/extract` |
| Software | Inference env: `faster-whisper` 1.2.1 (brings `ctranslate2`, `onnxruntime`, `tokenizers`, `av`) + `python-multipart` | **Separate env and lock** (`requirements-train.lock`, never in CI/production): `torch` 2.15.0, `transformers` 5.27.1, `datasets` 5.2.0, `accelerate` 1.16.0, `scikit-learn` 1.10.0, `optimum` 2.3.1, `jiwer` 4.0.0 (current versions, to be pinned on approval) | Same as local inference env; no torch |
| GPU | RTX 4050 6 GB: STT fp16; classifier can run on CPU | RTX 4050: BERT-base full FT [E]; no Whisper fine-tuning | **Option A (recommended):** GPU VPS (≥ 8 GB VRAM, e.g. T4/L4-class) for STT. **Option B:** CPU-only VPS (≥ 8 vCPU, 16 GB RAM) with turbo/medium int8, with longer latency that must still meet NFR-003, decided after the CPU benchmark |
| Disk (C: 28.2 GB free) | turbo 1.6 GB + large-v3 3.1 GB (benchmark, then keep one) + CUDA runtime libs [E 1.5–2.5 GB] | torch CUDA wheels [E 2.5–4 GB] + 3–4 encoder candidates (0.44–0.65 GB each [V]) + checkpoints (keep best only) + SYRA **sample** (2–5 h, not 10.9 GB) | One STT model + one encoder ONNX (<0.5 GB [E]) + one previous version for rollback |
| RAM | 15.2 GB total, sufficient for inference [E] | Tight with large datasets; stream data [E] | ≥ 8 GB (GPU) / ≥ 16 GB (CPU option) [E] |
| Concurrency | 1 STT at a time | — | One model instance per process, bounded queue, 503 when saturated; Laravel deadlines per S8.md §3.6 (audio 60 s, text 15 s), replacing 90 s / 30 s + 1 |
| Storage paths (G-D12, Q11) | `AI_MODELS_DIR=%USERPROFILE%\istigaba-models`; `AI_DATA_DIR=%USERPROFILE%\istigaba-ai-data` (separate; gold in a restricted subfolder) | Same two paths | `AI_MODELS_DIR` configurable (e.g. `/var/lib/istigaba/models`, read-only to the service user); **no training data on production hosts** |
| Timeouts / limits at the edge | Windows: `max_execution_time` is wall-clock time and ends the script with a fatal error that skips `finally` cleanup, so the local limit must be ≥ 75 s (S8.md rev. 10; rev. 8 said > 60 s) | — | Per S8.md §3.6 layered timeouts (rev. 10): application deadline 60 s / 15 s (monotonic, **cooperative**: checked before validation, ffprobe, each ai-service call and the draft write, but it interrupts nothing, so it is **not** a total request limit; the request as a whole has no hard upper bound); PHP-FPM `request_terminate_timeout` 75 s (the only server-side layer that ends a stuck request, by killing the worker; a kill skips `finally` cleanup, U-21); Nginx `fastcgi_read_timeout` 80 s (**inactivity** timer between reads, not a total limit); client 90 / 30 / 15 s (the only total limit, as seen from the citizen). Body caps enforced at Nginx per location (6m audio, 32k other draft paths, JSON 413) with Laravel middleware as defence in depth (S8.md §3.8) |
| Purge capacity and DB write limits | — | — | Burst-aware purge capacity μ_h ≥ 12 × A_max(W), W = 100 + δ_plan (sufficient, not tight), proven only under the stated arrival and scheduling assumptions (no enforced start-delay bound exists); measured in P-6 on a production-class PostgreSQL 18 database (empirical, δ_obs + b < 5 min); purge mutex expiry and scheduling order checked on the host (U-23). Draft write bounded per statement only; `COMMIT` bounded neither by `statement_timeout` nor by the client (PostgreSQL 18.7 and pdo_pgsql sources); crash durability depends on `fsync` / `synchronous_commit` / `full_page_writes` / storage, unknown for production (U-22) (S8.md rev. 10 §3.6 DB-TO, §3.10 R-CAP) |

**Model lifecycle:** models live in `AI_MODELS_DIR/{stt,nlp}/<name>@<version>/`, each with `manifest.json` (source repo + revision, SHA-256, dataset version, gold metrics, date). Loaded once at startup. Readiness is reported only to Laravel's internal checks; `/health` stays liveness-only. **Upgrade** = new directory + config change + restart. **Rollback** = point config back to the previous directory. Weights are never in git and never auto-downloaded at runtime in production. They're fetched once by a documented, checksum-verified script.

---

## 9. Risks and limitations

| # | Risk | Impact | Mitigation |
|---|---|---|---|
| R1 | Building ≈6K human-labeled + 600 gold items needs contributors and annotators the project does not have yet | Schedule. S8 cannot close until the gold gate passes | Waves with learning curves; the 503 fallback keeps the product correct meanwhile; split S8 into S8a/S8b (see S8.md) |
| R2 | Severity is subjective; agreement may stay < 0.7 | Severity accuracy ceiling | Pilot first; rubric revisions; separate severity target |
| R3 | License uncertainty: AraBERT (none stated), MARBERT (research-only), Levanti (conflicting), MASC (conflicting), SYRA (custom, trained-model distribution uncertain) | Legal exposure if the project goes beyond academic use | Prefer Apache/MIT models; license recorded per data subset; owner decides on research-only use |
| R4 | Turbo's published Arabic WER is worse than large-v3 [P]; no Syrian benchmark exists | ASR errors propagate to classification | Benchmark both; critical-term recall; end-to-end evaluation |
| R5 | Whisper hallucination on silence/noise | False reports | VAD filter, no-speech threshold, hallucination test set; the citizen reviews every draft (FR-016) |
| R6 | 6 GB VRAM / 15 GB RAM / 28 GB disk | Can't fine-tune Whisper locally; disk pressure | Rented GPU only if needed and approved; sample SYRA; keep one copy of each model |
| R7 | Production GPU availability and cost | NFR-003 on CPU-only hosting | CPU benchmark decides; documented hosting requirement |
| R8 | FR-036 admin-added types are unknown to the model | New types never auto-suggested | Map unknown → null; retraining procedure documented |
| R9 | Free-text self-identification in training contributions | Privacy | Consent, PII scan + manual review, fictional names only |
| R10 | Gold-set contamination by developers | Invalid NFR-005 claim | GP-7 frozen-candidate protocol: restricted storage, committed hash, aggregate-only output, run log, at most 3 runs per gold version (§5.10) |
| R11 | The old timeout rule (150 s worst case) breaks NFR-003 | Voice reports over 2 minutes | New deadlines and budgets (S8.md §3.6); P95/P99 latency gate |
| R12 | Voice drafts: an unedited confirmed description shown to operators is identical to the cleaned transcript (PC-1, open) | Citizen may not expect their spoken words to be shared | P1 notice next to Confirm before confirmation, optional edit; this mitigates but doesn't remove the overlap; owner decision + H1 sign-off (S8.md §3.9, R-13) |
| R13 | Long reports exceed encoder length | Missed information at the end | Sliding windows; never truncation; token-length study before any limit (S8.md §3.8) |

---

## 10. Decisions, gates and conflicts

**This section no longer holds decisions.** The consolidated register, with statuses (Approved / Pending Approval / Proposed / Blocked), the gates, the dependency chain and the unresolved technical questions, is in **`docs/plans/S8.md` §5 and §7**. Summary as of 2026-12-13:

- **Approved:** Q2 dataset-driven ML; Q3 strict train/dev/gold separation; **GP-0 gold test ≥ 600** (2026-12-13; the other gold requirements GP-1..GP-10 are Pending Approval and GP-RUN is Blocked, §5.10); Q4 Whisper evaluation only.
- **Resolved conflicts (recommendations, Pending Approval):**
  - **C1** the 12 FR-008 types are the label source of truth (§5.1);
  - **C2** 4 families / 6 checkpoints; separate license rules for research evaluation and production (M-LIC, §4.1);
  - **C3** separate metrics for type, severity, location and abstention; SRS wording kept; NFR-005 interpretation I-1 recommended (§5.7);
  - **C4** severity rubric v0.4 for review: evidence categories, injury scale, explicit decision order, SEV-U/SEV-H/SEV-E/SEV-R (§5.8);
  - **C5** ML location spans, gazetteer validation only; text output, never geocoded (§5.1, LOC-1);
  - **C6** thresholds tuned on dev only (§5.6);
  - **C7** S8a / S8b split (S8.md §2).
- **Technical assumptions under review:** see S8.md §7.2 (A-1 to A-6, R-CLOCK, R-WRITE, R-READ, R-PURGE, PT, PC-1, P1+, L-1..L-6) and §7.7 (U-1 to U-23).

### 10.1 External dependencies
Contributor and annotator availability (U-8); confirmation of the AraBERT, Levanti, MASC, Nâbra and Shami licenses at their primary sources (U-1, U-3); a permission request to UBC-NLP if MARBERTv2 wins on dev (U-2); a production-class host for latency acceptance and production (G-D11); a production-class PostgreSQL 18 database for the purge capacity test P-6 and the DB-TO integration tests (D-1..D-10 incl. D-7A/D-7B), its durability settings (U-22) and scheduler setup (U-23); the owner-approved planning quantities for A_plan(W): mean volume V̄, reference period, A_floor(W), minimum pilot count and δ_plan (U-15; S8.md §3.10); Hugging Face availability for one-time, separately approved downloads (G-D8).

### 10.2 Change log (feasibility revision 9, 2026-12-14; with plan rev. 10)
Scope: synchronization with S8.md rev. 10 (R-CAP, VAL-1, DB-TO). No gold, rubric, model, annotation or speech content changed. **No approval status changed.**

| Area | Original (rev. 8) | Corrected (rev. 9) | Why | Evidence level | Owner approval required? |
|---|---|---|---|---|---|
| §8 edge timeouts row | Called the application deadline "the only guaranteed total limit on the server"; Windows `max_execution_time` > 60 s | The deadline is a cooperative check that interrupts nothing, so not a total limit; the request has no hard upper bound; the FPM kill is the only server-side end for a stuck request and skips `finally` (U-21); the client timeout is the only total limit; Windows ≥ 75 s | Operations without an interrupting timeout (PHP code, `COMMIT`, serialization) can overrun the deadline without a bound | Official docs (PHP manual, nginx) + source (code paths) | Yes (via Q10 / VAL-1) |
| §8 purge and DB row | Pointed to rev. 9 figures; durability implicit | W = 100 + δ_plan (sufficient, not tight); no enforced scheduling bound; empirical δ_obs + b < 5 min; mutex/scheduling check (U-23); `COMMIT` unbounded on server and client; durability configuration-dependent (U-22) | Keep both documents consistent with S8.md rev. 10 | Mathematically derived; source-verified; production unresolved | Yes (via R-CAP, DB-TO) |
| §10.1 external dependencies | A_plan(W) and δ_plan | Lists the rev. 10 planning inputs (V̄, reference period, A_floor, minimum count, δ_plan) plus production durability settings and scheduler setup | Activation prerequisites | Assumptions requiring owner approval; unresolved | Yes (via R-CAP, G-ACTIVATE) |
| §10 summary pointer | "§7.7 (U-1 to U-14)" (stale since rev. 7) | "§7.7 (U-1 to U-23)" | S8.md now lists U-15..U-23 | — | No |
| Change-log numbering | 10.2 = rev. 8 | Newest first: this entry is 10.2; earlier entries renumbered 10.3–10.9, text unchanged | Convention | — | No |

### 10.3 Change log (feasibility revision 8, 2026-12-14; with plan rev. 9)
Scope: synchronization only. The R-CAP (burst-aware envelope μ_h ≥ 12 × A_max(W)), VAL-1 (only ffprobe has an enforced timeout; distinct AI-path errors) and DB-TO (PostgreSQL 18 `COMMIT` not bounded by `statement_timeout`; DB-AMB) corrections live in S8.md rev. 9 §3.6, §3.8 and §3.10. This study's §8 deployment table and §10.1 now point to them. No gold, rubric, model or speech content changed. **No approval status changed.**

| Area | Original (rev. 7) | Corrected (rev. 8) | Why | Evidence level | Owner approval required? |
|---|---|---|---|---|---|
| §8 deployment table | Purge capacity and the DB write limits not mentioned | One row pointing to S8.md rev. 9 (P-6 on a production-class DB; DB-TO tests on PostgreSQL 18) | Keep the two documents synchronized | — | No |
| §10.1 external dependencies | Production-class host only | Adds the owner-approved A_plan(W) and δ_plan (U-15) and the production-class DB for P-6 | Activation prerequisites | Awaiting evidence | Yes (via R-CAP) |

### 10.4 Change log (feasibility revision 7, 2026-12-13; with plan rev. 8)
Scope: gold-assumption clarifications only (audit point 5); issuance (753) and all quotas unchanged. The R-CAP, DB-TO, VAL-1 and measurement corrections are in S8.md rev. 8. **No approval status changed.** The column "Owner approval required?" means whether approval is still needed, never that it was granted.

| Area | Original (rev. 6) | Corrected (rev. 7) | Reason | Decision / gate | Owner approval required? |
|---|---|---|---|---|---|
| r vs h for `no_type` | Unexplained | Rate table states why `no_type` uses r (fewer label dimensions), flagged as an assumption | Make the assumption visible | GP-4, GP-6 / U-16 | Yes |
| `no_type` as hard | Implicit | Stated: every `no_type`-labeled item is hard for GP-6, with its own rejection assumption | Clarity | GP-6 | Yes |
| U-16 | GP-4 needs 84 if h applies | Plus GP-6 planning share needs 88; current-scenario values under h (58.32; 24.4 %); recomputation before collection; U-16 stays open | Complete sensitivity | U-16, GP-10 | Yes |
| Wording | Results could read as guarantees | Results labelled "planning result [E]"; 25.01 % stated as one scenario | No estimate presented as a measurement | GP-6 | — |
| Column name | "Owner approval" | "Owner approval required?" | Clarity | — | No |

### 10.5 Change log (feasibility revision 6, 2026-12-13; with plan rev. 7)
Scope: gold arithmetic (review points 1–2) and evidence-only wording (point 4). Latency, timeouts and purge are in the plan (S8.md §3.6, §3.10). **No approval status changed:** GP-0 Approved; GP-1..GP-10 Pending Approval; GP-RUN Blocked.

| Area | Original inconsistency (rev. 5) | Corrected (rev. 6) | Reason | Decision / gate | Owner approval required? |
|---|---|---|---|---|---|
| Rates | h applied only to the GP-6 line; r used for all other quotas; rates' conditioning unstated | Rate table states which cards each rate applies to; rejection unconditional, the rest conditional on acceptance; new [E] rates s_h = 30 % (hard items) and q = 85 % (hard-tag confirmation) | h must apply wherever hard cards are counted; s and q for hard items were hidden assumptions | GP-10, GP-BOUND | Yes |
| Bound | Mixed forms; no statement on independence or double counting | One proof standard: (1 − rejection) × (1 − Σ conditional losses), exact for the first factor and a union bound for the rest (no independence assumed; overlaps only lower it); additive form shown but not the standard | Reproducible, conservative, explicit | GP-BOUND (new) | Yes |
| GP-0 | 749 × 0.87 = 651.6 | 528 × 0.87 + 144 × 0.80 + 81 × 0.87 = 645.03 (reviewer's 641.55 for 77 `no_type` confirmed) | Different rejection rates | GP-0 (Approved; unchanged) | No |
| GP-3 | 56 × 0.82 = 45.9 | 44 × 0.87 × 0.95 + 12 × 0.80 × 0.95 = 45.49 (additive 45.08), all 12 types identical | Hard cards in every type | GP-3 | Yes |
| GP-5 | Hard cards' level split unstated; with 3 per level, critical 83.04 and low 87.03 fail | Hard/non-hard matrix (36 hard per level); 17 cards moved inside type rows (critical 165, high 175, medium 178, low 154); all levels ≥ 90 (90.14 / 103.54 / 105.45 / 90.21) | Minimal change keeping 56 and 12 hard per type | GP-5, GP-10 | Yes |
| GP-6 | `no_type` drift deducted without checking hard tags; tag confirmation assumed | Count from adjudicated records; type drift doesn't remove a tag; planning credits only guaranteed tags; +4 `no_type` cards (81) → 161.34 ≥ 161.26 (25 %) and ≥ 150; share stated as scenario-dependent; option GP-6b | Owner's question on n; honest lower bound | GP-6, GP-6b (new) | Yes |
| GP-4 / GP-10 | 77 `no_type`, 749 total | 81 `no_type` (27/27/27), 753 total; GP-4 63.42; regions ≈ one sixth of cards; contributor cap checked (900 ≥ 753); rebalancing moves hard cards with the rectangle | Follows from GP-6; region range was sized for 600 | GP-4, GP-10 | Yes |
| Open | — | U-16 (`no_type` rejected at the hard rate → 84 cards needed), U-17 (s_h, q and all planning rates until the pilot) | Sensitivities stated, not hidden | — | — |
| §5.8 | Examples 2 and 18 said "adult, no escalator"; the `missing_person` medium anchor allowed "clearly adult" | "Age not stated; no evidence establishing E1; no escalator applies". Anchor: adult only by stated age or a listed phrase, never inferred from «جارنا», «الشوفير», «رجّال» or grammar. Example 9 says "age stated". All 21 examples re-checked; **no label changed** | Evidence-only rule | C4 / G-RUBRIC | Yes |

### 10.6 Change log (feasibility revision 5, 2026-12-13)
Scope: review findings B, C and the feasibility side of A and F only.
- Header: revision 5; companion plan rev. 6.
- §5.1, §5.3: rubric version v0.4.
- §5.8 (C): rubric v0.4. Example 2 re-graded: a hand burn of unstated extent and «عم يصرّخ من الوجع» don't meet the serious grade → unspecified → SEV-U (`medium` under U-a; was `high`). Example 18 now rests on the stated fracture only. New SEV-R branch in step 3 (resolved, no harm, substantial damage: R-a `low` vs R-b `medium`, recommended R-b, Pending Approval). Example 21 added. Burn and pain evidence rule; owner review points extended. All 21 examples re-checked.
- §5.10 (B): heading GP-0..GP-10 (was GP-0..GP-9). GP-6 counts unique accepted item IDs (≥ 25 % and ≥ 150). GP-10 row updated. Planned composition marked as the target mix. Hard-case table rewritten with one primary phenomenon per card (221 unique hard cards). New constrained rebalancing (rectangle swaps that keep every type row and severity column total, full-matrix validation, owner approval, before collection only). Collection volume rewritten: stated planning rates (r, t, t₀, s, d_c, d_o, n, h); card table 749 (56 per type; 153 critical; 77 `no_type`; was 732 with 136 critical); worst-case checks for GP-0, GP-3, GP-4, GP-5 and GP-6.
- §8: edge timeout row aligned with S8.md §3.6 layered timeouts (Nginx read timeouts are inactivity timers) and §3.8 edge body caps.
- §10: C4 summary v0.4.

### 10.7 Change log (feasibility revision 4, 2026-12-13)
- Header: revision 4; companion plan rev. 5; GP-1..GP-10 Pending Approval.
- §1 item 5: GP-10 named.
- §5.1, §5.3: rubric version v0.3.
- §5.5: gold row points to the quota arithmetic; GP-5 "across the typed set".
- §5.8: rubric v0.3: evidence categories (stated, clearly implied, ambiguous, hedged, missing, conflicting); injury scale with an unspecified grade (SEV-U options); missing evidence never raises; escalators only on evidence-based levels (SEV-E); step 8 limited to ambiguous/hedged adjacent evidence (SEV-H); `traffic_accident`, `medical_emergency`, `fire`, `collapse`, `harassment` anchors aligned; 15 examples re-checked (3 and 14 changed) and 5 added (16–20).
- §5.9: L-1..L-6 pointer.
- §5.10: GP-5 meaning; GP-10 added; planned composition table with row/column arithmetic; hard-case table (156 = 26 %); regions and contributor caps; implausible cells; collection volume (≈ 732 cards); rejection reasons and handling; label-driven top-up rule; planned vs actual composition freeze; GP-RUN wording.
- §6.4: latency row aligned with S8.md §3.6 (18 s / 40 s, 60-second clips); evidence note on the 18 s allocation.
- §8: edge timeout row (request_terminate_timeout, Nginx read timeouts, 75 s; Windows note).
- §9: R10 (GP-7), R12 (PC-1 open).
- §10: summary updated.

### 10.8 Change log (feasibility revision 3, 2026-12-13)
- Header: revision 3; "holds no decision status"; GP-0 only is approved.
- §1 item 2: 4 families / 6 checkpoints; research vs production licensing.
- §4.1: families-vs-checkpoints table with research/production license columns; M-LIC rule; selection rule marked Proposed.
- §5.1: location output is text only, never geocoded.
- §5.3: scope of double annotation (gold GP-1/GP-2; pilot; train/dev proposal AN-TD).
- §5.5: gold row separates GP-0 (Approved) from GP-3..GP-6 (Pending Approval).
- §5.7: micro vs balanced accuracy; gold discipline points to §5.10.
- §5.8: rubric v0.2: evidence rule, time terms, strict 8-step decision order, no de-escalation step, missing-person/fire/gas resolutions, 15 worked examples.
- §5.9: points to the L-1..L-4 limits.
- §5.10: gold protocol: approval table GP-0..GP-9 + GP-RUN, sampling, 13-way accuracy on a stratified set, frozen-candidate protocol — new.
- §7: extractor returns no description; location text only.
- §10: summary updated.

### 10.9 Change log (feasibility revision 2, 2026-12-13)
- Header: revision, decision-status pointer, approved items.
- §1 items 3, 5, 8, 9: three outputs + G-D1 comparison, dev-only thresholds; gold ≥ 600 approved, no synthetic data; independent versions and activation gates; new findings (latency conflict, description privacy).
- §4.1: AraBERT rows (license condition), selection rule (C2, G-D2).
- §5.1: slug table (C1), `no_type` abstention, ML location (C5), description cleanup.
- §5.2 item 3: no synthetic data (G-D5).
- §5.3: rubric pointer, provenance and consent fields (G-D4), tooling evaluation (G-D6).
- §5.5: gold minimum marked Approved.
- §5.6: G-D1 comparison, dev-only thresholds (C6), windowing.
- §5.7: rewritten — separate metrics per output, abstention metrics, NFR-005 options I-1/I-2/I-3, non-NFR acceptance targets.
- §5.8: severity rubric v0.1 — new. §5.9: input length pointer — new.
- §6: independence statement (G-D7); §6.4 language forced vs auto on dev, latency budget row.
- §7: diagram labels (versions, gates, dev thresholds, G-D1); interface rules (gates, quota, versions, deadlines, windowing).
- §8: concurrency row (new deadlines), storage paths row (G-D12/Q11), edge limits row.
- §9: R11–R13 added.
- §10: replaced by a pointer to the S8.md register.

---

## 11. Sources (read 2026-12-11/12)

- Nâbra paper (ArabicNLP 2023): https://aclanthology.org/2023.arabicnlp-1.2/ ; Currasat portal: https://sina.birzeit.edu/currasat/ (TLS error on fetch; license from search result)
- Kawarith repo: https://github.com/alaa-a-a/kawarith ; paper: https://aclanthology.org/2021.wanlp-1.5/
- Crisis Detection from Arabic Tweets (2019): https://aclanthology.org/W19-5609/
- Levanti card: https://huggingface.co/datasets/guymorlan/levanti/blob/main/README.md ; HF API license field (`cc-by-sa-4.0`)
- Shami: https://aclanthology.org/L18-1576 ; Masader catalog: https://huggingface.co/datasets/arbml/masader
- SYRA card and LICENSE: https://huggingface.co/datasets/Overtech/syrian-arabic-speech-dataset
- MASC: https://ieee-dataport.org/open-access/massive-arabic-speech-corpus-masc ; HF mirror: https://huggingface.co/datasets/abdusah/masc
- Casablanca: https://arxiv.org/abs/2410.04527 ; https://huggingface.co/datasets/UBC-NLP/Casablanca
- LDC Levantine: https://catalog.ldc.upenn.edu/LDC2005S14 , https://catalog.ldc.upenn.edu/LDC2006S29 , https://catalog.ldc.upenn.edu/LDC2007S02
- Arabic Little STT: https://arxiv.org/pdf/2510.23319
- Open Universal Arabic ASR Leaderboard: https://arxiv.org/html/2412.13788v1 ; https://github.com/Natural-Language-Processing-Elm/open_universal_arabic_asr_leaderboard
- Models: https://huggingface.co/CAMeL-Lab/bert-base-arabic-camelbert-mix , https://huggingface.co/CAMeL-Lab/bert-base-arabic-camelbert-da , https://huggingface.co/UBC-NLP/MARBERTv2 , https://huggingface.co/UBC-NLP/MARBERT , https://github.com/UBC-NLP/marbert , https://huggingface.co/aubmindlab/bert-base-arabertv02-twitter , https://huggingface.co/aubmindlab/bert-base-arabertv02 , https://github.com/aub-mind/arabert , https://huggingface.co/FacebookAI/xlm-roberta-base
- Whisper weights: https://huggingface.co/mobiuslabsgmbh/faster-whisper-large-v3-turbo , https://huggingface.co/Systran/faster-whisper-large-v3 , https://huggingface.co/Systran/faster-whisper-medium ; faster-whisper model map: https://github.com/SYSTRAN/faster-whisper/blob/master/faster_whisper/utils.py ; faster-whisper 1.2.1 requirements: https://pypi.org/project/faster-whisper/1.2.1/
- Package versions: PyPI index queried 2026-12-11/12 (`pip index versions`).
