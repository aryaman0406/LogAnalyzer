"""Bounded ReAct-style investigation loop with explicit state machine and grounded evidence."""
from __future__ import annotations
import asyncio, json, logging, os, re, time, uuid
from api.services.ml_model_client import get_ml_model_client, MlResult
from agent.rag import get_rag_pipeline
from pathlib import Path
from typing import Any, Callable

logger = logging.getLogger(__name__)

from agent.cache import DiagnosisCache, analyze_log_offline, extract_error_signature
from agent.llm import LLMClient
from agent.prompts import SYSTEM_PROMPT
from agent.state import InvestigationState
from agent.tools import TOOL_SCHEMAS, execute_tool, log_stats, normalize_log_line, set_current_ml_result

ROOT = Path(__file__).resolve().parents[1]

def validate_report(text: str, log_text: str = "", is_internal_repo_log: bool = True) -> dict[str, Any]:
    """Parse final JSON, calibrate confidence, normalize secondary incidents, and flag ungrounded citations."""
    match = re.search(r"\{[\s\S]*\}", text)
    if not match: raise ValueError("model response did not contain JSON")
    report = json.loads(match.group(0))

    # Normalize plural/singular fields and synonyms
    if "suggested_fix" not in report and "recommendation" in report:
        report["suggested_fix"] = report["recommendation"]
    if "affected_file" not in report and "affected_files" in report and report["affected_files"]:
        report["affected_file"] = report["affected_files"][0]
    if "affected_function" not in report and "affected_functions" in report and report["affected_functions"]:
        report["affected_function"] = report["affected_functions"][0]
    if "confidence" not in report:
        report["confidence"] = None
    if "evidence" not in report:
        report["evidence"] = []

    required = {"root_cause", "evidence", "suggested_fix", "affected_file", "affected_function"}
    if not required.issubset(report): raise ValueError(f"missing report fields: {sorted(required - set(report))}")
    if report.get("confidence") is not None:
        report["confidence"] = max(0.0, min(1.0, float(report["confidence"])))
    report["severity"] = report.get("severity", "high")
    report["affected_service"] = report.get("affected_service", "sample_app" if is_internal_repo_log else "external_service")

    # Normalize secondary_incidents
    raw_secondary = report.get("secondary_incidents")
    if not isinstance(raw_secondary, list):
        raw_secondary = []
    report["secondary_incidents"] = [
        {
            "title": str(item.get("title", "Secondary incident")),
            "severity": str(item.get("severity", "medium")),
            "root_cause": str(item.get("root_cause", "")),
            "evidence_ref": str(item.get("evidence_ref", "")),
            "suggested_fix": str(item.get("suggested_fix", "")),
        }
        for item in raw_secondary
        if isinstance(item, dict) and item.get("root_cause")
    ]

    # Normalize evidence list
    if not isinstance(report.get("evidence"), list):
        report["evidence"] = []
    normalized_evidence = []
    for ev in report["evidence"]:
        if isinstance(ev, dict):
            normalized_evidence.append(ev)
        elif isinstance(ev, str):
            normalized_evidence.append({"type": "log", "reference": "general", "detail": ev})
    report["evidence"] = normalized_evidence

    affected_file_str = str(report.get("affected_file") or "")
    target = ROOT / affected_file_str
    hallucinations = []
    repo_verified = False

    is_repo_source = bool(
        is_internal_repo_log
        and target.is_file()
        and target.suffix in {".py", ".js", ".ts", ".tsx"}
        and not str(affected_file_str).startswith("data/uploads")
    )

    if is_repo_source:
        repo_verified = True
        source = target.read_text(encoding="utf-8", errors="replace")
        func_name = report.get("affected_function")
        if func_name and func_name not in {"unknown", "N/A", "none"}:
            if not re.search(rf"\bdef\s+{re.escape(func_name)}\s*\(", source):
                found_in_modes = any(re.search(rf"\bdef\s+{re.escape(func_name)}\s*\(", p.read_text(encoding="utf-8", errors="replace"))
                                    for p in (ROOT / "sample_app" / "incident_modes").glob("*.py"))
                if not found_in_modes:
                    hallucinations.append(f"function does not exist in cited file: {func_name}")
    else:
        # External log or non-repo source file
        base_name = Path(affected_file_str).name if affected_file_str else ""
        tokens = [t.strip().strip("'\"") for t in re.split(r"[\s/,]+", affected_file_str) if len(t.strip()) > 2]
        in_log = bool(
            log_text and (
                (affected_file_str and affected_file_str in log_text)
                or (base_name and base_name in log_text)
                or any(tok in log_text for tok in tokens)
                or str(affected_file_str).startswith("data/uploads")
            )
        )
        if not is_internal_repo_log:
            if in_log or not affected_file_str or affected_file_str in {"unknown", "N/A", "none"}:
                report["source_scope"] = "external_log"
            elif affected_file_str.startswith(("/etc/", "/var/log/")):
                report["source_scope"] = "external_unavailable"
            else:
                report["source_scope"] = "external_unavailable"
                hallucinations.append(f"cited external file not found in repo or log: {report['affected_file']}")
        else:
            hallucinations.append(f"file does not exist: {report['affected_file']}")

    report["hallucination_warnings"] = hallucinations

    # Calibrate confirmation_status & confidence against actual verification scope
    raw_status = str(report.get("confirmation_status", "")).lower()
    if hallucinations:
        report["confirmation_status"] = "inferred"
        if report["confidence"] is not None:
            report["confidence"] = min(report["confidence"], 0.55)
        report["confidence_basis"] = "penalized for unverified file/function citations"
    elif repo_verified:
        report["confirmation_status"] = raw_status if raw_status in {"confirmed", "likely"} else "confirmed"
        report["confidence_basis"] = "repo-and-log verified confidence"
    else:
        has_stack_trace = bool(re.search(r"(Exception|Traceback|at\s+\S+\s*\(|:\d+\))", log_text))
        report["confirmation_status"] = raw_status if raw_status in {"confirmed", "likely", "inferred"} else ("likely" if has_stack_trace else "inferred")
        cap = 0.85 if has_stack_trace else 0.78
        if report["confidence"] is not None:
            report["confidence"] = min(report["confidence"], cap)
        report["confidence_basis"] = "log-only inference (external source unavailable)"

    return report

