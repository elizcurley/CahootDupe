# Midtown House Trivia — Editorial and item development standard

## Philosophy
A well-crafted question should reward recognition, inference or knowledge, and make a missed answer interesting. We are not trying to measure general intelligence. Write for intellectually curious adults at a bar, with different backgrounds. Avoid easy-by-childhood standards, arbitrary dates, misleading stems, and simple rephrasings of existing items. Source facts, not copyrighted quiz wording. Prefer official institutions, reference works, primary sources, scholarly literature, museums, and reliable specialist sources. Check contradictory or time-sensitive facts against multiple independent sources; date-stamp where necessary.

## Blueprint
| Tier | Per 60 | Provisional b-like target | Initial expected proportion correct (illustrative, not a calibration) |
|---|---:|---:|---|
| Accessible | 8 | -2 | 0.80–0.90 |
| Approachable | 12 | -1 | 0.65–0.80 |
| Moderate | 20 | 0 | 0.45–0.65 |
| Challenging | 14 | +1 | 0.30–0.45 |
| Stretch | 6 | +2 | 0.20–0.35 |

Proportion bands are pragmatic editorial expectations, not mathematical translations of b; random guessing across four options yields 0.25 on average if all are equally attractive. Low observed p is a review signal, not a goal. Difficulty is distinct from cognitive demand: recognition, recall, inference, application, synthesis. The intended audience and actual performance are the reference, not a school grade. Maintain these distributions across the three large collections; narrow themed batches may target specific tiers. Aim for topic variety and avoid close concept repeats.

## Batch production
1. In the bank choose **Plan a batch**. Select theme, count, difficulty, reasoning level and direction. Copy the research brief into ChatGPT or a research workflow, or write independently. It includes existing concepts/stems for comparison. Do not send private analytics or tokens.
2. Research the facts first, writing original question text after collecting sources. Record the URL and source locator, explanation, concept fingerprint (e.g. `planet-venus-sidereal-rotation`), cognitive demand and rationale for each distractor. A single factual source does not prove all alternatives are wrong; check them as necessary.
3. Save the output as UTF-8 CSV. The supplied `candidate-batch.csv` demonstrates the required fields. Use `python tools/review_batch.py candidate.csv --bank current-export.csv` to flag exact/near duplicates, incomplete metadata, weak choice lengths, and repeated concepts. Flags are aids, not automatic rejection. Excel files can be exported to CSV or converted with `tools/xlsx_to_csv.py` (requires openpyxl).
4. Import (max 500 per batch). All imported items become draft; duplicates of normalized stems or existing IDs are blocked atomically. Editing is separate from importing. Exact concepts and semantic overlap require editorial judgment; the CLI only uses lexical similarity.
5. Independently read each source and assess the stem, all options, explanation, distractor plausibility, accessibility, audience fit, cognitive demand and provisional difficulty. Record reviewer/date and source locator. Review the bank before marking active. A revised item should be reviewed again, and its new version should not be combined with the old one in analysis. Status active means human editorial approval, not psychometric validity.
6. Casual TV and competition select active items by default. Draft preview is opt-in and should never be used for an official scored event. The original 180 seed items are drafts, including the four previously source-checked items that lack the new approval metadata. Build a robust approved pool before launch.

## Quality checklist
- One unambiguously correct answer, all options comparable in grammar and specificity.
- No implausible joke answer, grammatical clue, double negative, all/none of the above, or repeated correct-answer position.
- Readable from across a bar; aim for question <= 180 characters, answer <= 65, explanation <= 180 (hard limits on stem/answer are looser for exceptions). Review exceptions visually.
- No artificial difficulty through obscure isolated statistics, arbitrary dates, or deliberate word traps. Difficult items can ask about connections rather than obscure names.
- Explanation teaches something meaningful, not merely repeating the correct option.
- Avoid recycled concepts, answers and phrasing even if exact strings differ. Separate related items in time.
- Record source dates for time-sensitive facts. Verify both key and distractors independently; use two sources for contested claims.

## Data and analysis
Server logs round, game ID, anonymous game-scoped participant ID, item ID and version, canonical option, displayed position, correctness, omission, response time (server elapsed active answering time, including network latency), score, and timing/scoring settings. Exposure logs include casual and competitive usage; the admin display reports lifetime exposure count and current-version answered-item statistics. Exports include item versions and pseudonymous responses. No player names in response export. Names remain in saved room state; set a retention policy before production use. Do not use speed-weighted score to estimate ability. Treat omissions separately and report denominator explicitly. Avoid collecting identifiable data.

Use CTT first: response counts, observed p (among answered), omission fraction, distractor choice proportions, corrected item–rest correlation on sufficiently comparable same-form, same-version complete sessions, and response time. Flag sparse counts as insufficient evidence; thresholds such as n<30 or p<.25, p>.90, negative discrimination, near-zero distractor uptake are **review flags**, not retirement rules. At least 100–200 comparable responses is a sensible exploratory goal, not a guarantee of stable parameters. Item–rest correlations should use accuracy, excluding the target item, and should be interpreted within topic/form when possible. Data are nested within games and socially influenced; casual exposure does not provide response data.

Eventually consider Rasch/1PL or 2PL only when the response matrix has adequate connectedness and data support dimensionality, independence, fit, and sample-size checks. Mixed-domain trivia is multidimensional. A 3PL guessing parameter is not automatically 0.25; fitting it is data-intensive. Do not claim measured intelligence or stable participant ability. Consider linking via anchor items across planned competitive games; repeated exposure, team consultation, self-selection, missingness and response-time constraints matter. Keep calibration data separate from public leaderboard scores. No automatic IRT parameter fitting or adaptive difficulty is implemented in this release.

References for editorial/analysis approach:
- https://www.cs.cas.cz/comps/PsychometricsBook/chapters/chapter5/chap5_item_analysis.html (CTT, distractor analysis)
- https://doi.org/10.1002/ets2.12275 (distractor models)
- https://www.frontiersin.org/journals/education/articles/10.3389/feduc.2019.00045/full (multidimensionality)
