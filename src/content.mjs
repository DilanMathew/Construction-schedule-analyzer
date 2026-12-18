// SEO content: DCMA 14-point metric pages, pillar guide and practitioner guides.
export const METRICS = [
  {
    n: 1, slug: 'missing-logic', name: 'Missing Logic (Open Ends)', threshold: '≤ 5% of incomplete activities',
    short: 'Every incomplete activity should have at least one predecessor and one successor.',
    formula: 'Incomplete activities without a predecessor, a successor or both ÷ total incomplete activities.',
    why: `Logic is what turns a list of activities into a schedule. An activity with no successor can slip indefinitely without moving anything else, so its delay is invisible to the critical path. An activity with no predecessor starts as soon as the data date allows, which usually means its dates are fiction. Open ends are the most common reason a critical path looks shorter and healthier than the project really is.`,
    causes: ['Activities added late in an update without being tied in.', 'Successors deleted when scope was removed, leaving the predecessor dangling.', 'Procurement or permit activities that were never linked to the installation work they enable.', 'Imported or copied fragments from another project.'],
    find: `In P6, run <em>Tools › Schedule</em> with the schedule log enabled: the log lists activities without predecessors or successors. You can also add the <em>Predecessors</em> and <em>Successors</em> columns and filter for blanks. XERcheck lists every open end with its WBS, dates and float, and says whether the predecessor, the successor or both are missing.`,
    fix: ['Tie every activity to the work that genuinely drives it and the work it enables. Avoid linking to a project start or finish milestone just to close the gap.', 'Only the project start milestone should lack a predecessor, and only the completion milestone should lack a successor.', 'After closing open ends, re-check the critical path and total float. Both usually change, often revealing the true driving path.'],
    faq: [['Do milestones count?', 'Yes. Milestones need logic too. The exception is the project start and finish milestones, which may legitimately have open ends; some reviewers exclude them from the count.'], ['Does an SS-only successor close the open end?', 'Technically yes, but an activity whose finish drives nothing (only SS successors) is a “dangling finish”. XERcheck reports these separately because they hide delays in the same way.']],
  },
  {
    n: 2, slug: 'leads', name: 'Leads (Negative Lag)', threshold: '0% of relationships',
    short: 'No relationship should have a negative lag.',
    formula: 'Relationships with a lag below zero ÷ total relationships to incomplete activities.',
    why: `A lead says the successor starts before its predecessor finishes, by a fixed amount of time. That is rarely how work actually behaves, and it makes the critical path hard to follow: a delay to the predecessor's finish does not translate cleanly to the successor. Leads also hide overlap that should be modelled explicitly, for example by splitting an activity or using a start-to-start relationship.`,
    causes: ['Trying to show overlap between design and construction with an FS −5d link.', 'Recovering time on paper by pulling successors earlier.', 'Converting a schedule from another tool that represented overlaps with negative lag.'],
    find: 'Open the Relationships (Predecessors/Successors) tab in Activity Details and look for negative values in the Lag column. XERcheck lists every lead with both activity IDs, the relationship type and the lag in days.',
    fix: ['Replace the lead with a start-to-start relationship plus a positive lag, or split the predecessor so the successor follows a real milestone (for example “IFC drawings issued” instead of “Design − 10d”).', 'If overlap is real, document why in the activity notes.'],
    faq: [['Is a negative lag ever acceptable?', 'The DCMA threshold is zero. Some contracts tolerate leads with justification, but most reviewers will flag every one.']],
  },
  {
    n: 3, slug: 'lags', name: 'Lags', threshold: '≤ 5% of relationships',
    short: 'Positive lags should be used sparingly.',
    formula: 'Relationships with a lag above zero ÷ total relationships to incomplete activities.',
    why: 'A lag is a block of time with no work, no resources and no responsibility. It cannot be progressed or statused, so it hides what is really happening between two activities. Heavy use of lags makes the critical path difficult to analyse, and lags are often used to hold dates rather than to model reality.',
    causes: ['Representing curing time, approvals or delivery durations as lags instead of activities.', 'Using lags to push work to a desired date.', 'SS + lag chains used to stagger repetitive work.'],
    find: 'Check the Lag column in the Predecessors/Successors tabs. XERcheck lists all lagged relationships with their size, so you can see which lags dominate.',
    fix: ['Model waiting time as an activity (for example “Concrete curing — 7d” or “Client review — 10d”) so it can be statused.', 'Keep lags for genuine, fixed physical constraints, and keep them short.'],
    faq: [['Does an SS lag count?', 'Yes. Any non-zero positive lag counts, whatever the relationship type.']],
  },
  {
    n: 4, slug: 'relationship-types', name: 'Relationship Types', threshold: '≥ 90% Finish-to-Start',
    short: 'Most relationships should be Finish-to-Start.',
    formula: 'Finish-to-Start relationships ÷ total relationships to incomplete activities.',
    why: 'Finish-to-Start logic is the easiest to understand, status and defend. Large numbers of SS and FF relationships create parallel paths whose driving logic is hard to trace, and Start-to-Finish links are almost always errors. A high FS share is a simple proxy for a clear, traceable network.',
    causes: ['Overlapping activities modelled with SS/FF pairs instead of being broken down.', 'Fast-track schedules with heavy concurrency.', 'Start-to-Finish links created by mistake.'],
    find: 'XERcheck shows the split of FS, SS, FF and SF relationships and lists every non-FS link.',
    fix: ['Break long activities into smaller pieces linked FS where overlap is real.', 'Remove SF relationships unless you can explain them in one sentence.', 'Where SS/FF pairs are genuinely needed, make sure both ends are linked so the successor cannot dangle.'],
    faq: [['Are SS+FF pairs bad?', 'Not necessarily. They are a common way to model overlapping work. They count against this metric, though, so use them where they add real information.']],
  },
  {
    n: 5, slug: 'hard-constraints', name: 'Hard Constraints', threshold: '≤ 5% of incomplete activities',
    short: 'Date-fixing constraints should be rare.',
    formula: 'Incomplete activities with a hard constraint ÷ total incomplete activities.',
    why: 'A hard constraint fixes a date regardless of logic. When the logic says an activity cannot start until later, P6 either moves the date anyway (Mandatory constraints break logic) or produces negative float (Start/Finish On or Before). Either way the schedule stops responding honestly to delay, and the critical path test usually fails.',
    causes: ['Contract milestone dates entered as Mandatory Start/Finish.', 'Planners holding dates to match a client programme.', 'Constraints left behind after the reason disappeared.'],
    find: 'Add the Primary Constraint and Secondary Constraint columns and group or filter by constraint type. In P6 terms, XERcheck treats Mandatory Start, Mandatory Finish, Start On, Finish On, Start On or Before and Finish On or Before as hard. Start/Finish On or After and As Late As Possible are treated as soft.',
    fix: ['Represent contract dates with a Finish On or Before constraint on the milestone, which shows negative float without breaking logic, or simply compare forecast to contract dates in the report.', 'Replace Mandatory constraints with logic.', 'Document every remaining constraint and its contractual source.'],
    faq: [['Why is “Start On or After” not counted?', 'It only delays an activity and never overrides logic, so it is considered a soft constraint in most DCMA implementations.']],
  },
  {
    n: 6, slug: 'high-float', name: 'High Float', threshold: '≤ 5% of incomplete activities with total float > 44 working days',
    short: 'Very high total float usually means missing logic.',
    formula: 'Incomplete activities with total float above 44 working days ÷ total incomplete activities.',
    why: 'Forty-four working days is roughly two months. Real projects have some work with that much flexibility, but when many activities show it, the usual cause is a missing successor somewhere downstream. Inflated float makes activities look safe when they are not, and it misleads anyone prioritising work by float.',
    causes: ['Open ends or dangling finishes (only SS successors).', 'Activities linked to an early milestone instead of the work they really feed.', 'Level of effort or hammock activities linked incorrectly.'],
    find: 'Add the Total Float column and filter for values above 44 days. XERcheck sorts high-float activities from the largest down, together with a float distribution chart.',
    fix: ['Trace each high-float activity forward and link it to the work it actually enables, usually a later construction or commissioning activity.', 'Confirm the result with the project team before accepting genuinely flexible work.'],
    faq: [['Is the 44-day threshold fixed?', 'It is the DCMA guideline. Some agencies and owners use a different value; the purpose is to catch logic gaps, not to ban flexibility.']],
  },
  {
    n: 7, slug: 'negative-float', name: 'Negative Float', threshold: '0% of incomplete activities',
    short: 'Negative float means the forecast misses a constraint or deadline.',
    formula: 'Incomplete activities with total float below zero ÷ total incomplete activities.',
    why: 'Negative float is P6 telling you the plan does not work: the logic-driven forecast finishes after a constrained date. It is a warning, not an error in itself, but a schedule submitted with negative float has no credible path to meeting its commitments unless there is a recovery plan.',
    causes: ['Delays on the critical path pushing past a Finish On or Before milestone or the project must-finish date.', 'Unrealistic durations or logic upstream of a contract milestone.', 'Hard constraints conflicting with logic.'],
    find: 'Filter for Total Float < 0 and group by WBS or float path. In XERcheck the negative-float list is sorted from the most negative, which usually reveals the driving path.',
    fix: ['Identify the driving path to the constrained milestone and agree mitigation (resequencing, extra resources, shorter durations backed by a plan).', 'If the deadline itself has moved by agreement, update the constraint and record why.', 'Never remove the constraint just to make the negative float disappear.'],
    faq: [['Our contract has a delay claim pending. Should negative float stay?', 'Usually yes. It documents the impact. Discuss with your commercial team before changing constraints.']],
  },
  {
    n: 8, slug: 'high-duration', name: 'High Duration', threshold: '≤ 5% of incomplete activities with duration > 44 working days',
    short: 'Long activities are hard to status and hide detail.',
    formula: 'Incomplete activities with a duration above 44 working days ÷ total incomplete activities.',
    why: 'Long activities are difficult to progress honestly and hide the sequence of work inside them. When an activity lasts several months, its percent complete becomes a guess and its remaining duration rarely reflects reality. Breaking work down improves both forecasting and accountability.',
    causes: ['Summary-level procurement and fabrication activities.', 'Schedules built at a planning level of detail and never decomposed.', 'Design packages represented as single bars.'],
    find: 'Add the Original Duration and Remaining Duration columns and filter for values above 44 days. XERcheck uses the remaining duration for in-progress work and the original duration for work not yet started.',
    fix: ['Split long activities at natural handover points: submittals, approvals, deliveries, areas or systems.', 'For long-lead procurement it is often acceptable to keep a long manufacturing activity, but add vendor milestones (drawings, FAT, shipment).'],
    faq: [['Do level of effort activities count?', 'No. XERcheck excludes LOE and WBS summary activities from this metric.']],
  },
  {
    n: 9, slug: 'invalid-dates', name: 'Invalid Dates', threshold: '0%',
    short: 'Actuals must be in the past, forecasts in the future.',
    formula: 'Activities with actual dates after the data date, or with forecast dates before it.',
    why: 'The data date separates history from forecast. An actual date in the future, or a forecast date in the past, means the update was not statused correctly and P6 has been asked to schedule something that cannot be true. These errors undermine every other metric.',
    causes: ['Progress entered for work planned next week.', 'Schedule not recalculated (F9) after the data date was moved.', 'Activities statused without moving the data date.'],
    find: 'Compare Actual Start/Finish with the data date shown in the Schedule dialog (F9). XERcheck lists each offending activity with the exact issue.',
    fix: ['Correct the actual dates to the real ones, never later than the data date.', 'Reschedule (F9) with the correct data date so remaining work moves into the future.'],
    faq: [['Can P6 save an actual date after the data date?', 'Yes, depending on settings, which is why this check matters.']],
  },
  {
    n: 10, slug: 'resources', name: 'Resources', threshold: 'All activities with duration are resource- or cost-loaded',
    short: 'Activities with duration should carry resources or cost.',
    formula: 'Incomplete activities with duration but no resource or cost assignment ÷ total incomplete activities.',
    why: 'Resource and cost loading connects the schedule to the budget and to the crews who will do the work. It enables earned value, histograms and realistic duration checks. Many contracts do not require resource loading, so XERcheck reports this metric as informational when the schedule has no resource assignments at all.',
    causes: ['Contract only requires a time-only schedule.', 'Resources assigned only to construction, not to engineering or procurement.'],
    find: 'Open the Resources tab in Activity Details or add a resource column. XERcheck lists activities with duration but no assignment.',
    fix: ['Load resources or costs where the contract or your controls process requires it.', 'If the schedule is intentionally time-only, note this in the schedule basis document.'],
    faq: [['Our schedule is not resource-loaded. Do we fail?', 'XERcheck marks the metric as informational and excludes it from the score when no activity has any resource assignment.']],
  },
  {
    n: 11, slug: 'missed-tasks', name: 'Missed Tasks', threshold: '≤ 5%',
    short: 'Work due by the data date should be complete on time.',
    formula: 'Activities with a baseline finish on or before the data date that finished late or are not finished ÷ activities with a baseline finish on or before the data date.',
    why: 'This measures execution against the plan. If a large share of the work that should be finished is late or still open, the forecast for the rest of the project is probably optimistic too.',
    causes: ['Delays in engineering, procurement or site work.', 'An unrealistic baseline.', 'Baseline not updated after an approved re-plan.'],
    find: 'Compare BL Project Finish (or Planned Finish) with Actual Finish. XERcheck uses the activity Planned Finish dates in the XER, or the dates from a baseline XER you provide (Pro).',
    fix: ['This is a performance metric rather than a construction error. Use it to target recovery and to question the realism of remaining durations.'],
    faq: [['Which baseline is used?', 'XER exports do not always include the baseline project. XERcheck uses Planned dates by default. Pro users can load a separate baseline XER.']],
  },
  {
    n: 12, slug: 'critical-path-test', name: 'Critical Path Test', threshold: 'Pass',
    short: 'A delay on the critical path must delay the project finish.',
    formula: 'Add a large delay (600 days) to a critical activity and check that the project finish moves by the same amount.',
    why: 'The test proves that the critical path is a continuous chain of logic from the data date to project completion. If the finish does not move, something interrupts the chain: an open end, a hard constraint, a lag-driven gap or a broken link to the completion milestone.',
    causes: ['Mandatory constraints on the finish milestone.', 'The completion milestone not linked to the last work.', 'Open ends on the driving path.'],
    find: 'Traditionally done by hand in a copy of the project. XERcheck traces the driving path from the finish back to the data date, applies the 600-day delay in an in-browser forward pass, and reports whether the finish moved.',
    fix: ['Remove or soften constraints on the driving path.', 'Link the last activities of each path to the completion milestone.', 'Close open ends found in Metric 1.'],
    faq: [['Is the in-browser test exact?', 'It uses a simplified forward pass with working-day durations. It is designed to test network integrity, which is the purpose of the DCMA check, rather than to reproduce every P6 scheduling option.']],
  },
  {
    n: 13, slug: 'cpli', name: 'Critical Path Length Index (CPLI)', threshold: '≥ 0.95',
    short: 'Is the remaining critical path achievable?',
    formula: 'CPLI = (critical path length + total float at the finish) ÷ critical path length.',
    why: 'CPLI measures how realistic it is to finish on time. A value of 1.0 means the project has exactly enough time. Below 0.95 the project needs to recover a meaningful share of its remaining critical path. That is possible, but it should be backed by a plan.',
    causes: ['Negative float at the completion milestone.', 'Critical path delays that have not been mitigated.'],
    find: 'XERcheck computes the remaining critical path length in working days from the data date to the forecast finish and reads the total float of the finish activity. Try the <a href="/tools/cpli-calculator">CPLI calculator</a> for quick what-ifs.',
    fix: ['Treat a CPLI below 0.95 as a trigger for a recovery schedule and a frank conversation about the completion date.'],
    faq: [['Our CPLI is exactly 1.00. Is that good?', 'It means the finish has zero float, which is typical when there is no constrained finish date. It does not prove the forecast is achievable; read it with BEI and missed tasks.']],
  },
  {
    n: 14, slug: 'bei', name: 'Baseline Execution Index (BEI)', threshold: '≥ 0.95',
    short: 'Is work being completed at the planned rate?',
    formula: 'BEI = activities completed ÷ activities with a baseline finish on or before the data date.',
    why: 'BEI is a throughput measure: are we finishing activities as fast as the baseline said we would? A BEI of 0.80 means only 80% of the planned completions have happened. A persistently low BEI predicts further slippage, because the backlog of late work must still be done.',
    causes: ['Execution delays, late starts, resource shortages.', 'A baseline that was too aggressive.'],
    find: 'XERcheck counts completed activities and activities due by the data date, using Planned Finish or a separate baseline XER (Pro). Try the <a href="/tools/bei-calculator">BEI calculator</a>.',
    fix: ['Track BEI every update. A falling trend is more important than any single value.', 'Use it together with Missed Tasks to find which areas are behind.'],
    faq: [['Can BEI exceed 1?', 'Yes, when more activities have finished than were due, for example when work is ahead of plan.']],
  },
];

