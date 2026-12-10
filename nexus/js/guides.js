/* Nexus guides. Original text; worked examples are checked against the Nexus engine. */
window.NX_GUIDES = [
{
  slug: 'critical-path-method', group: 'Planning and scheduling', title: 'The critical path method, explained',
  desc: 'Forward and backward pass, early and late dates, total and free float, and FS, SS, FF and SF links with lag, worked through on a small network.',
  body: `
<p>The critical path method (CPM) finds the longest chain of logically linked activities through a project. That chain sets the earliest possible finish date, and any delay on it delays the project by the same amount. Everything else has <b>float</b>: room to slip without moving the finish.</p>
<h2>What you need before you start</h2>
<ul><li>A list of activities, each with a duration in working days.</li><li>The logic between them: which activity must start or finish before another can start or finish.</li><li>A working calendar, so day counts can be turned into dates.</li></ul>
<h2>The four link types</h2>
<table><thead><tr><th>Link</th><th>Rule</th><th>Typical use</th></tr></thead><tbody>
<tr><td>Finish to start (FS)</td><td>B starts after A finishes</td><td>Pour concrete, then strip formwork</td></tr>
<tr><td>Start to start (SS)</td><td>B starts after A starts</td><td>Welding starts a few days after pipe erection starts</td></tr>
<tr><td>Finish to finish (FF)</td><td>B finishes after A finishes</td><td>Hydrotest finishes after the last welds finish</td></tr>
<tr><td>Start to finish (SF)</td><td>B finishes after A starts</td><td>Rare; hand-over between shifts or temporary works</td></tr></tbody></table>
<p>A <b>lag</b> adds waiting time to a link (SS+2 means two working days after the start). A negative lag is a <b>lead</b>. Leads hide real logic and are best avoided.</p>
<h2>Forward pass: early dates</h2>
<p>Work from the first activity to the last. Each activity's early start (ES) is the latest date its predecessors allow; early finish (EF) = ES + duration. Take this network:</p>
<table><thead><tr><th>Activity</th><th class="r">Duration</th><th>Predecessors</th><th class="r">ES</th><th class="r">EF</th></tr></thead><tbody>
<tr><td>A Excavate</td><td class="r">5</td><td></td><td class="r">0</td><td class="r">5</td></tr>
<tr><td>B Blinding</td><td class="r">3</td><td>A (FS)</td><td class="r">5</td><td class="r">8</td></tr>
<tr><td>C Foundations</td><td class="r">10</td><td>A (SS+2)</td><td class="r">2</td><td class="r">12</td></tr>
<tr><td>D Ready for steel</td><td class="r">0</td><td>B, C (FS)</td><td class="r">12</td><td class="r">12</td></tr></tbody></table>
<p>C can start two days after A starts, so its ES is 0 + 2 = 2. D waits for both B (finishing day 8) and C (day 12), so it starts on day 12. The project takes 12 working days.</p>
<h2>Backward pass: late dates and float</h2>
<p>Now work backwards from the finish. Late finish (LF) is the earliest date any successor needs the activity done; late start (LS) = LF − duration. <b>Total float</b> = LS − ES.</p>
<table><thead><tr><th>Activity</th><th class="r">LS</th><th class="r">LF</th><th class="r">Total float</th><th class="r">Free float</th></tr></thead><tbody>
<tr><td>A</td><td class="r">0</td><td class="r">5</td><td class="r">0</td><td class="r">0</td></tr>
<tr><td>B</td><td class="r">9</td><td class="r">12</td><td class="r">4</td><td class="r">4</td></tr>
<tr><td>C</td><td class="r">2</td><td class="r">12</td><td class="r">0</td><td class="r">0</td></tr>
<tr><td>D</td><td class="r">12</td><td class="r">12</td><td class="r">0</td><td class="r">0</td></tr></tbody></table>
<p>The critical path is A → C → D. B can slip four days without moving anything. Free float is the slip an activity can take without delaying the early start of any successor.</p>
<h2>Link formulas for any type</h2>
<p>For a successor S with duration d and predecessor P with lag L, the forward pass uses: FS: ES ≥ EF(P) + L; SS: ES ≥ ES(P) + L; FF: ES ≥ EF(P) + L − d; SF: ES ≥ ES(P) + L − d. The backward pass mirrors them on late dates.</p>
<h2>Constraints and negative float</h2>
<p>A date constraint can override logic. "Finish on or before" a contract milestone pulls late dates earlier; if logic cannot meet it, total float goes negative. Negative float is a warning that the plan as drawn cannot meet the date: recover it with more resources, different logic or an agreed new date, not by deleting links.</p>
<h2>Common mistakes</h2>
<ul><li><b>Open ends.</b> An activity with no successor has huge float and drops off the critical path even when it matters.</li><li><b>Too many constraints.</b> Hard dates replace logic, so the critical path stops reflecting the work.</li><li><b>Long activities.</b> A 60-day "piping" bar cannot show where the critical work is. Split by area or system.</li></ul>`,
  tool: 'Type the four activities above into the scheduler and it calculates the same dates, float and critical path.'
},
{
  slug: 'build-a-schedule', group: 'Planning and scheduling', title: 'How to build a project schedule, step by step',
  desc: 'From scope to baseline: WBS, activities, durations from quantities, logic, calendars, critical path review and a quality checklist.',
  body: `
<p>A good schedule is a model of how the work will really be done. It should be detailed enough to manage, simple enough to update every week, and built so that dates come from logic and durations, not typed in by hand.</p>
<h2>1. Gather the scope</h2>
<p>Collect the contract scope, drawings and deliverables lists, the bill of quantities, key dates, procurement lead times and any access or permit restrictions. Write down the assumptions you make; they matter when the schedule is challenged later.</p>
<h2>2. Break the work down</h2>
<p>Build a work breakdown structure (WBS) that covers 100% of the scope. On EPC work a common layout is phase first (engineering, procurement, construction, commissioning), then area or unit, then discipline. See the <a href="#g-wbs-epc">WBS guide</a> for a full example.</p>
<h2>3. Define activities</h2>
<p>Each activity should be a piece of work with a clear start, finish and owner, ideally measurable by quantity. A practical rule: no activity longer than about 44 working days (two months) unless it is level of effort or a procurement lead time.</p>
<h2>4. Estimate durations from quantities</h2>
<p>Do not guess durations. Work them out: <b>man-hours = quantity × norm × productivity factor</b>, then <b>duration = man-hours ÷ (crew size × hours per day)</b>. For example, 140 t of pipe rack steel at 20 MH/t with a factor of 1.25 is 3,500 MH. A crew of 10 working 8-hour days needs 3,500 ÷ 80 = 43.75, so 44 working days. The <a href="#norms">norms library</a> has 397 starting values.</p>
<h2>5. Add the logic</h2>
<p>Link every activity to at least one predecessor and one successor, except the project start and finish. Prefer finish-to-start links; use start-to-start with a lag where work overlaps, such as welding following erection.</p>
<h2>6. Set calendars and constraints</h2>
<p>Choose working days, hours per day and holidays. Use date constraints only for real external dates: a permit, a shutdown window or a contract milestone.</p>
<h2>7. Review the critical path</h2>
<p>Ask: does the critical path make sense to someone who knows the job? It should run through the long-lead equipment, the main construction sequence and commissioning. If it runs through a minor activity, a link is probably missing.</p>
<h2>8. Check quality</h2>
<p>Run a schedule health check before you issue it. The <a href="#app">scheduler's Schedule checks tab</a> runs fourteen tests based on the DCMA 14-point assessment:</p>
<ol><li>Missing logic under 5%</li><li>No leads</li><li>Lags on under 5% of links</li><li>At least 90% finish-to-start links</li><li>Hard constraints on under 5% of activities</li><li>High float (over 44 days) under 5%</li><li>No negative float</li><li>High duration (over 44 days) under 5%</li><li>No invalid dates around the status date</li><li>Resources (man-hours) loaded on the work</li><li>Missed activities under 5% against baseline</li><li>Critical path test: delaying the critical path delays the finish</li><li>Critical path length index of at least 0.95</li><li>Baseline execution index of at least 0.95</li></ol>
<h2>9. Baseline and issue</h2>
<p>Once the schedule is agreed, save a baseline. Every later update is measured against it, and the S-curve's planned line comes from it.</p>`,
  tool: 'Start a blank project in the scheduler, or paste your activity list from Excel, and build it step by step.'
},
{
  slug: 'wbs-epc', group: 'Planning and scheduling', title: 'Work breakdown structure for EPC projects',
  desc: 'The 100% rule, phase-first versus area-first layouts, coding, how deep to go, and a full example for a gas plant expansion.',
  body: `
<p>A work breakdown structure (WBS) splits the project scope into smaller and smaller pieces until each piece can be planned, estimated and measured. It is the skeleton for the schedule, the cost estimate and progress reporting, so it pays to get it right early.</p>
<h2>The 100% rule</h2>
<p>The WBS must include all of the scope and nothing else. The children of any element add up to exactly that element. If a piece of work is not in the WBS, nobody plans it, estimates it or measures it.</p>
<h2>Phase first or area first?</h2>
<table><thead><tr><th>Layout</th><th>Level 1</th><th>Works well when</th></tr></thead><tbody>
<tr><td>Phase first</td><td>Engineering, Procurement, Construction, Commissioning</td><td>One contractor does everything; reporting is by phase</td></tr>
<tr><td>Area first</td><td>Unit 100, Unit 200, Utilities, Offsites</td><td>Areas are handed over one by one; several contractors</td></tr></tbody></table>
<p>Many EPC projects mix them: phase at level 1, area at level 2 for construction, discipline at level 3.</p>
<h2>How deep to go</h2>
<p>Stop when an element can be given to one responsible person and measured objectively. On construction that is usually area plus discipline plus a work type, such as "Unit 100, piping, field welding". Going deeper belongs in activities, not the WBS.</p>
<h2>Coding</h2>
<p>Give each element a short, structured code. Nexus numbers rows automatically by outline (1, 1.2, 1.2.3), and each activity also has its own code, such as PP1010, that you can match to your cost system.</p>
<h2>Example: gas compression station expansion</h2>
<pre>1 Engineering
  1.1 Process (PFDs, P&amp;IDs)
  1.2 Piping (layout, 3D model, isometrics)
  1.3 Civil and structural
  1.4 Electrical and instrumentation
2 Procurement
  2.1 Compressor package
  2.2 Bulk materials (pipe, steel, cable)
3 Construction
  3.1 Civil works
  3.2 Steel and equipment
  3.3 Piping
  3.4 Electrical and instrumentation
4 Commissioning
  4.1 Pre-commissioning (loop checks, flushing)
  4.2 Commissioning and performance test</pre>
<p>This is the structure of the example project in the scheduler. Open it to see man-hours and progress roll up through each level.</p>
<h2>Tips</h2>
<ul><li>Name elements with nouns (deliverables), activities with verbs.</li><li>Keep the same structure in the schedule, the estimate and the progress report.</li><li>Agree the WBS with the client early; changing it later breaks every report.</li></ul>`,
  tool: 'Open the example project to see this WBS with man-hours and progress, or build your own with Tab and Shift+Tab to indent.'
},
{
  slug: 'look-ahead', group: 'Planning and scheduling', title: 'How to make a three-week look-ahead schedule',
  desc: 'Build a look-ahead from the master schedule, clear constraints before work starts, and measure reliability with percent plan complete.',
  body: `
<p>A three-week look-ahead is a short-term plan for the site team. It takes the next three weeks of the master schedule and breaks them into tasks a supervisor can assign to a crew, with every constraint checked before the work starts.</p>
<h2>Why three weeks</h2>
<p>It is long enough to order materials, arrange permits and book cranes, and short enough that the plan is still accurate. Week 1 should be firm; weeks 2 and 3 are a forecast.</p>
<h2>Building it</h2>
<ol><li>Filter the master schedule to activities that start or are in progress in the next 21 days. In Nexus, set the status date, then look at the Gantt in Day view.</li><li>Split each activity into crew-sized tasks: by area, line, system or drawing.</li><li>For each task, check the constraints: drawings issued, materials on site, access and scaffolding, permits, equipment, manpower and the previous trade finished.</li><li>Only tasks with every constraint cleared go into week 1. The rest stay in weeks 2 and 3 with an owner and a date to clear the constraint.</li></ol>
<h2>Constraint log</h2>
<table><thead><tr><th>Task</th><th>Constraint</th><th>Owner</th><th>Needed by</th></tr></thead><tbody>
<tr><td>Erect rack bay 4</td><td>Crane booked</td><td>Lifting supervisor</td><td>Mon week 2</td></tr>
<tr><td>Weld line 12-P-104</td><td>Isometric rev. B issued</td><td>Piping engineer</td><td>Thu week 1</td></tr>
<tr><td>Pull cables, MCC to pumps</td><td>Cable tray complete</td><td>Electrical supervisor</td><td>Fri week 2</td></tr></tbody></table>
<h2>Percent plan complete (PPC)</h2>
<p>At the end of each week, count the tasks planned for that week that were fully finished. <b>PPC = tasks completed as planned ÷ tasks planned</b>. If 42 of 50 tasks were done, PPC is 84%. Record the reason for every miss (materials, design, weather, previous trade) and fix the most common causes. A steady PPC above about 80% means the plan is reliable.</p>
<h2>Link it back to the master schedule</h2>
<p>Progress recorded on look-ahead tasks rolls up into the master activities. Enter the quantities installed on the Progress entry tab so earned man-hours and the S-curve stay current.</p>`,
  tool: 'Use the Day view and the status date in the scheduler to see the next three weeks of work.'
},
{
  slug: 'progress-s-curves', group: 'Progress and project control', title: 'Weighted progress measurement and S-curves',
  desc: 'Weightage from man-hours, earned man-hours, quantity-based percent complete, weighted overall progress and planned vs actual S-curves.',
  body: `
<p>Counting finished activities does not tell you how far a project has progressed: a 10-hour activity and a 3,000-hour activity are not worth the same. Weighted progress fixes this by giving each activity a weight equal to its share of the total man-hours.</p>
<h2>The method</h2>
<ol><li><b>Budget man-hours</b> for each activity: quantity × norm × factor.</li><li><b>Weight</b> = activity man-hours ÷ total man-hours.</li><li><b>Percent complete</b> from installed quantity: installed ÷ total quantity.</li><li><b>Earned man-hours</b> = percent complete × budget man-hours.</li><li><b>Overall progress</b> = total earned ÷ total budget man-hours.</li></ol>
<h2>Worked example</h2>
<table><thead><tr><th>Activity</th><th class="r">Budget MH</th><th class="r">Weight</th><th class="r">Installed</th><th class="r">% complete</th><th class="r">Earned MH</th></tr></thead><tbody>
<tr><td>Field welds, 1,200 inch-dia</td><td class="r">1,800</td><td class="r">28.5%</td><td class="r">600 inch-dia</td><td class="r">50%</td><td class="r">900</td></tr>
<tr><td>Rack steel, 140 t</td><td class="r">2,800</td><td class="r">44.4%</td><td class="r">105 t</td><td class="r">75%</td><td class="r">2,100</td></tr>
<tr><td>Cable pulling, 9,500 m</td><td class="r">1,710</td><td class="r">27.1%</td><td class="r">1,900 m</td><td class="r">20%</td><td class="r">342</td></tr>
<tr><td><b>Total</b></td><td class="r"><b>6,310</b></td><td class="r">100%</td><td></td><td class="r"><b>53.0%</b></td><td class="r"><b>3,342</b></td></tr></tbody></table>
<p>A simple average of the three percentages would say 48%. The weighted figure, 3,342 ÷ 6,310 = 53.0%, is higher because the steel, which is most advanced, carries the most work.</p>
<h2>The S-curve</h2>
<p>Spread each activity's man-hours over its planned working days and add them up week by week. The cumulative total, as a percentage of the budget, rises slowly at the start, steeply in the middle and slowly at the end: an S. Plot earned man-hours on the same axes and the gap between the lines is your schedule position in hours.</p>
<ul><li>Earned line below planned: behind schedule.</li><li>Earned line above planned: ahead.</li><li>A flattening earned line: productivity or access problems, worth investigating before the monthly report.</li></ul>
<h2>Use a baseline</h2>
<p>Draw the planned curve from the baseline, not the current schedule; otherwise the plan moves every time the schedule slips and you will never look late. In Nexus, click Set baseline once the schedule is agreed.</p>
<h2>When there are no man-hours</h2>
<p>Engineering deliverables and procurement can be weighted by their own man-hour budgets. If a schedule has no man-hours at all, Nexus weights by duration instead and says so on the dashboard.</p>`,
  tool: 'The example project in the scheduler has quantities, weights and recorded progress. Its dashboard draws the S-curve.'
},
{
  slug: 'earned-value', group: 'Progress and project control', title: 'Earned value management explained',
  desc: 'Planned value, earned value, actual cost, variances, SPI, CPI, EAC, ETC and TCPI, with a worked example in man-hours.',
  body: `
<p>Earned value management (EVM) compares three numbers at the status date: what you planned to have done, what you actually got done, and what it actually took. On construction it is often run in man-hours rather than money, which keeps it independent of rates and currency.</p>
<h2>The three measures</h2>
<table><thead><tr><th>Measure</th><th>Meaning</th></tr></thead><tbody>
<tr><td>Planned value (PV)</td><td>Budget man-hours of the work planned to be done by the status date</td></tr>
<tr><td>Earned value (EV)</td><td>Budget man-hours of the work actually done</td></tr>
<tr><td>Actual cost (AC)</td><td>Man-hours actually spent, from timesheets</td></tr></tbody></table>
<h2>Worked example</h2>
<p>A project has a budget at completion (BAC) of 10,000 MH. At the status date: PV = 4,000, EV = 3,500 and AC = 3,900.</p>
<table><thead><tr><th>Indicator</th><th>Formula</th><th class="r">Result</th><th>Reading</th></tr></thead><tbody>
<tr><td>Schedule variance</td><td>EV − PV</td><td class="r">−500 MH</td><td>Behind schedule</td></tr>
<tr><td>Cost variance</td><td>EV − AC</td><td class="r">−400 MH</td><td>Over budget</td></tr>
<tr><td>SPI</td><td>EV ÷ PV</td><td class="r">0.88</td><td>Earning 88% of planned work</td></tr>
<tr><td>CPI</td><td>EV ÷ AC</td><td class="r">0.90</td><td>Each hour spent earns 0.90 h</td></tr>
<tr><td>Estimate at completion</td><td>BAC ÷ CPI</td><td class="r">11,143 MH</td><td>If productivity stays the same</td></tr>
<tr><td>Estimate to complete</td><td>EAC − AC</td><td class="r">7,243 MH</td><td>Hours still needed</td></tr>
<tr><td>Variance at completion</td><td>BAC − EAC</td><td class="r">−1,143 MH</td><td>Expected overrun</td></tr>
<tr><td>TCPI</td><td>(BAC − EV) ÷ (BAC − AC)</td><td class="r">1.07</td><td>Productivity needed to finish on budget</td></tr></tbody></table>
<h2>Reading the indices</h2>
<ul><li>SPI or CPI of 1.00 means on plan; below 0.95 deserves an explanation in the report.</li><li>A TCPI well above the CPI achieved so far means the budget is unlikely to hold without a real change in productivity.</li><li>SPI always drifts back to 1.00 at the end of a project, because all planned work is eventually earned. Use the critical path, not SPI, to judge the finish date late in the job.</li></ul>
<h2>Getting the inputs right</h2>
<p>EV is only as good as the progress measurement behind it. Use quantities and <a href="#g-rules-of-credit">rules of credit</a>, not estimates of percent complete. Record actual man-hours against the same activities so CPI compares like with like.</p>`,
  tool: 'Record quantities and actual man-hours on the Progress entry tab; the dashboard works out PV, EV, AC, SPI, CPI, EAC and TCPI.'
},
{
  slug: 'rules-of-credit', group: 'Progress and project control', title: 'Rules of credit for progress measurement',
  desc: 'What rules of credit are and how to use them, with example credit steps for civil, steel, piping, equipment, electrical, instrumentation and engineering.',
  body: `
<p>Some work cannot be measured by quantity alone. A pump is one item, but setting, grouting, aligning and hooking it up happen weeks apart. Rules of credit split a unit of work into steps and give each step a fixed share of the earned value, so progress is objective and everyone measures it the same way.</p>
<h2>How to use them</h2>
<ol><li>Agree the steps and percentages with the client before work starts.</li><li>Record progress only when a step is fully complete.</li><li>Earned quantity = quantity × sum of completed step percentages.</li></ol>
<p>In Nexus, enter the earned quantity for the period on the Progress entry tab. For example, if 10 pumps have been set and grouted (40% + 15%), enter 10 × 0.55 = 5.5 pumps.</p>
<h2>Example credit steps</h2>
<p>These are typical starting points; adjust them to your contract.</p>
<table><thead><tr><th>Work</th><th>Steps and credit</th></tr></thead><tbody>
<tr><td>Concrete foundations</td><td>Excavation 10% · formwork 20% · reinforcement 25% · pour 30% · strip and backfill 15%</td></tr>
<tr><td>Structural steel</td><td>Erected 60% · bolted and plumbed 25% · torqued and punch-listed 15%</td></tr>
<tr><td>Piping, per spool or line</td><td>Erected 40% · welded 35% · supports complete 10% · tested 10% · reinstated 5%</td></tr>
<tr><td>Mechanical equipment</td><td>Set on foundation 40% · grouted 15% · aligned 25% · piping connected 20%</td></tr>
<tr><td>Cable</td><td>Pulled 60% · glanded and terminated 30% · tested 10%</td></tr>
<tr><td>Instruments</td><td>Installed 50% · hooked up 30% · calibrated and loop checked 20%</td></tr>
<tr><td>Engineering deliverable</td><td>Started 10% · issued for review 50% · comments resolved 75% · approved for construction 100%</td></tr></tbody></table>
<h2>Good practice</h2>
<ul><li>Keep steps few and visible on site; a step that cannot be checked by walking past is a bad step.</li><li>Never give credit for materials delivered as construction progress; track them separately.</li><li>Use the same steps in the estimate, the progress report and the subcontract payment terms.</li></ul>`,
  tool: 'Enter earned quantities from your credit steps on the Progress entry tab of the scheduler.'
},
{
  slug: 'piping-man-hours', group: 'Estimating man-hours', title: 'How to estimate piping man-hours',
  desc: 'Take-off from isometrics, inch-dia and metres, weld, erection, valve, support and test norms, productivity factors, and a worked example with crew and duration.',
  body: `
<p>Piping is often the largest block of direct hours on a process plant. Estimating it well means separating the work into units that can each be counted from the drawings: metres of pipe, inch-dia of welds, valves, supports and test packs.</p>
<h2>1. Take off quantities</h2>
<p>From isometrics or the 3D model, count per size and material: metres of pipe, the number of field welds (and turn them into inch-dia), valves by type and size, flanged joints, supports and the length to be tested.</p>
<p><b>Inch-dia</b> is the nominal size in inches times the number of welds. Ten 6-inch welds are 60 inch-dia.</p>
<h2>2. Apply norms</h2>
<p>Choose a norm for each item. Material and wall thickness matter: a stainless or alloy weld takes noticeably longer than carbon steel, and heavy wall more again. The <a href="#norms">norms library</a> splits welds by material and schedule.</p>
<h2>3. Worked example</h2>
<table><thead><tr><th>Item</th><th class="r">Quantity</th><th>Unit</th><th class="r">Norm</th><th class="r">MH</th></tr></thead><tbody>
<tr><td>Pipe erection, 8" to 16"</td><td class="r">850</td><td>m</td><td class="r">3.5</td><td class="r">2,975</td></tr>
<tr><td>Field butt welds, CS, STD</td><td class="r">1,200</td><td>inch-dia</td><td class="r">1.2</td><td class="r">1,440</td></tr>
<tr><td>Manual valves, flanged 6"</td><td class="r">46</td><td>each</td><td class="r">4.5</td><td class="r">207</td></tr>
<tr><td>Flanged joint bolt-up, 6"</td><td class="r">60</td><td>joint</td><td class="r">2</td><td class="r">120</td></tr>
<tr><td>Standard supports</td><td class="r">120</td><td>each</td><td class="r">2.5</td><td class="r">300</td></tr>
<tr><td>Hydrotest and flushing</td><td class="r">850</td><td>m</td><td class="r">0.12</td><td class="r">102</td></tr>
<tr><td colspan="4"><b>Subtotal at reference productivity</b></td><td class="r"><b>5,144</b></td></tr>
<tr><td colspan="4">Productivity factor 1.25 (brownfield, congested rack)</td><td class="r"><b>6,430</b></td></tr></tbody></table>
<h2>4. Productivity factor</h2>
<p>Norms assume reference conditions. Typical reasons to raise the factor: work in an operating plant, height or congestion, hot or cold climate, long shifts, overtime, permits and a crew new to the work. A factor of 1.1 to 1.5 is common; calibrate it from your own past jobs.</p>
<h2>5. Crew and duration</h2>
<p>With a crew of 12 working 10-hour days, the team produces 120 MH per day. 6,430 ÷ 120 = 53.6, so plan 54 working days. In the scheduler, enter the quantity, norm, factor and crew, and the duration is calculated for you.</p>`,
  tool: 'Enter each piping line with its quantity, norm, factor and crew in the scheduler; man-hours and durations update as you type.'
},
{
  slug: 'epcm-scheduling-software', group: 'Free tools and file formats', title: 'Free EPCM scheduling software in your browser',
  desc: 'What Nexus does for EPC and EPCM planners: WBS, critical path, Gantt, man-hour norms, quantity-based progress, S-curves and P6 or MS Project import.',
  body: `
<p>Project controls on EPC work need more than a task board: progress is measured in inch-dia welded, tonnes erected and metres of cable pulled, and weightage comes from man-hours. Full planning suites do this but cost money and take time to learn. Nexus covers the everyday work of a planner, free, in the browser.</p>
<h2>What it does</h2>
<table><thead><tr><th>Area</th><th>Features</th></tr></thead><tbody>
<tr><td>Structure</td><td>Unlimited WBS levels, outline numbers, activity codes, summary roll-ups, collapse and expand</td></tr>
<tr><td>Scheduling</td><td>FS, SS, FF and SF links with lag or lead, working calendar and holidays, seven constraint types, total and free float, critical path, deadline</td></tr>
<tr><td>Estimating</td><td>Quantity × norm × factor from 397 norms or your own; duration from crew size</td></tr>
<tr><td>Progress</td><td>Quantities by date, actual man-hours, weighted percent complete, baseline, schedule lock</td></tr>
<tr><td>Reporting</td><td>Dashboard, S-curve, progress by WBS, earned value, fourteen schedule checks</td></tr>
<tr><td>Files</td><td>Import P6 .xer, MS Project XML, Excel and CSV; export Excel report, CSV, MS Project XML and backup</td></tr></tbody></table>
<h2>Where your data lives</h2>
<p>Projects are saved in your browser, and nobody else can read them. Where Nexus runs inside Claude and you are signed in, they are also saved privately to your account so they open on your other devices. Export a backup whenever you want your own copy.</p>
<h2>What it does not do</h2>
<p>Nexus does not level resources, hold multiple calendars per activity, or manage a multi-user enterprise database. For those, keep your enterprise tool and use Nexus to view, check and report on its exports.</p>`,
  tool: 'Open the example project to try every feature with realistic data.'
},
{
  slug: 'gantt-chart-maker', group: 'Free tools and file formats', title: 'Free online Gantt chart maker',
  desc: 'Make a Gantt chart with tasks, sub-tasks, dependencies, critical path, baseline and progress bars, then export it. No account needed.',
  body: `
<p>A Gantt chart shows each task as a bar on a calendar, so you can see at a glance what happens when, what overlaps and what is running late. Nexus draws it from your task list and keeps it in step as you edit.</p>
<h2>Make one in five steps</h2>
<ol><li>Open the <a href="#app">scheduler</a> and start a blank project.</li><li>Type tasks into the grid, or paste them from Excel with one task per row. Durations are in working days.</li><li>Indent sub-tasks with Tab; the parent becomes a summary bar.</li><li>Link tasks: select two or more rows with Ctrl or Shift + click and press Link, or type predecessor codes such as <code>A1010</code> or <code>A1010SS+2</code> in the Predecessors column.</li><li>Switch between Day, Week and Month views.</li></ol>
<h2>Reading the chart</h2>
<table><thead><tr><th>Mark</th><th>Meaning</th></tr></thead><tbody>
<tr><td>Blue bar</td><td>Task with float</td></tr><tr><td>Red bar</td><td>Critical task: zero or negative float</td></tr>
<tr><td>Darker fill inside a bar</td><td>Progress so far</td></tr><tr><td>Thin grey bar beneath</td><td>Baseline dates</td></tr>
<tr><td>Black bracket</td><td>Summary of the tasks under it</td></tr><tr><td>Diamond</td><td>Milestone</td></tr>
<tr><td>Dashed red line</td><td>Status date</td></tr><tr><td>Dashed dark line</td><td>Deadline</td></tr></tbody></table>
<h2>Share it</h2>
<p>Export the Excel report for a workbook with a schedule sheet and a week-by-week text Gantt, or MS Project XML to open the plan in MS Project or ProjectLibre.</p>`,
  tool: 'Open the scheduler and paste a task list from Excel to get a Gantt chart in seconds.'
},
{
  slug: 'xer-viewer', group: 'Free tools and file formats', title: 'Open a Primavera P6 .xer file without P6',
  desc: 'View a P6 .xer export without a licence: WBS, activities, relationships, critical path and Gantt, then export to Excel or MS Project XML.',
  body: `
<p>A .xer file is Primavera P6's text export format. Contractors and clients swap them all the time, but opening one normally needs a P6 licence. Nexus reads .xer files directly in your browser; nothing is uploaded to a server.</p>
<h2>How to open one</h2>
<ol><li>Open the <a href="#app">scheduler</a> and click Import.</li><li>Choose the .xer file. Nexus reads the first project in it.</li><li>The WBS, activities, relationships and Gantt appear, scheduled with the critical path.</li></ol>
<h2>What is imported</h2>
<table><thead><tr><th>From P6</th><th>In Nexus</th></tr></thead><tbody>
<tr><td>PROJWBS</td><td>Summary rows in the same hierarchy</td></tr>
<tr><td>TASK</td><td>Activities and milestones with codes, names, original durations, constraints, actual dates and physical percent complete</td></tr>
<tr><td>TASKPRED</td><td>FS, SS, FF and SF links with lags</td></tr>
<tr><td>TASKRSRC</td><td>Budgeted units summed per activity as man-hours</td></tr>
<tr><td>CALENDAR</td><td>Hours per day of the default calendar</td></tr>
<tr><td>PROJECT</td><td>Name, start and data date</td></tr></tbody></table>
<h2>Differences to expect</h2>
<p>Nexus uses one project calendar, five working days by default, so dates can differ from P6 where activities use other calendars. Level-of-effort and WBS-summary activities are treated as normal activities. Check the dates of a few key milestones against the P6 report after import.</p>
<h2>What you can do next</h2>
<ul><li>Run the fourteen schedule checks to review a contractor's submission.</li><li>Export to Excel to share with people who have no planning software.</li><li>Export to MS Project XML.</li></ul>`,
  tool: 'Import your .xer file in the scheduler and run the Schedule checks tab on it.'
},
{
  slug: 'ms-project-viewer', group: 'Free tools and file formats', title: 'View MS Project schedules without MS Project',
  desc: 'Import an MS Project XML file to see tasks, links, critical path and Gantt in your browser, then export to Excel.',
  body: `
<p>MS Project's native .mpp format can only be read by MS Project, but every version can save a schedule as XML. Nexus imports that XML, so you can view, check and report on a schedule without a licence.</p>
<h2>Save the file as XML</h2>
<p>In MS Project choose File › Save As and pick "XML format (*.xml)". ProjectLibre, which is free, can also open an .mpp file and save it as XML.</p>
<h2>Import it</h2>
<ol><li>Open the <a href="#app">scheduler</a> and click Import.</li><li>Choose the .xml file.</li><li>Tasks appear with their outline levels, durations, links, constraints, work and percent complete.</li></ol>
<h2>What is imported</h2>
<ul><li>Outline structure: summary tasks become summary rows.</li><li>Durations, converted to working days using the project's minutes per day.</li><li>Predecessor links of all four types, with lag.</li><li>Constraints such as Start No Earlier Than and Must Finish On.</li><li>Work as man-hours, percent complete and actual start and finish.</li></ul>
<h2>Round trip</h2>
<p>Export MS Project XML from Nexus to take the schedule back into MS Project, with the same structure, links and progress.</p>`,
  tool: 'Import your MS Project XML file in the scheduler.'
}
];