class Investigator:
    """Run evidence-driven investigation loop with explicit state tracking and streaming."""
    def __init__(self, max_steps: int = 15):
        self.max_steps = max(1, min(max_steps, 30))

    def investigate(self, query: str, *, log_file: str = "data/logs/sample_app.jsonl", use_tools: bool = True,
                    use_anomaly_detector: bool = True, on_event: Callable[[dict], None] | None = None,
                    provider: str | None = None, model: str | None = None,
                    incident_id: str | None = None) -> dict[str, Any]:
        trace_id = str(uuid.uuid4())
        trace_dir = ROOT / "data" / "traces"
        trace_dir.mkdir(parents=True, exist_ok=True)
        trace_path = trace_dir / f"{trace_id}.jsonl"
        events = []
        investigation_start_time = time.perf_counter()

        if incident_id is None:
            incident_id = os.getenv("ACTIVE_INCIDENT", None)
        if not incident_id and "INC-" in query:
            inc_match = re.search(r"INC-\d{2}", query)
            if inc_match: incident_id = inc_match.group(0)

        # Initialize explicit investigation state machine
        state = InvestigationState(incident_id=incident_id)
        state.add_hypothesis(f"Investigating root cause for {incident_id or 'incident'}")

        def emit(kind: str, step: int, content: Any):
            event = {"type": kind, "step": step, "timestamp": time.time(), "content": content}
            events.append(event)
            with trace_path.open("a", encoding="utf-8") as out:
                out.write(json.dumps(event, ensure_ascii=False) + "\n")
            if on_event:
                on_event(event)

        try:
            client = LLMClient(provider=provider, model=model)
        except Exception as exc:
            emit("error", 0, {"message": str(exc)})
            state.status = "failed"
            raise

        schemas = TOOL_SCHEMAS if use_tools else []
        if not use_anomaly_detector:
            schemas = [s for s in schemas if s["function"]["name"] != "detect_anomalies"]

        # Single call to ML Model Client for the incident log
        log_text = ""
        resolved_log_path = (ROOT / log_file).resolve()
        if resolved_log_path.is_file():
            try:
                log_text = resolved_log_path.read_text(encoding="utf-8", errors="replace")
            except Exception:
                log_text = ""

        ml_client = get_ml_model_client()
        t_ml_start = time.perf_counter()
        try:
            try:
                running_loop = asyncio.get_running_loop()
            except RuntimeError:
                running_loop = None

            if running_loop and running_loop.is_running():
                import concurrent.futures
                with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
                    ml_result = pool.submit(lambda: asyncio.run(ml_client.predict(log_text, top_k=10))).result()
            else:
                ml_result = asyncio.run(ml_client.predict(log_text, top_k=10))
        except Exception as exc:
            ml_result = MlResult(available=False, reason=f"client execution error: {type(exc).__name__}")
        set_current_ml_result(ml_result)
        ml_duration = time.perf_counter() - t_ml_start
        logger.info("[TIMING] Phase: ML call | duration=%.3fs | available=%s", ml_duration, ml_result.available)

        # Severity-aware post-processing for external ML ranking:
        # The Render model is trained on Travis CI logs only and may rank normal INFO/200 lines
        # above ERROR/FATAL/security lines on other log formats. Boost critical/security lines
        # and surface a clear warning when out-of-distribution ranking occurs.
        if ml_result.available and ml_result.top_lines:
            def _line_priority(item: dict[str, Any]) -> tuple[int, float]:
                norm = normalize_log_line(str(item.get("text", "")))
                lvl = norm.get("level", "")
                if norm.get("security_signal"):
                    return (3, float(item.get("score", 0.0)))
                if lvl in {"CRITICAL", "FATAL", "ERROR"}:
                    return (2, float(item.get("score", 0.0)))
                if lvl == "WARN":
                    return (1, float(item.get("score", 0.0)))
                return (0, float(item.get("score", 0.0)))

            first_prio = _line_priority(ml_result.top_lines[0])[0]
            max_prio = max(_line_priority(t)[0] for t in ml_result.top_lines)
            if max_prio > first_prio and first_prio == 0:
                ml_result.warnings.append(
                    "External ML model (trained on Travis CI) ranked normal INFO/200 lines above critical/security lines; re-ordered by severity."
                )
                ml_result.top_lines = sorted(ml_result.top_lines, key=_line_priority, reverse=True)

        # Retrieve RAG context if available
        rag_block = ""
        t_rag_start = time.perf_counter()
        rag_hits = []
        try:
            rag_pipeline = get_rag_pipeline()
            rag_hits = rag_pipeline.query(query, top_k=2)
            if rag_hits:
                formatted_hits = "\n".join(f"- [{h.get('source', 'doc')}]: {h.get('content', '')[:300]}" for h in rag_hits)
                rag_block = f"Retrieved Technical Documentation (RAG):\n{formatted_hits}"
        except Exception:
            rag_block = ""
        rag_duration = time.perf_counter() - t_rag_start
        logger.info("[TIMING] Phase: RAG retrieval | duration=%.3fs | hits=%d", rag_duration, len(rag_hits))

        # Pre-compute normalized log summary (handles JSONL, Apache, SSH/syslog, Java/Python, plaintext)
        stats_block = ""
        if resolved_log_path.is_file():
            try:
                stats_block = f"Normalized Log Summary:\n{log_stats(log_file)}"
            except Exception:
                stats_block = ""

        ml_prompt_block = ml_result.as_prompt_block(max_lines=10)
        context_parts = []
        if stats_block:
            context_parts.append(stats_block)
        if rag_block:
            context_parts.append(rag_block)
        if ml_prompt_block:
            context_parts.append(ml_prompt_block)

        context_prompt = ("\n\nContext:\n" + "\n\n".join(context_parts)) if context_parts else ""

        messages = [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": f"Investigate this incident: {query}\nLog file: {log_file}\nTools enabled: {use_tools}; anomaly detector enabled: {use_anomaly_detector}.{context_prompt}"}
        ]
        notes = ""

        # Cap steps at 5 if ML ranking is available and provides clear suspect lines
        effective_max_steps = self.max_steps
        if ml_result.available and ml_result.top_lines:
            effective_max_steps = min(self.max_steps, 5)

        for step in range(1, effective_max_steps + 1):
            t_turn_start = time.perf_counter()
            emit("thought", step, {"summary": f"Reviewing evidence (hypotheses: {len(state.hypotheses)}, evidence: {len(state.evidence)}) and choosing next investigation action."})
            
            # If on the final allowed step, prompt the model to synthesize the final JSON report rather than calling more tools
            current_schemas = schemas
            if step == effective_max_steps:
                current_schemas = []
                messages.append({"role": "user", "content": "You have gathered sufficient evidence or reached the step limit. Conclude the investigation now and output ONLY the final JSON report following the Output Format."})

            t_llm_start = time.perf_counter()
            result = client.complete(messages, current_schemas)
            llm_duration = time.perf_counter() - t_llm_start
            logger.info("[TIMING] Phase: LLM call | step=%d | provider=%s | duration=%.3fs", step, client.provider, llm_duration)
            calls = result["tool_calls"]

            is_internal_repo_log = ("sample_app" in log_file or "INC-" in (incident_id or "") or "sample" in log_file)

            if not calls:
                # ---- Cache + offline fallback injection ----
                diag_cache = DiagnosisCache()
                is_external = not is_internal_repo_log
                sig_hash, sig_preview = extract_error_signature(log_text) if log_text else ("", "")
                cached_report = diag_cache.get(sig_hash) if sig_hash else None
                llm_used_fallback = bool(getattr(client, "llm_fallback", {}).get("used")) or client.provider in {"diagnostic", "local", "offline"}

                report: dict[str, Any] = {}
                if not llm_used_fallback:
                    try:
                        report = validate_report(result["text"], log_text=log_text, is_internal_repo_log=is_internal_repo_log)
                        report["incident_id"] = incident_id
                    except Exception as parse_err:
                        logger.warning("Failed to parse LLM report (%s); falling back to offline analysis", parse_err)
                        report = {}

                    if report.get("root_cause") and "sample" not in str(report.get("root_cause", "")).lower():
                        if sig_hash and client.provider in {"gemini", "google"}:
                            diag_cache.put(sig_hash, sig_preview, report)
                            logger.info("[CACHE] PUT sig=%s — stored Gemini diagnosis", sig_hash[:12])
                    else:
                        llm_used_fallback = True

                if llm_used_fallback:
                    if cached_report and is_external:
                        # Cache HIT: reuse a previously verified Gemini diagnosis
                        logger.info("[CACHE] HIT sig=%s — returning cached diagnosis", sig_hash[:12])
                        report = dict(cached_report)
                        report["incident_id"] = incident_id
                        report["llm_fallback"] = {
                            "used": True,
                            "reason": "Gemini API unavailable; returning cached verified diagnosis",
                            "cached": True,
                            "signature_preview": sig_preview,
                        }
                        report.setdefault("confidence_basis", "cached verified Gemini diagnosis")
                        report.setdefault("confirmation_status", "confirmed")
                    elif is_external and log_text:
                        # Cache MISS on external log — run offline rule engine
                        logger.info("[CACHE] MISS sig=%s — running offline rule engine", sig_hash[:12] if sig_hash else "n/a")
                        report = analyze_log_offline(log_text, log_file=log_file)
                        report["incident_id"] = incident_id
                    else:
                        report = validate_report(result["text"], log_text=log_text, is_internal_repo_log=is_internal_repo_log)
                        report["incident_id"] = incident_id

                if "confidence_basis" not in report:
                    if client.provider in {"diagnostic", "local", "offline"}:
                        report["confidence_basis"] = "offline fallback, no calibrated confidence"
                    elif client.provider in {"gemini", "google"}:
                        report["confidence_basis"] = "LLM self-assessed confidence"
                elif client.provider in {"diagnostic", "local", "offline"}:
                    report["confidence_basis"] = "offline fallback, no calibrated confidence"

                # Merge duplicate evidence that points to the same line into one item listing both sources
                import re as _re
                def _extract_line_no(ev_item: dict) -> int | None:
                    ref_val = str(ev_item.get("reference", ""))
                    det_val = str(ev_item.get("detail", ""))
                    # Check reference or detail for line numbers
                    for s in (ref_val, det_val):
                        m = _re.search(r"(?:line\s*|L|:)(\d+)", s, _re.IGNORECASE)
                        if m:
                            try:
                                return int(m.group(1))
                            except ValueError:
                                pass
                    return None

                merged_evidence = []
                seen_custom_ml = False
                seen_anomaly = False
                existing_items = list(report.get("evidence", [])) + list(state.evidence)
                is_internal_repo_log = ("sample_app" in log_file or "INC-" in (incident_id or "") or "sample" in log_file)

                merged_by_line: dict[int, dict] = {}
                non_line_evidence: list[dict] = []

                for ev in existing_items:
                    if not isinstance(ev, dict):
                        continue
                    ev_type = ev.get("type")
                    ref = str(ev.get("reference", ""))
                    detail = str(ev.get("detail", ""))

                    # Drop git evidence if the log does not belong to this repo
                    if ev_type == "git" and not is_internal_repo_log:
                        continue

                    # Drop vague code items without concrete file and line
                    if ev_type == "code":
                        if ref in {"source", "git", "README.md"} or not (":" in ref and any(c.isdigit() for c in ref.split(":")[-1])):
                            continue

                    # Deduplicate custom_ml without line number into at most one item
                    if ev_type == "custom_ml":
                        if seen_custom_ml:
                            continue
                        seen_custom_ml = True

                    # Deduplicate anomaly into at most one item (and verify applicable)
                    if ev_type == "anomaly":
                        if seen_anomaly or "not applicable" in detail.casefold():
                            continue
                        seen_anomaly = True

                    line_num = _extract_line_no(ev)
                    if line_num is not None and line_num > 0 and ev_type in {"log", "custom_ml", "log + ML rank"}:
                        source_label = "ML rank" if "ml" in ev_type.lower() else "log"
                        if line_num not in merged_by_line:
                            merged_by_line[line_num] = {
                                "type": "log + ML rank" if source_label == "ML rank" else "log",
                                "reference": f"line {line_num}",
                                "detail": detail,
                                "sources": [source_label],
                                "timestamp": ev.get("timestamp", time.time())
                            }
                        else:
                            existing_merge = merged_by_line[line_num]
                            if source_label not in existing_merge.get("sources", []):
                                existing_merge.setdefault("sources", []).append(source_label)
                            existing_merge["type"] = "log + ML rank"
                            existing_merge["source"] = " + ".join(sorted(existing_merge["sources"]))
                            if len(detail) > len(existing_merge.get("detail", "")):
                                existing_merge["detail"] = detail
                    else:
                        if not any(e.get("reference") == ref for e in non_line_evidence):
                            non_line_evidence.append(ev)

                for item in merged_by_line.values():
                    if "sources" in item:
                        item["source"] = " + ".join(item["sources"])
                    merged_evidence.append(item)

                for item in non_line_evidence:
                    if not any(e.get("reference") == item.get("reference") for e in merged_evidence):
                        merged_evidence.append(item)

                report["evidence"] = merged_evidence
                llm_fallback_info = getattr(client, "llm_fallback", {"used": False, "reason": None})
                if result.get("llm_fallback"):
                    llm_fallback_info = result["llm_fallback"]
                report["llm_fallback"] = llm_fallback_info

                report["tools_used"] = state.tools_used
                state.set_final_diagnosis(
                    diagnosis=report["root_cause"],
                    affected_files=[report["affected_file"]] if report.get("affected_file") else [],
                    affected_functions=[report["affected_function"]] if report.get("affected_function") else [],
                    confidence=report.get("confidence"),
                    confidence_basis=report.get("confidence_basis"),
                    recommendation=report["suggested_fix"],
                    severity=report.get("severity", "high")
                )

                ml_ranking_dict = {
                    "available": ml_result.available,
                    "model_version": ml_result.model_version,
                    "top_lines": ml_result.top_lines,
                    "reason": ml_result.reason,
                    "warnings": ml_result.warnings
                }
                report["ml_ranking"] = ml_ranking_dict

                turn_duration = time.perf_counter() - t_turn_start
                total_duration = time.perf_counter() - investigation_start_time
                logger.info("[TIMING] Phase: Agent turn | step=%d (final synthesis) | duration=%.3fs", step, turn_duration)
                logger.info("[TIMING] Investigation complete | total_duration=%.3fs", total_duration)

                emit("final", step, report)
                return {
                    "id": trace_id,
                    "result": report,
                    "trace": events,
                    "trace_file": str(trace_path.relative_to(ROOT)),
                    "state": state.to_dict(),
                    "ml_ranking": ml_ranking_dict,
                    "llm_fallback": llm_fallback_info
                }

            if not use_tools:
                raise ValueError("provider requested tools while tool access is disabled")

            tool_results = []
            for call in calls:
                args = call["arguments"]
                emit("tool_call", step, {"name": call["name"], "arguments": args})
                output = execute_tool(call["name"], args, ml_result=ml_result)
                summary = output[:260]
                emit("tool_result", step, {"name": call["name"], "preview": summary, "result": output})
                
                # Update Investigation State Machine with grounded evidence
                state.record_tool_call(step, call["name"], args, summary)
                is_internal_repo_log = ("sample_app" in log_file or "INC-" in (incident_id or "") or "sample" in log_file)
                if call["name"] in {"read_logs", "grep_logs"}:
                    for line in output.splitlines():
                        norm_out = normalize_log_line(line)
                        if norm_out.get("security_signal") or norm_out.get("level") in {"ERROR", "CRITICAL", "FATAL"} or "error=" in line or "error occurred" in line.casefold() or "exited with 1" in line.casefold():
                            ref = args.get("file", log_file)
                            line_match = re.match(r"^(\d+):\s", line)
                            if line_match:
                                ref = f"line {line_match.group(1)}"
                            elif '"line_no":' in line:
                                ln_m = re.search(r'"line_no":\s*(\d+)', line)
                                if ln_m:
                                    ref = f"line {ln_m.group(1)}"
                            clean_detail = line
                            try:
                                parsed = json.loads(line)
                                if isinstance(parsed, dict) and parsed.get("message"):
                                    clean_detail = parsed["message"]
                            except Exception:
                                pass
                            state.add_evidence("log", ref, clean_detail[:200], source="Application Logs")
                            break
                elif call["name"] == "detect_anomalies":
                    try:
                        anom_data = json.loads(output)
                        state.record_anomaly(anom_data)
                    except Exception:
                        pass
                elif call["name"] == "predict_custom_ml":
                    try:
                        ml_data = json.loads(output)
                        state.record_ml_prediction(ml_data)
                    except Exception:
                        pass
                elif call["name"] == "search_docs":
                    state.add_evidence("rag", args.get("query", "docs"), summary[:200], source="Technical RAG")
                elif call["name"] in {"git_log", "git_diff"}:
                    if is_internal_repo_log:
                        state.add_evidence("git", args.get("commit", args.get("path", "git")), summary[:200], source="Git History")
                elif call["name"] == "read_file":
                    p = args.get("path", "")
                    s_line = args.get("start_line", 1)
                    if p and p != "source":
                        state.add_evidence("code", f"{p}:{s_line}", summary[:200], source="Source Code")
                elif call["name"] == "search_code":
                    # Only add if hits contain concrete file and line
                    for line in output.splitlines():
                        if ":" in line and not line.startswith("No matches"):
                            parts = line.split(":", 2)
                            if len(parts) >= 2 and parts[1].strip().isdigit():
                                state.add_evidence("code", f"{parts[0].strip()}:{parts[1].strip()}", line[:200], source="Source Code")
                                break

                notes = (notes + f"\n{call['name']}: {summary}")[-3000:]
                if client.provider in {"gemini", "google"}:
                    tool_results.append(f"Tool {call['name']} result: {output}")

            if client.provider in {"gemini", "google"}:
                messages.append({"role": "user", "content": "\n".join(tool_results)})
            messages.append({"role": "user", "content": f"Investigation notes so far (evidence summaries):{notes}"})

            turn_duration = time.perf_counter() - t_turn_start
            logger.info("[TIMING] Phase: Agent turn | step=%d | tool_calls=%d | duration=%.3fs", step, len(calls), turn_duration)

        raise RuntimeError(f"agent reached max_steps={effective_max_steps} without a final answer")
