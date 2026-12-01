LOG ANALYZER ERROR TEST DATASET
Synthetic fixtures; all IPs, IDs, hosts, and provider names are fictional/documentation examples.

12 files: 2 per diagnosis category.
01_code_exceptions: Python KeyError; Java/Spring NullPointerException.
02_database_failures: connection pool exhaustion; deadlock and missing table.
03_network_http_5xx: Nginx 502/upstream refused; HTTP 504/read timeout.
04_third_party_api_failures: JSONL payment provider timeout; HTTP 429 rate limit.
05_security_attacks: SSH repeated failed logins; JSONL HTTP 401 credential spike.
06_data_parsing_errors: malformed JSON; malformed XML.

Testing tips:
- Preserve original line numbers and cite original evidence.
- Distinguish primary errors from context and normal INFO events.
- Keep independent failures as separate incidents.
- Group repeated authentication failures into one security finding.
- Do not treat anomaly scores as calibrated probabilities.
- Separate observed facts from inferred causes.