export const GUIDES = [
  {
    slug: 'what-is-an-xer-file',
    title: 'What is an XER file? How to export, open and read Primavera P6 XER files',
    description: 'A practical guide to the Primavera P6 XER format: how to export it, how to open it without a P6 licence, what is inside, and how to check its quality.',
    body: `
<p>An <strong>XER file</strong> is the native exchange format of Oracle Primavera P6. Planners use it to send schedules to clients, consultants and subcontractors. If someone emails you “the latest programme”, it is very often an <code>.xer</code> file.</p>
<h2>How to export an XER from Primavera P6</h2>
<ol><li>In P6 Professional, open the project, then go to <em>File › Export</em>.</li>
<li>Choose <em>Primavera PM – (XER)</em> and the version that matches the recipient. Older versions open in newer P6, not the other way round.</li>
<li>Select <em>Project</em> as the export type, tick the project(s) and finish the wizard.</li></ol>
<p>Before exporting, recalculate the schedule (F9) at the correct data date. An XER exported without rescheduling can contain stale dates and floats.</p>
<h2>How to open an XER file without P6</h2>
<p>You do not need a P6 licence to read an XER. It is a tab-delimited text file, so you can open it in a text editor, but it is not readable that way. Use a viewer instead. <a href="/app#activities">XERcheck’s free XER viewer</a> runs in your browser: drop the file in and you get a searchable activity table with WBS, dates, float, durations and constraints. The file is never uploaded.</p>
<h2>What is inside an XER file?</h2>
<p>An XER contains a header line (<code>ERMHDR</code>, with the P6 version and export date) followed by tables. Each table starts with <code>%T</code> (table name), then <code>%F</code> (field names) and many <code>%R</code> rows. The most important tables are:</p>
<ul><li><strong>PROJECT</strong>: project settings, including <code>last_recalc_date</code>, which is the <em>data date</em>.</li>
<li><strong>PROJWBS</strong>: the WBS hierarchy.</li>
<li><strong>TASK</strong>: activities, with IDs, names, status, durations (in hours), early/late/actual/planned dates, float and constraints.</li>
<li><strong>TASKPRED</strong>: relationships (FS, SS, FF, SF) with lag in hours.</li>
<li><strong>CALENDAR</strong>: work weeks and holidays in an encoded format.</li>
<li><strong>TASKRSRC</strong> and <strong>RSRC</strong>: resource assignments and resources.</li></ul>
<p>Durations and float are stored in hours. To convert them to days, divide by the hours per day of the activity’s calendar. This is why the same 40 hours can be 5 days on one calendar and 3.3 on another.</p>
<h2>Character encoding</h2>
<p>P6 writes XER files in the PC’s ANSI code page. Files from the Middle East are often Windows-1256 (Arabic), files from Eastern Europe Windows-1250/1251. If activity names look like <code>ãÔÑæÚ</code>, the reader picked the wrong encoding. XERcheck detects Arabic, Cyrillic, Greek and Hebrew automatically.</p>
<h2>How to check the quality of an XER schedule</h2>
<p>The most widely used checklist is the <a href="/dcma-14-point-assessment">DCMA 14-point assessment</a>. It covers logic, leads, lags, relationship types, constraints, float, durations, invalid dates, resources, missed tasks, the critical path test, CPLI and BEI. <a href="/app">Run all 14 checks free</a> on your file in about ten seconds.</p>`,
  },
  {
    slug: 'compare-p6-schedule-updates',
    title: 'How to compare two Primavera P6 schedule updates (and what to look for)',
    description: 'A planner’s checklist for comparing monthly P6 updates: finish movement, progress, logic and duration changes, constraints, retroactive actuals and the critical path.',
    body: `
<p>Every month a contractor submits a schedule update, and every month someone has to work out <em>what changed and why</em>. Comparing two XER files by eye is slow and error-prone. This guide covers what to look for, and how to get the comparison automatically.</p>
<h2>1. Headline movement</h2>
<p>Start with the forecast completion date and the key milestones. How many working days did they move? A slip with no explanation in the narrative is the first question to ask.</p>
<h2>2. Progress this period</h2>
<ul><li>Activities <strong>started</strong> and <strong>completed</strong> since the last data date.</li>
<li>Activities that were forecast to start or finish in the period but did not (<strong>missed starts and finishes</strong>).</li>
<li>Out-of-sequence progress, where a successor started before its predecessor finished.</li></ul>
<h2>3. Revisions to the schedule</h2>
<p>Updates should mostly be status. Revisions are legitimate, but they should be declared:</p>
<ul><li>Activities <strong>added or deleted</strong>.</li>
<li><strong>Original duration</strong> changes.</li>
<li><strong>Logic</strong> changes: relationships added, deleted, or with a new type or lag.</li>
<li><strong>Constraints</strong> added, removed or moved. Watch for new hard constraints near the end of the schedule.</li>
<li><strong>Calendar</strong> changes on activities.</li></ul>
<h2>4. Retroactive changes to actual dates</h2>
<p>An actual date reported last month should not change this month. When it does, it can quietly shift float, out-of-sequence logic and delay analysis. Always list them.</p>
<h2>5. Critical path and float</h2>
<p>Which activities joined or left the critical path? Where did float erode fastest? A near-critical path losing 10 days in a month is often more important than the current critical path.</p>
<h2>6. Quality trend</h2>
<p>Run the <a href="/dcma-14-point-assessment">DCMA 14-point checks</a> on both files and compare. A falling score or a jump in open ends is a sign the update was rushed.</p>
<div class="callout"><strong>Do it in one step.</strong> <a href="/app#compare">XERcheck Compare</a> takes the previous and current XER and lists all of the above: finish slip, started and completed activities, missed starts, added and deleted activities, duration, logic, constraint and calendar changes, retroactive actuals, float erosion and critical path changes. It then drafts the monthly narrative for you to edit.</div>
<h2>Matching activities between updates</h2>
<p>Comparison relies on Activity IDs. If IDs were renumbered, the tool will report deletions and additions instead of changes, so keep IDs stable between updates. Relationships are matched by predecessor and successor IDs.</p>`,
  },
  {
    slug: 'schedule-update-narrative-template',
    title: 'Monthly schedule update narrative: template and worked example',
    description: 'A ready-to-use template for the monthly P6 schedule narrative, with a worked example and a checklist of what clients and owners expect.',
    body: `
<p>The schedule narrative explains the update: what was achieved, what moved, why, and what will be done about it. Owners and PMCs often reject updates because the narrative is missing or vague, not because the schedule is wrong.</p>
<h2>Template</h2>
<ol>
<li><strong>Executive summary.</strong> Data date, forecast completion and key milestones compared with last period and the baseline, with the slip in working days. Give one sentence on the main driver.</li>
<li><strong>Progress this period.</strong> Activities completed and started, and activities that missed their forecast start or finish, each with a reason.</li>
<li><strong>Critical path.</strong> The current driving path from the data date to completion, and how it changed.</li>
<li><strong>Schedule movement.</strong> The largest slips and gains, and float erosion on near-critical paths.</li>
<li><strong>Revisions.</strong> Activities added or deleted, plus duration, logic, constraint and calendar changes, each with a justification or change reference.</li>
<li><strong>Schedule quality.</strong> DCMA 14-point results and any exceptions.</li>
<li><strong>Risks, concerns and actions.</strong> Recovery actions, owners and dates.</li>
</ol>
<h2>Worked example (extract)</h2>
<div class="card"><p><em>“The forecast project completion moved from 22-Jun-2027 to 02-Jul-2027, a slippage of 8 working days this period. The movement is driven by the compressor package (P1010), where the vendor revised the manufacturing completion by two weeks. During the period 5 activities started and 4 completed. Cable pulling (C3020) did not start as forecast because MCC installation is incomplete…”</em></p></div>
<p>This extract was produced by <a href="/app#compare">XERcheck Compare</a> from the two sample XER files, then lightly edited. The tool writes the factual skeleton (dates, counts, activity lists, revisions, quality) so the planner can spend their time on the <em>why</em>.</p>
<h2>Checklist before you issue</h2>
<ul><li>Every slip greater than five working days has a reason.</li><li>Every revision has a justification.</li><li>Changes to previously reported actual dates are explained.</li><li>The narrative matches the XER, with no numbers copied from an older draft.</li></ul>
<p><a class="btn" href="/app#compare">Draft my narrative from two XERs</a></p>`,
  },
  {
    slug: 'out-of-sequence-progress-p6',
    title: 'Out-of-sequence progress in P6: retained logic vs progress override',
    description: 'What out-of-sequence progress is, why it matters, how P6 handles it under retained logic, progress override and actual dates, and how to find and fix it.',
    body: `
<p><strong>Out-of-sequence progress</strong> happens when an activity starts before its logic says it can, for example when a successor starts while its finish-to-start predecessor is still in progress. It is common on real projects, but left unmanaged it distorts float and the critical path.</p>
<h2>How P6 schedules out-of-sequence work</h2>
<ul><li><strong>Retained logic</strong> (the default): the remaining work of the successor is not scheduled until the predecessor finishes. This is usually the most conservative and realistic option.</li>
<li><strong>Progress override</strong>: the logic is ignored for the started successor, and its remaining work continues immediately. This can hide real constraints.</li>
<li><strong>Actual dates</strong>: uses actual dates to schedule; less common.</li></ul>
<p>Changing this setting between updates can move the critical path with no change in progress, which is a classic reason a completion date jumps unexpectedly. Check it in <em>Tools › Schedule › Options</em>.</p>
<h2>How to find it</h2>
<p>P6’s schedule log lists out-of-sequence activities. <a href="/app">XERcheck</a> lists every out-of-sequence relationship in the file, with the predecessor and successor and what was violated.</p>
<h2>How to fix it</h2>
<ul><li>If the logic was wrong (the work really could start), correct the relationship, for example change FS to SS with a lag.</li>
<li>If the logic was right, the early start is a field issue. Record it and keep retained logic so the remaining work is scheduled realistically.</li>
<li>Do not change actual dates to hide out-of-sequence progress.</li></ul>`,
  },
];
